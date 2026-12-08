/**
 * Lesson reminder sender. Runs every few minutes on GitHub Actions (.github/workflows/notify.yml):
 * for each teacher with registered devices, works out which reminders are due right now
 * (same rules as the app, src/domain/reminders.ts) and pushes them through FCM.
 *
 * Needs FIREBASE_SERVICE_ACCOUNT (the service account JSON). DRY_RUN=1 prints instead of sending.
 */
import { cert, initializeApp, type ServiceAccount } from 'firebase-admin/app'
import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import type { Academy } from '../src/domain/academy'
import { CALENDAR_KINDS, plannedEvents, validCalendarId, type CalendarKind, type CalendarProblem, type CalendarStatus } from '../src/domain/calendarSync'
import { NOTIFY_KEEP_DAYS, type Profile } from '../src/data/repos'
import { withJobDaysOff, type Commitment } from '../src/domain/commitment'
import type { Session } from '../src/domain/attendance'
import { DEFAULT_NOTIFY, dueReminders, type NotifySettings, type Reminder } from '../src/domain/reminders'
import type { Group } from '../src/domain/schedule'
import type { Student } from '../src/domain/student'
import { dateInZone, timeInZone } from '../src/domain/zone'
import { CalendarError, calendarToken, syncCalendar } from './googleCalendar'

