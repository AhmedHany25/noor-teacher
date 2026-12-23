/**
 * The phone's calendar rings without internet, so the sender copies upcoming lessons and commitments
 * into Google calendars the teacher shared with it. Pure: what should be there, and what to change.
 */
import type { Academy } from './academy'
import { COMMITMENT_KINDS, commitmentsOn, type Commitment } from './commitment'
import { addDays, asOn, groupTitle, occurrencesOn, zonedInstant, type Group } from './schedule'
import { familyReminderTitle, morningSummary, type NotifySettings } from './reminders'
import { lessonLink, type Student } from './student'
import { remindHoursFor, studentRemindersFor } from './studentReminders'

export type CalendarKind = 'lessons' | 'commitments' | 'alerts'
export const CALENDAR_KINDS = ['lessons', 'commitments', 'alerts'] as const
export const CALENDAR_NAMES: Record<CalendarKind, string> = { lessons: 'الحصص', commitments: 'الالتزامات', alerts: 'التنبيهات' }

/** Calendars chosen in Settings. */
export type CalendarSettings = { lessons?: string; commitments?: string; alerts?: string; /** Asked for the setup: the sender writes its address. */ wanted?: boolean }

/** Written by the sender, shown in Settings. */
export type CalendarStatus = { email?: string; at?: number; count?: number; problem?: CalendarProblem | null; /** The calendar with the problem. */ where?: CalendarKind | null }
export type CalendarProblem = 'api-off' | 'not-shared' | 'read-only' | 'failed'

export const PROBLEM_TEXT: Record<CalendarProblem, string> = {
  'api-off': 'خدمة Google Calendar API لسه مش مفعّلة (الخطوة ١).',
  'not-shared': 'مش لاقي التقويم. اتأكد من معرّف التقويم، وإنك شاركته مع العنوان (الخطوتين ٣ و٤).',
  'read-only': 'التقويم متشارك للقراية بس. اختار «إجراء تغييرات على الأحداث» (الخطوة ٣).',
  failed: 'المزامنة ماتمتش المرة دي، وهتتجرب تاني لوحدها.',
}

/** Days ahead kept in the calendar, so the phone can stay offline for a long time. */
export const CALENDAR_DAYS = 21

/** `remind`: minutes before the start the phone should ring; left out, the calendar's own default applies. */
export type PlannedEvent = { key: string; title: string; start: number; end: number; place?: string; remind?: number[] }

/** Google keeps at most 5 reminders an event, each at most 4 weeks ahead. */
export function reminders(list: number[]): number[] | undefined {
  const clean = [...new Set(list.filter((m) => Number.isFinite(m) && m >= 0 && m <= 40320).map(Math.round))].sort((a, b) => a - b).slice(0, 5)
  return clean.length ? clean : undefined
}

/** Only calendars made for this purpose: never the teacher's main calendar. */
export const validCalendarId = (id: string) => /^[A-Za-z0-9_.-]+@group\.calendar\.google\.com$/.test(id)

/** The sender is silent before this hour, so the calendar is too. */
const QUIET_UNTIL = '05:00'
const ALERT_MS = 5 * 60_000

