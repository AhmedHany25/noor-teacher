import type { ReactNode } from 'react'
import { TodayDigest } from './TodayDigest'
import { Link } from 'react-router'
import { BookIcon, CashIcon, CircleIcon, GamesIcon, ReportIcon, SettingsIcon, TrialIcon, VideoIcon, WeekIcon } from '../components/icons'
import { PageHeader } from '../components/PageHeader'
import { useDesign } from '../lib/look'
import { TaskBox } from '../components/TaskBox'
import { StudentRemindersCard } from '../components/StudentRemindersCard'
import { FinishedMonthsCard } from './academies/FinishedMonths'
import '../styles/dues.css'
import { useCommitments, useData, useProfile, useGroups, useSessions, useAllStudents } from '../data/data'
import { COMMITMENT_KINDS, commitmentsOn, withJobDaysOff, type CommitmentOccurrence } from '../domain/commitment'
import { useMissedLessons } from '../data/useMissed'
import { STATUS_TEXT, lessonStatus, quickRecord, sessionId, type AttendanceStatus, type Session } from '../domain/attendance'
import { countryOf } from '../domain/countries'
import { lessonLink } from '../domain/student'
import { groupTitle, occurrencesOn, studentLocalTime, time12, type Occurrence } from '../domain/schedule'
import { dateOf, useClock } from '../lib/clock'
import { formatDayName, formatGregorian, formatHijri, toArabicDigits, untilText } from '../lib/format'

const stamp = () => Date.now()

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Route: / — today only: the next lesson, today's numbers and today's lessons in time order. */
/** Pages that don't fit the phone's bottom bar: one slim row of icons instead of opening «المزيد». */
const QUICK_PAGES = [
  { to: '/schedule', label: 'جدولي', icon: <WeekIcon /> },
  { to: '/commitments', label: 'التزاماتي', icon: <CircleIcon /> },
  { to: '/games', label: 'الألعاب', icon: <GamesIcon /> },
  { to: '/ratings', label: 'التقييمات', icon: <ReportIcon /> },
  { to: '/settings', label: 'الإعدادات', icon: <SettingsIcon /> },
]