const TZ = 'Africa/Cairo'
const DRY_RUN = process.env.DRY_RUN === '1'
const STALE_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'])

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) {
    console.log('FIREBASE_SERVICE_ACCOUNT is not set; nothing to do.')
    return
  }
  const account = JSON.parse(raw) as { client_email: string; private_key: string }
  initializeApp({ credential: cert(account as unknown as ServiceAccount) })
  const db = getFirestore()
  const messaging = getMessaging()
  let token: string | undefined

  const now = new Date()
  const today = dateInZone(now, TZ)
  const nowTime = timeInZone(now, TZ)
  // Nobody needs reminders in the small hours (a test the teacher asked for still goes out).
  const quiet = nowTime < '05:00'

  const users = await db.collection('users').listDocuments()
  let sentCount = 0
  for (const user of users) {
    const devices = await user.collection('devices').get()
    if (devices.empty) continue
    const tokens = devices.docs.map((d) => d.id)

    // A test notification requested from Settings.
    const testAt = (await user.get()).data()?.testPushAt as number | undefined
    if (testAt) {
      const r = { key: `test:${testAt}`, title: 'إشعار تجريبي', body: 'كده الإشعارات شغالة وبتوصلك حتى والتطبيق مقفول.', url: '/settings' }
      sentCount += await deliver(user, tokens, r, today)
      await user.update({ testPushAt: FieldValue.delete() })
    }
    if (quiet) continue

    const [profile, groupsSnap, studentsSnap, sessionsSnap, logSnap, academiesSnap, commitmentsSnap] = await Promise.all([
      user.get(),
      user.collection('groups').get(),
      user.collection('students').get(),
      user.collection('sessions').where('date', '==', today).get(),
      user.collection('notifyLog').where('date', '==', today).get(),
      user.collection('academies').get(),
      user.collection('commitments').get(),
    ])
    // Student reminders the teacher already sent from the app (keys contain the lesson date).
    const marksSnap = await user
      .collection('studentReminders')
      .where('sentAt', '>=', Date.now() - 2 * 86_400_000)
      .get()
    const settings: NotifySettings = { ...DEFAULT_NOTIFY, ...(profile.data()?.notify as Partial<NotifySettings> | undefined) }
    const groups = groupsSnap.docs.map((d) => ({ ...(d.data() as Omit<Group, 'id'>), id: d.id }))
    const students = studentsSnap.docs.map((d) => ({ ...(d.data() as Omit<Student, 'id'>), id: d.id }))
    const commitments = withJobDaysOff(
      commitmentsSnap.docs.map((d) => ({ ...(d.data() as Omit<Commitment, 'id'>), id: d.id })),
      (profile.data() as Profile | undefined)?.jobDaysOff,
    )
    const academies = academiesSnap.docs.map((d) => ({ ...(d.data() as Omit<Academy, 'id'>), id: d.id }))
    const marked = new Set(marksSnap.docs.map((d) => d.id))
    const due = dueReminders({
      today,
      nowTime,
      groups,
      students,
      sessions: sessionsSnap.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id })),
      settings,
      sent: new Set(logSnap.docs.map((d) => d.id)),
      academies,
      marked,
      commitments,
    })

    for (const r of due) sentCount += await deliver(user, tokens, r, today)
    // Notifications older than a few days leave the bell for good.
    const old = await user
      .collection('notifyLog')
      .where('at', '<', now.getTime() - NOTIFY_KEEP_DAYS * 86_400_000)
      .limit(200)
      .get()
    if (!old.empty && !DRY_RUN) {
      const batch = db.batch()
      for (const d of old.docs) batch.delete(d.ref)
      await batch.commit()
    }
    // After the notifications, and never able to stop them.
    await syncCalendars(user, profile.data() as Profile | undefined, { groups, students, commitments, settings, academies, marked })
  }
  console.log(`${today} ${nowTime}${quiet ? ' (quiet hours)' : ''}: ${sentCount} notification(s) delivered.`)

  /** Keep the teacher's shared Google calendars up to date, and tell Settings how it went. */
  async function syncCalendars(
    user: DocumentReference,
    profile: Profile | undefined,
    data: { groups: Group[]; students: Student[]; commitments: Commitment[]; settings: NotifySettings; academies: Academy[]; marked: Set<string> },
  ) {
    const cal = profile?.calendar
    if (!cal?.wanted || DRY_RUN) return
    const old = profile?.calendarStatus ?? {}
    let count = 0
    let problem: CalendarProblem | null = null
    let where: CalendarKind | null = null
    const ids = CALENDAR_KINDS.map((kind) => ({ kind, id: cal[kind] ?? '' })).filter((x) => validCalendarId(x.id))
    for (const { kind, id } of ids) {
      try {
        const planned = plannedEvents(kind, { ...data, today, now: now.getTime(), timeZone: TZ, alertsCalendar: validCalendarId(cal.alerts ?? '') })
        token ??= await calendarToken(account)
        await syncCalendar({ calendarId: id, uid: user.id, planned, now: now.getTime(), token })
        count += planned.length
      } catch (e) {
        problem = e instanceof CalendarError ? e.problem : 'failed'
        where = kind
        console.log(`calendar ${kind}: ${problem}`)
      }
    }
    const changed =
      old.email !== account.client_email ||
      (old.problem ?? null) !== problem ||
      (old.where ?? null) !== where ||
      (old.count ?? 0) !== count ||
      now.getTime() - (old.at ?? 0) > 3_600_000
    if (!changed) return
    const ok = ids.length > 0 && !problem
    const status: CalendarStatus = { email: account.client_email, count, problem, where, ...(ok ? { at: now.getTime() } : old.at ? { at: old.at } : {}) }
    await user.set({ calendarStatus: status }, { merge: true }).catch(() => console.log('calendar status not saved'))
  }

  /** Push one notification to all the teacher's devices and log it (the app shows the log under the bell). */
  async function deliver(user: DocumentReference, tokens: string[], r: Pick<Reminder, 'key' | 'title' | 'body' | 'url'>, date: string) {
    if (DRY_RUN) {
      console.log(`[dry run] ${user.id}: ${r.title} — ${r.body}`)
      return 0
    }
    const res = await messaging.sendEachForMulticast({
      tokens,
      webpush: {
        headers: { Urgency: 'high', TTL: '1800' },
        data: { title: r.title, body: r.body, url: r.url, tag: r.key },
      },
    })
    for (const [i, x] of res.responses.entries()) {
      if (!x.success) console.log(`device ${i + 1}: ${x.error?.code}`)
    }
    // Forget browsers that no longer accept pushes.
    await Promise.all(res.responses.map((x, i) => (!x.success && STALE_TOKEN.has(x.error?.code ?? '') ? user.collection('devices').doc(tokens[i]).delete() : null)))
    // Log by key so the next run does not send it again.
    await user.collection('notifyLog').doc(r.key).set({ date, at: Date.now(), delivered: res.successCount, title: r.title, body: r.body, url: r.url })
    return res.successCount
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