export function plannedEvents(
  kind: CalendarKind,
  input: { groups: Group[]; students: Student[]; commitments: Commitment[]; today: string; now: number; timeZone: string } & {
    /** For the alerts calendar. */
    settings?: NotifySettings
    academies?: Academy[]
    /** Family reminders the teacher already sent. */
    marked?: Set<string>
    /** With no alerts calendar, the lesson events ring for the family reminders themselves. */
    alertsCalendar?: boolean
  },
): PlannedEvent[] {
  const { groups, students, commitments, today, now, timeZone } = input
  const out: PlannedEvent[] = []
  for (let i = 0; i < CALENDAR_DAYS; i++) {
    const date = addDays(today, i)
    if (kind === 'lessons') {
      for (const o of occurrencesOn(groups, date)) {
        if (o.cancelledBy) continue
        const g = asOn(groups.find((x) => x.id === o.groupId)!, date)
        const start = zonedInstant(date, o.time, timeZone)
        const { settings, academies = [] } = input
        const family = input.alertsCalendar
          ? []
          : g.studentIds
              .map((id) => students.find((x) => x.id === id))
              .flatMap((x) => (x && x.status === 'active' ? [remindHoursFor(x, academies, settings?.privateRemindHours ?? 0) * 60] : []))
              .filter((m) => m > 0)
        const remind = reminders([...(settings?.beforeOn ? [settings.beforeMinutes] : []), ...family])
        // The lesson's link as the place: one tap on the phone's notification opens the meeting.
        const link = lessonLink(g.studentIds, students)
        const kindWord = o.kind === 'trial' ? 'حصة تجريبية' : o.kind === 'makeup' ? 'حصة تعويض' : 'حصة'
        out.push({
          key: `lesson:${o.groupId}:${date}:${o.time}:${o.movedFrom ?? ''}`,
          title: `${kindWord} ${groupTitle(g, students)}${o.movedFrom ? ' (منقولة)' : ''}`,
          start,
          end: start + o.durationMin * 60_000,
          ...(link ? { place: link } : {}),
          ...(remind ? { remind } : {}),
        })
      }
    } else if (kind === 'alerts') {
      const { settings, academies = [], marked } = input
      const alert = (key: string, title: string, time: string) => {
        const start = zonedInstant(date, time, timeZone)
        out.push({ key, title, start, end: start + ALERT_MS, remind: [0] })
      }
      const lessons = occurrencesOn(groups, date).filter((o) => !o.cancelledBy)
      if (settings?.morningOn && lessons.length && settings.morningTime < '12:00') {
        const m = morningSummary(lessons, (id) =>
          groupTitle(
            asOn(groups.find((g) => g.id === id)!, date),
            students,
          ),
        )
        const more = lessons.length > 5 ? '…' : ''
        alert(`morning:${date}`, `${m.title}: ${m.body}${more}`, settings.morningTime < QUIET_UNTIL ? QUIET_UNTIL : settings.morningTime)
      }
      for (const r of studentRemindersFor({ today: date, groups, students, academies, privateHours: settings?.privateRemindHours ?? 0 })) {
        const time = r.dueTime < QUIET_UNTIL ? QUIET_UNTIL : r.dueTime
        if (marked?.has(r.key) || (r.date === date && r.time <= time)) continue
        alert(`student:${r.key}`, familyReminderTitle(students.find((s) => s.id === r.studentId)?.name ?? '', r, date), time)
      }
    } else {
      for (const c of commitmentsOn(commitments, date)) {
        // Without a reminder there is nothing to ring.
        const minutes = commitments.find((x) => x.id === c.id)?.remindMinutes
        if (!minutes) continue
        out.push({
          remind: [minutes],
          key: `commit:${c.id}:${date}:${c.from}`,
          title: `${COMMITMENT_KINDS[c.kind].icon} ${c.name}`,
          start: zonedInstant(date, c.from, timeZone),
          end: zonedInstant(date, c.to, timeZone),
          ...(c.place ? { place: c.place } : {}),
        })
      }
    }
  }
  return out.filter((e) => e.start > now)
}

export type StoredEvent = PlannedEvent & { id: string }

/** The least work that makes the calendar match: started events are history and stay. */
export function calendarChanges(planned: PlannedEvent[], stored: StoredEvent[], now: number): { save: PlannedEvent[]; remove: string[] } {
  const byKey = new Map(stored.map((e) => [e.key, e]))
  const keys = new Set(planned.map((e) => e.key))
  // Everything the phone shows or rings for: a changed reminder time must reach the calendar too.
  const same = (a: PlannedEvent, b: PlannedEvent) =>
    a.title === b.title && a.start === b.start && a.end === b.end && (a.place ?? '') === (b.place ?? '') && (a.remind ?? []).join() === (b.remind ?? []).join()
  return {
    save: planned.filter((e) => {
      const old = byKey.get(e.key)
      return !old || !same(e, old)
    }),
    remove: stored.filter((e) => e.start > now && !keys.has(e.key)).map((e) => e.id),
  }
}