export function TodayScreen() {
  const { timeZone, today, nowTime } = useClock()
  const design = useDesign()
  const { repos, notify } = useData()
  const { items: groups, loading } = useGroups()
  const { items: students, loading: loadingStudents } = useAllStudents()
  const { items: sessions } = useSessions()
  const missedAll = useMissedLessons().missed
  const lessons = occurrencesOn(groups, today)
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()
  const todayCommitments = commitmentsOn(withJobDaysOff(commitments, profile.jobDaysOff), today)
  const allEntries: ({ type: 'lesson'; time: string; o: Occurrence } | { type: 'commitment'; time: string; c: CommitmentOccurrence })[] = [
    ...lessons.map((o) => ({ type: 'lesson' as const, time: o.time, o })),
    ...todayCommitments.map((c) => ({
      type: 'commitment' as const,
      time: c.from,
      c,
    })),
  ].sort((a, b) => a.time.localeCompare(b.time))
  const active = lessons.filter((o) => !o.cancelledBy)
  // Recorded for every student: a shared lesson with someone still missing stays on the list.
  const isDone = (o: Occurrence) => {
    const s = sessions.find((x) => x.id === sessionId(o.groupId, o.date))
    const ids = groups.find((g) => g.id === o.groupId)?.studentIds ?? []
    return !o.cancelledBy && !!s && ids.every((id) => s.attendance[id]) && !awaitsMakeup(s)
  }
  const next = active.find((o) => o.time >= nowTime && !isDone(o))
  const done = active.filter(isDone)
  const recorded = done.length
  // Opening the lesson link records it; it stays in sight, with what is asked of the student, until its time is over.
  const running = done.filter(
    (o) =>
      minutesOf(o.time) - 15 <= minutesOf(nowTime) &&
      minutesOf(nowTime) < minutesOf(o.time) + o.durationMin &&
      ['p', 'mixed'].includes(lessonStatus(sessions.find((s) => s.id === sessionId(o.groupId, o.date))) ?? ''),
  )
  const tasks = (o: Occurrence) =>
    groupOf(o).studentIds.flatMap((id, _, ids) => {
      const st = students.find((x) => x.id === id)
      return st ? [<TaskBox key={id} student={st} sessions={sessions} date={o.date} title={ids.length > 1 ? st.name : undefined} />] : []
    })
  // Earlier days only: today's lessons are already on screen.
  const missed = missedAll.filter((o) => o.date !== today).length
  const groupOf = (o: Occurrence) => groups.find((g) => g.id === o.groupId)!
  const day = dateOf(today)
  const activeStudents = students.filter((x) => x.status === 'active').length

  const header = (
    <PageHeader
      big
      title={formatDayName(day)}
      subtitle={
        <>
          <span>{formatGregorian(day)}</span>
          <span className="band-gold">{formatHijri(day)}</span>
        </>
      }
    />
  )

  // A recorded lesson leaves the list (it moves to «اتسجلت» below), so it is not tapped again by mistake.
  const entries = allEntries.filter((e) => e.type === 'commitment' || !isDone(e.o))

  /** Excused, no decision yet: the lesson stays on the list with «make it up» or «no makeup». */
  function noMakeup(o: Occurrence, on: boolean) {
    const s = sessions.find((x) => x.id === sessionId(o.groupId, o.date))
    if (!s) return
    const { id, noMakeup: _n, ...rest } = s
    repos.sessions.put(id, { ...rest, ...(on ? { noMakeup: true } : {}), updatedAt: stamp() })
    notify(on ? 'تمام، من غير تعويض' : 'رجعت تستنى قرار التعويض')
  }

  function undo(o: Occurrence) {
    repos.sessions.remove(sessionId(o.groupId, o.date))
    notify('اتلغى التسجيل')
  }

  function record(o: Occurrence, status: AttendanceStatus) {
    const id = sessionId(o.groupId, o.date)
    repos.sessions.put(
      id,
      quickRecord(
        o,
        groupOf(o),
        status,
        sessions.find((s) => s.id === id),
        stamp(),
      ),
    )
    notify(`${groupTitle(groupOf(o), students)}: ${STATUS_TEXT[status]}، اتحفظت`)
  }

  if (loading || loadingStudents) return header

  if (students.every((s) => s.deletedAt)) {
    return (
      <>
        {header}
        <section className="empty card">
          <h2>ابدأ بإضافة طلابك</h2>
          <p>بعدها اعمل لكل طالب حلقة بأيامها ومواعيدها، وحصص كل يوم هتظهر هنا لوحدها.</p>
          <Link to="/students/new" className="btn btn-primary empty-cta">
            أضف طلابك
          </Link>
        </section>
      </>
    )
  }

  if (groups.every((g) => g.archived)) {
    return (
      <>
        {header}
        <section className="empty card">
          <h2>اعمل أول حلقة</h2>
          <p>اختار الطالب وأيام الحصص، وحصص كل يوم هتظهر هنا لوحدها.</p>
          <Link to="/groups/new" className="btn btn-primary empty-cta">
            أضف حلقة
          </Link>
          <Link to="/trial/new" className="btn btn-quiet empty-cta" aria-label="حصة تجريبية جديدة">
            أو حصة تجريبية
          </Link>
        </section>
      </>
    )
  }

  return (
    <>
      {header}

      {design === 'glass' ? (
        <>
          <section className="day-stats" aria-label="ملخص اليوم">
            {next ? (
              <Link to={`/lessons/${next.groupId}/${next.date}`} className="day-stat is-next" aria-label={`الحصة الجاية: ${groupTitle(groupOf(next), students)}`}>
                <b>{time12(next.time)}</b>
                <small>{minutesOf(next.time) <= minutesOf(nowTime) ? 'الحصة الجاية دلوقتي' : `الجاية بعد ${untilText(minutesOf(next.time) - minutesOf(nowTime))}`}</small>
              </Link>
            ) : (
              <p className="day-stat">
                <b>{active.length ? '✓' : '—'}</b>
                <small>{active.length ? 'خلصت حصص النهارده' : 'مفيش حصص النهارده'}</small>
              </p>
            )}
            <p className="day-stat">
              <b>
                {toArabicDigits(recorded)} من {toArabicDigits(active.length)}
              </b>
              <small>اتسجلت</small>
            </p>
            {missed > 0 && (
              <Link to="/attendance?status=none&preset=month" className="day-stat is-warn" aria-label={`${toArabicDigits(missed)} حصص فاتت من غير تسجيل`}>
                <b>{toArabicDigits(missed)}</b>
                <small>فاتت من غير تسجيل</small>
              </Link>
            )}
            {missed === 0 && (
              <Link to="/students" className="day-stat">
                <b>{toArabicDigits(activeStudents)}</b>
                <small>طالب نشط</small>
              </Link>
            )}
          </section>
          <nav className="quick-strip" aria-label="صفحات تانية">
            {QUICK_PAGES.map((q) => (
              <Link key={q.to} to={q.to} className="quick-item">
                <span className="quick-icon">{q.icon}</span>
                {q.label}
              </Link>
            ))}
          </nav>
        </>
      ) : (
        <>
          <nav className="shortcuts" aria-label="اختصارات">
            <Link to="/commitments" className="shortcut">
              <span className="shortcut-icon">
                <CircleIcon />
              </span>
              التزاماتي
            </Link>
            <Link to={next ? `/games?student=${groupOf(next).studentIds[0]}` : '/games'} className="shortcut" aria-label={next ? 'الألعاب لطالب الحصة الجاية' : 'الألعاب'}>
              <span className="shortcut-icon">
                <GamesIcon />
              </span>
              الألعاب
            </Link>
            <Link to="/trial/new" className="shortcut" aria-label="حصة تجريبية جديدة">
              <span className="shortcut-icon">
                <TrialIcon />
              </span>
              تجريبية
            </Link>
            <Link to="/schedule" className="shortcut">
              <span className="shortcut-icon">
                <WeekIcon />
              </span>
              جدولي
            </Link>
            <Link to="/ratings" className="shortcut">
              <span className="shortcut-icon">
                <ReportIcon />
              </span>
              التقييمات
            </Link>
            <Link to="/payments/new" className="shortcut" aria-label="تسجيل مبلغ مستلم">
              <span className="shortcut-icon">
                <CashIcon />
              </span>
              مبلغ
            </Link>
            <Link to={next ? `/mushaf?student=${groupOf(next).studentIds[0]}` : '/mushaf'} className="shortcut" aria-label={next ? 'المصحف لطالب الحصة الجاية' : 'المصحف'}>
              <span className="shortcut-icon">
                <BookIcon />
              </span>
              المصحف
            </Link>
          </nav>

          {active.length > 0 || missed > 0 ? (
            <section className="day-card" aria-label="الحصة الجاية">
              {next ? (
                <Link to={`/lessons/${next.groupId}/${next.date}`} className="day-next" aria-label={`الحصة الجاية: ${groupTitle(groupOf(next), students)}`}>
                  <b>{minutesOf(next.time) <= minutesOf(nowTime) ? 'الحصة الجاية دلوقتي' : `الحصة الجاية بعد ${untilText(minutesOf(next.time) - minutesOf(nowTime))}`}</b>
                  <span>
                    {groupTitle(groupOf(next), students)}، {time12(next.time)}
                  </span>
                </Link>
              ) : active.length > 0 ? (
                <p className="day-next">
                  <b>خلصت حصص النهارده</b>
                  <span>{recorded === active.length ? 'كلها متسجلة' : `فاضل تسجيل ${toArabicDigits(active.length - recorded)}`}</span>
                </p>
              ) : null}
              {active.length > 0 && (
                <div className="day-progress">
                  <div className="day-bar" aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.round((recorded / active.length) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="field-hint">
                    {toArabicDigits(recorded)} من {toArabicDigits(active.length)} اتسجلت
                  </span>
                </div>
              )}
              {missed > 0 && (
                <Link to="/attendance?status=none&preset=month" className="tag tag-warn day-missed" aria-label={`${toArabicDigits(missed)} حصص فاتت من غير تسجيل`}>
                  {toArabicDigits(missed)} {missed === 1 ? 'حصة فاتت' : 'حصص فاتت'}، سجّلها
                </Link>
              )}
            </section>
          ) : null}
        </>
      )}

      {running.map((o) => {
        const meet = lessonLink(groupOf(o).studentIds, students)
        const title = groupTitle(groupOf(o), students)
        return (
          <section key={`${o.groupId}-${o.time}`} className="card running" aria-label={`الحصة دلوقتي: ${title}`}>
            <h2>
              {title} <small>الحصة دلوقتي</small>
            </h2>
            {tasks(o)}
            <div className="running-actions">
              <Link to={`/mushaf?student=${groupOf(o).studentIds[0]}&session=${sessionId(o.groupId, o.date)}`} className="btn btn-primary">
                المصحف
              </Link>
              <Link to={`/lessons/${o.groupId}/${o.date}`} className="btn btn-quiet">
                الحصة
              </Link>
              {meet && (
                <a href={meet} target="_blank" rel="noreferrer" className="btn btn-quiet">
                  رابط الحصة
                </a>
              )}
            </div>
          </section>
        )
      })}

      <TodayDigest lessons={lessons} sessions={sessions} groups={groups} commitments={todayCommitments} nowTime={nowTime} missed={missed} />

      <StudentRemindersCard />
      <FinishedMonthsCard />

      {lessons.length === 0 && todayCommitments.length === 0 ? (
        <section className="empty card">
          <h2>لا توجد حصص اليوم</h2>
          <p>
            يوم راحة. مواعيد باقي الأيام في <Link to="/schedule">جدولي</Link>.
          </p>
        </section>
      ) : (
        <>
          <ol className="timeline" aria-label="حصص اليوم">
            {entries.map((e, i) => {
              const showNow = e.time > nowTime && i > 0 && entries[i - 1].time <= nowTime
              if (e.type === 'commitment')
                return <CommitmentRow key={`c-${e.c.id}-${e.c.from}`} c={e.c} past={e.c.to <= nowTime} now={e.c.from <= nowTime && nowTime < e.c.to} showNow={showNow} />
              const o = e.o
              const group = groupOf(o)
              return (
                <TimelineRow
                  key={`${o.groupId}-${o.time}`}
                  o={o}
                  title={groupTitle(group, students)}
                  session={sessions.find((s) => s.id === sessionId(o.groupId, o.date))}
                  isNext={o === next}
                  past={o.time <= nowTime}
                  showNow={showNow}
                  href={`/attendance?date=${today}&focus=${o.groupId}`}
                  localTimes={localTimes(o, group.studentIds, students, timeZone)}
                  meet={lessonLink(group.studentIds, students)}
                  addLinkHref={`/students/${group.studentIds[0]}/edit`}
                  onRecord={group.studentIds.length === 1 ? (st) => record(o, st) : undefined}
                  makeupHref={`/reschedule?mode=move&group=${o.groupId}&date=${o.movedFrom ?? o.date}`}
                  onNoMakeup={() => noMakeup(o, true)}
                  onUndo={() => undo(o)}
                  tasks={o.kind === 'trial' ? undefined : tasks(o)}
                />
              )
            })}
          </ol>
          {done.length > 0 && (
            <details className="more done-today">
              <summary>اتسجلت النهارده ({toArabicDigits(done.length)})</summary>
              <ul className="done-list" aria-label="حصص اتسجلت">
                {done.map((o) => {
                  const status = lessonStatus(sessions.find((s) => s.id === sessionId(o.groupId, o.date)))
                  return (
                    <li key={`${o.groupId}-${o.time}`}>
                      <span className="tl-time">{time12(o.time)}</span>
                      <b>{groupTitle(groupOf(o), students)}</b>
                      {status && status !== 'mixed' ? <span className={`tag att-tag-${status}`}>{STATUS_TEXT[status]}</span> : <span className="tag">اتسجل الحضور</span>}
                      {status === 'e' && (
                        <>
                          <span className="tag tag-muted">من غير تعويض</span>
                          <button type="button" className="link-btn" onClick={() => noMakeup(o, false)}>
                            رجوع عن القرار
                          </button>
                        </>
                      )}
                      <Link to={`/lessons/${o.groupId}/${o.date}`} className="link-btn" aria-label={`تعديل حصة ${groupTitle(groupOf(o), students)}`}>
                        تعديل
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
        </>
      )}
    </>
  )
}

/** Every student excused and the teacher hasn't said yet whether the lesson is made up. */
const awaitsMakeup = (s: Session) => lessonStatus(s) === 'e' && !s.noMakeup

/** A commitment on today's timeline, in its kind's colour. */
function CommitmentRow({ c, past, now, showNow }: { c: CommitmentOccurrence; past: boolean; now: boolean; showNow: boolean }) {
  return (
    <li className={`tl-row tl-commit ck-${c.kind}${past ? ' is-past' : ''}`}>
      {showNow && (
        <span className="tl-now" aria-hidden="true">
          <span>دلوقتي</span>
        </span>
      )}
      <span className="tl-time">{time12(c.from)}</span>
      <span className="tl-dot" aria-hidden="true" />
      <Link to={`/commitments/${c.id}`} className="tl-card">
        <span className="tl-main">
          <span className="tl-title">
            {COMMITMENT_KINDS[c.kind].icon} {c.name}
          </span>
          <span className="tl-meta">
            لحد {time12(c.to)}
            {c.place ? ` · ${c.place}` : ''}
          </span>
        </span>
        <span className="tl-tags">{now ? <span className="tag tag-next">دلوقتي</span> : <span className="tag">{COMMITMENT_KINDS[c.kind].label}</span>}</span>
      </Link>
    </li>
  )
}

const KIND_TEXT = { regular: '', makeup: 'تعويض', trial: 'تجريبية' } as const

/** One lesson on today's timeline: time, a dot coloured by its state, and a small card. */
function TimelineRow({
  o,
  title,
  session,
  isNext,
  past,
  showNow,
  href,
  localTimes,
  meet,
  addLinkHref,
  onRecord,
  makeupHref,
  onNoMakeup,
  onUndo,
  tasks,
}: {
  o: Occurrence
  title: string
  session?: Session
  isNext: boolean
  past: boolean
  showNow: boolean
  href: string
  localTimes: string[]
  /** The student's lesson link; null shows a faded button that opens their form to add one. */
  meet?: string | null
  addLinkHref?: string
  /** One tap saves the attendance (lessons of one student). */
  onRecord?: (status: AttendanceStatus) => void
  makeupHref?: string
  onNoMakeup?: () => void
  onUndo?: () => void
  /** What is asked of each student for this lesson. */
  tasks?: ReactNode
}) {
  const status = lessonStatus(session)
  const state = o.cancelledBy ? 'cancelled' : status ? status : isNext ? 'next' : past ? 'due' : 'later'
  return (
    <li className={`tl-row tl-${state}`} id={`lesson-${o.groupId}`}>
      {showNow && (
        <span className="tl-now" aria-hidden="true">
          <span>دلوقتي</span>
        </span>
      )}
      <span className="tl-time">{time12(o.time)}</span>
      <span className="tl-dot" aria-hidden="true" />
      <div className="tl-card">
        <Link to={href} className="tl-open">
          <span className="tl-main">
            <span className="tl-title">{title}</span>
            <span className="tl-meta">
              {toArabicDigits(o.durationMin)} دقيقة
              {localTimes.map((t) => ` · ${t}`).join('')}
            </span>
          </span>
          <span className="tl-tags">
            {KIND_TEXT[o.kind] && <span className="tag">{KIND_TEXT[o.kind]}</span>}
            {o.movedFrom && <span className="tag">منقولة</span>}
            {o.cancelledBy ? (
              <span className="tag tag-muted">ملغاة</span>
            ) : status && status !== 'mixed' ? (
              <span className={`tag att-tag-${status}`}>{STATUS_TEXT[status]}</span>
            ) : status === 'mixed' ? (
              <span className="tag">اتسجل الحضور</span>
            ) : isNext ? (
              <span className="tag tag-next">الحصة الجاية</span>
            ) : past ? (
              <span className="tag tag-warn">سجّل</span>
            ) : null}
          </span>
        </Link>
        {!o.cancelledBy &&
          meet !== undefined &&
          (meet ? (
            <a
              className="meet-btn"
              href={meet}
              target="_blank"
              rel="noreferrer"
              aria-label={`رابط حلقة ${title}`}
              // Opening the lesson starts it: one-student lessons are marked present (one tap to change).
              onClick={() => !status && onRecord?.('p')}
            >
              <VideoIcon />
            </a>
          ) : (
            <Link className="meet-btn is-off" to={addLinkHref ?? '/students'} aria-label={`مفيش رابط حلقة لـ ${title}، ضيفه من بيانات الطالب`}>
              <VideoIcon />
            </Link>
          ))}
      </div>
      {!o.cancelledBy && !status && tasks && <div className="tl-tasks">{tasks}</div>}
      {!o.cancelledBy && session && awaitsMakeup(session) && (
        <div className="tl-makeup" role="group" aria-label={`تعويض ${title}`}>
          <span>اعتذر. تعوّض الحصة؟</span>
          <Link to={makeupHref ?? '/reschedule'} className="btn btn-primary btn-sm">
            تعويض في موعد تاني
          </Link>
          <button type="button" className="btn btn-quiet btn-sm" onClick={onNoMakeup}>
            من غير تعويض
          </button>
          <button type="button" className="link-btn" onClick={onUndo}>
            تراجع
          </button>
        </div>
      )}
      {!o.cancelledBy && !status && onRecord && (
        <span className="tl-actions" role="group" aria-label={`حضور ${title}`}>
          {(['p', 'a', 'e'] as const).map((s) => (
            <button key={s} type="button" className={`att-btn att-${s}`} aria-label={`${title}: ${STATUS_TEXT[s]}`} onClick={() => onRecord(s)}>
              {STATUS_TEXT[s]}
            </button>
          ))}
        </span>
      )}
    </li>
  )
}

function localTimes(o: Occurrence, studentIds: string[], students: { id: string; timeZone?: string }[], teacherTz: string): string[] {
  const zones = new Set(studentIds.map((id) => students.find((s) => s.id === id)?.timeZone).filter((tz): tz is string => !!tz && tz !== teacherTz))
  return [...zones].map((tz) => `${time12(studentLocalTime(o.date, o.time, teacherTz, tz))} في ${countryOf(tz)?.name ?? tz}`)
}
