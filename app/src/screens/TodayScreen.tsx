import { Link } from 'react-router'
import { TopIcons } from '../components/AppShell'
import { TaskBox } from '../components/TaskBox'
import { LookDecor } from '../components/LookDecor'
import { StudentRemindersCard } from '../components/StudentRemindersCard'
import { MissingTasksCard } from '../components/MissingTasksCard'
import { ReturningStudents } from '../components/ReturningStudents'
import { useCommitments, useData, useProfile, useGroups, useSessions, useAllStudents } from '../data/data'
import { COMMITMENT_KINDS, commitmentsOn, withJobDaysOff, type CommitmentOccurrence } from '../domain/commitment'
import { useMissedLessons } from '../data/useMissed'
import { STATUS_TEXT, lessonStatus, quickRecord, sessionId, type AttendanceStatus, type Session } from '../domain/attendance'
import { countryOf } from '../domain/countries'
import { lessonLink } from '../domain/student'
import { datedDay } from '../domain/dayPlan'
import { asOn, groupTitle, membersOn, occurrencesOn, studentLocalTime, time12, type Occurrence } from '../domain/schedule'
import { DEFAULT_WORK } from './schedule/scheduleSettings'
import { lessonsWord } from '../domain/ratings'
import { dateOf, useClock } from '../lib/clock'
import { formatDayName, formatGregorian, formatHijri, hoursWords, toArabicDigits, untilText } from '../lib/format'

const stamp = () => Date.now()

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Route: / — today only: the next lesson, today's numbers and today's lessons in time order. */

export function TodayScreen() {
  const { timeZone, today, nowTime } = useClock()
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
    const found = groups.find((g) => g.id === o.groupId)
    const ids = found ? membersOn(found, o.date) : []
    return !o.cancelledBy && !!s && ids.every((id) => s.attendance[id]) && !awaitsMakeup(s)
  }
  const next = active.find((o) => o.time >= nowTime && !isDone(o))
  const done = active.filter(isDone)
  /**
   * Wrapped up: recorded for everyone, and either nobody came or what is asked next is written for each one who did.
   * Until then the lesson keeps the card, also a while after its time (a late start runs over).
   */
  const wrapped = (o: Occurrence) => {
    if (!isDone(o)) return false
    const s = sessions.find((x) => x.id === sessionId(o.groupId, o.date))!
    const found = groups.find((g) => g.id === o.groupId)
    const ids = found ? membersOn(found, o.date) : []
    return ids.filter((id) => s.attendance[id]?.status === 'p').every((id) => s.notes?.[id]?.next || s.notes?.[id]?.homework)
  }
  const nowMin = minutesOf(nowTime)
  // A later lesson starting (5 minutes before its time) takes the card.
  const laterStarted = (o: Occurrence) => active.some((x) => minutesOf(x.time) > minutesOf(o.time) && minutesOf(x.time) - 5 <= nowMin)
  // Earlier days only: today's lessons are already on screen.
  const missed = missedAll.filter((o) => o.date !== today).length
  // The group as it is that day: a sibling in place of the one they replace.
  const groupOf = (o: Occurrence) => asOn(groups.find((g) => g.id === o.groupId)!, o.date)
  const day = dateOf(today)

  const header = (
    <header className="look-hd td-head">
      <LookDecor />
      <div className="page-hd-text">
        <h1 className="td-day">{formatDayName(day)}</h1>
        <p className="td-date">
          {formatGregorian(day)}، <b>{formatHijri(day)}</b>
        </p>
      </div>
      <TopIcons />
    </header>
  )

  // A recorded lesson leaves the list (it moves to «خلصوا النهارده»), so it is not tapped again by mistake.
  // A commitment that is over joins them, so the list starts at where the day is now.
  const entries = allEntries.filter((e) => (e.type === 'commitment' ? e.c.to > nowTime : !isDone(e.o)))
  const pastCommits = todayCommitments.filter((c) => c.to <= nowTime)
  // Where the day is: before the first thing still to come (nothing on now).
  const nowAt = entries.some((e) => (e.type === 'commitment' ? e.c.from <= nowTime : minutesOf(e.o.time) <= minutesOf(nowTime) && minutesOf(nowTime) < minutesOf(e.o.time) + e.o.durationMin))
    ? -1
    : (() => {
        const i = entries.findIndex((e) => e.time > nowTime)
        return i === -1 ? entries.length : i
      })()
  const nowLine = (() => {
    if (nowAt === -1) return null
    const nextUp = entries[nowAt]
    const what = nextUp ? `، اللي جاي بعد ${untilText(minutesOf(nextUp.time) - minutesOf(nowTime))}` : entries.length || done.length || pastCommits.length ? '، خلّصت اللي عليك النهارده' : ''
    return (
      <li key="now" className="td-nowline" aria-hidden="true">
        <span>
          دلوقتي {time12(nowTime)}
          {what}
        </span>
      </li>
    )
  })()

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
    repos.sessions.put(id, quickRecord(o, groupOf(o), status, sessions.find((s) => s.id === id), stamp()))
    notify(`${groupTitle(groupOf(o), students)}: ${STATUS_TEXT[status]}، اتحفظت`)
  }

  if (loading || loadingStudents) return header

  if (students.every((s) => s.deletedAt)) {
    return (
      <>
        {header}
        <section className="td-empty">
          <h2>ابدأ بإضافة طلابك</h2>
          <p>بعدها اعمل لكل طالب حلقة بأيامها ومواعيدها، وحصص كل يوم هتظهر هنا لوحدها.</p>
          <Link to="/students/new" className="td-btn is-main">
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
        <section className="td-empty">
          <h2>اعمل أول حلقة</h2>
          <p>اختار الطالب وأيام الحصص، وحصص كل يوم هتظهر هنا لوحدها.</p>
          <Link to="/groups/new" className="td-btn is-main">
            أضف حلقة
          </Link>
          <Link to="/trial/new" className="td-btn" aria-label="حصة تجريبية جديدة">
            أو حصة تجريبية
          </Link>
        </section>
      </>
    )
  }

  // The lesson on now keeps the card from 15 minutes before its time until it is wrapped up, up to 30 minutes after
  // its time is over, so a late start does not lose it; a later lesson starting takes over.
  const current = active.find(
    (o) => !wrapped(o) && minutesOf(o.time) - 15 <= nowMin && nowMin < minutesOf(o.time) + o.durationMin + 30 && !laterStarted(o),
  )
  // Its time is over and it is still not recorded: it stays in front rather than «خلصت حصص النهارده».
  const pending = active.find((o) => !isDone(o) && minutesOf(o.time) + o.durationMin <= nowMin)
  const hero = current ?? next ?? pending
  const heroTitle = hero ? groupTitle(groupOf(hero), students) : ''
  const heroMeet = hero ? lessonLink(groupOf(hero).studentIds, students) : null
  const heroStatus = hero ? lessonStatus(sessions.find((s) => s.id === sessionId(hero.groupId, hero.date))) : undefined
  return (
    <>
      {header}

      {hero ? (
        <section className="td-hero" aria-label={current ? `الحصة دلوقتي: ${heroTitle}` : hero === pending ? `لسه ما اتسجلتش: ${heroTitle}` : `الحصة الجاية: ${heroTitle}`}>
          <small>
            {current
              ? nowMin < minutesOf(hero.time) + hero.durationMin
                ? `الحصة دلوقتي، لحد ${time12(endOf(hero))}`
                : `الحصة دلوقتي، وقتها خلص ${time12(endOf(hero))}`
              : hero === pending
                ? `وقتها عدّى، ولسه ما اتسجلتش`
                : minutesOf(hero.time) <= minutesOf(nowTime)
                ? 'الحصة الجاية: دلوقتي'
                : `الحصة الجاية بعد ${untilText(minutesOf(hero.time) - minutesOf(nowTime))}`}
          </small>
          <div className="td-hero-row">
            <b>{heroTitle}</b>
            <b>{time12(hero.time)}</b>
          </div>
          <div className="td-hero-task">
            {groupOf(hero).studentIds.map((id, _, ids) => {
              const st = students.find((x) => x.id === id)
              return st ? <TaskBox key={id} student={st} sessions={sessions} date={hero.date} title={ids.length > 1 ? st.name : undefined} /> : null
            })}
          </div>
          <div className="td-hero-btns">
            <Link to={`/lessons/${hero.groupId}/${hero.date}`} className="td-btn">
              ادخل الحصة
            </Link>
            {heroMeet ? (
              <a
                className="td-btn"
                href={heroMeet}
                target="_blank"
                rel="noreferrer"
                aria-label={`رابط حلقة ${heroTitle}`}
                // Opening the lesson starts it: one-student lessons are marked present (one tap to change).
                onClick={() => !heroStatus && groupOf(hero).studentIds.length === 1 && record(hero, 'p')}
              >
                رابط الزوم
              </a>
            ) : (
              <Link className="td-btn is-off" to={`/students/${groupOf(hero).studentIds[0]}/edit`} aria-label={`مفيش رابط حلقة لـ ${heroTitle}، ضيفه من بيانات الطالب`}>
                ضيف رابط الزوم
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section className="td-hero is-quiet">
          <b>{active.length ? 'خلصت حصص النهارده' : 'مفيش حصص النهارده'}</b>
          <small>
            مواعيد باقي الأيام في <Link to="/schedule">الجدول</Link>
          </small>
        </section>
      )}

      {missed > 0 && (
        <section className="td-need" aria-label="محتاج منك">
          <Link to="/schedule?panel=missed" aria-label={`ناقص تسجيل: ${lessonsWord(missed)} فاتت من غير تسجيل`}>
            <b>ناقص تسجيل: {lessonsWord(missed)}</b>
            <span aria-hidden="true">‹</span>
          </Link>
        </section>
      )}

      <ReturningStudents />

      <StudentRemindersCard />

      {lessons.length > 0 || todayCommitments.length > 0 ? (
        <>
          {(active.length > 0 || todayCommitments.length > 0) && (
            <TodayBrief
              lessons={active}
              done={done.length}
              commitments={todayCommitments.length}
              nowTime={nowTime}
              free={
                datedDay({ groups, commitments, date: today, work: profile.workHours ?? DEFAULT_WORK, workDays: profile.workDays, jobDaysOff: profile.jobDaysOff, daysOff: profile.daysOff }).free
              }
            />
          )}

          <div className="td-list">
            {done.length + pastCommits.length > 0 && (
              <details className="td-done">
                <summary>
                  خلصوا النهارده {toArabicDigits(done.length + pastCommits.length)}
                  <span aria-hidden="true">‹</span>
                </summary>
                <ul aria-label="اللي خلص النهارده">
                  {done.map((o) => {
                    const status = lessonStatus(sessions.find((s) => s.id === sessionId(o.groupId, o.date)))
                    const title = groupTitle(groupOf(o), students)
                    return (
                      <li key={`${o.groupId}-${o.time}`}>
                        <Link to={`/lessons/${o.groupId}/${o.date}`} aria-label={`تعديل حصة ${title}`}>
                          <b>{title}</b>
                          <small>{time12(o.time)}</small>
                        </Link>
                        <span className={`td-tag is-${status ?? 'mixed'}`}>{status && status !== 'mixed' ? STATUS_TEXT[status] : 'اتسجل'}</span>
                        {status === 'e' && (
                          <button type="button" className="td-link" onClick={() => noMakeup(o, false)}>
                            رجوع عن «من غير تعويض»
                          </button>
                        )}
                      </li>
                    )
                  })}
                  {pastCommits.map((c) => (
                    <li key={`c-${c.id}-${c.from}`}>
                      <Link to={`/commitments/${c.id}`}>
                        <b>
                          <span aria-hidden="true">{COMMITMENT_KINDS[c.kind].icon}</span> {c.name}
                        </b>
                        <small>{time12(c.from)}</small>
                      </Link>
                      <span className="td-tag">{COMMITMENT_KINDS[c.kind].label}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <ol aria-label="حصص اليوم">
              {entries.map((e, i) => {
                // The «now» line already says how long until the next thing.
                const gap = i === nowAt ? null : gapBefore(entries, i, nowTime)
                const row =
                e.type === 'commitment' ? (
                  <CommitmentRow key={`c-${e.c.id}-${e.c.from}`} c={e.c} now={e.c.from <= nowTime && nowTime < e.c.to} past={e.c.to <= nowTime} />
                ) : (
                  <LessonRow
                    key={`${e.o.groupId}-${e.o.time}`}
                    o={e.o}
                    title={groupTitle(groupOf(e.o), students)}
                    session={sessions.find((s) => s.id === sessionId(e.o.groupId, e.o.date))}
                    started={e.o.time <= nowTime}
                    now={minutesOf(e.o.time) <= minutesOf(nowTime) && minutesOf(nowTime) < minutesOf(e.o.time) + e.o.durationMin}
                    href={`/lessons/${e.o.groupId}/${e.o.date}`}
                    localTimes={localTimes(e.o, groupOf(e.o).studentIds, students, timeZone)}
                    onRecord={groupOf(e.o).studentIds.length === 1 ? (st) => record(e.o, st) : undefined}
                    attendanceHref={`/attendance?date=${today}&focus=${e.o.groupId}`}
                    makeupHref={`/reschedule?mode=move&group=${e.o.groupId}&date=${e.o.movedFrom ?? e.o.date}`}
                    onNoMakeup={() => noMakeup(e.o, true)}
                    onUndo={() => undo(e.o)}
                  />
                )
                const out = gap ? [<li key={`gap-${i}`} className="td-gap" aria-hidden="true">{gap}</li>, row] : [row]
                return i === nowAt ? [nowLine, ...out] : out
              })}
              {nowAt === entries.length && nowLine}
            </ol>
          </div>
        </>
      ) : null}

      <MissingTasksCard />
    </>
  )
}

const endOf = (o: Occurrence) => {
  const m = minutesOf(o.time) + o.durationMin
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Every student excused and the teacher hasn't said yet whether the lesson is made up. */
const awaitsMakeup = (s: Session) => lessonStatus(s) === 'e' && !s.noMakeup

/** A free stretch of 45 minutes or more between two things still to come, shown between them. */
type Entry = { type: 'lesson'; time: string; o: Occurrence } | { type: 'commitment'; time: string; c: CommitmentOccurrence }
const entryEnd = (e: Entry) => (e.type === 'lesson' ? minutesOf(e.o.time) + e.o.durationMin : minutesOf(e.c.to))
function gapBefore(entries: Entry[], i: number, nowTime: string): string | null {
  if (i === 0) return null
  const from = Math.max(entryEnd(entries[i - 1]), minutesOf(nowTime))
  const to = minutesOf(entries[i].time)
  return to - from >= 45 ? `فاضي ${hoursWords(to - from)}` : null
}

/** «النهارده»: how many lessons and hours, from when to when, how far along, and the longest free time still ahead. */
function TodayBrief({ lessons, done, commitments, nowTime, free }: { lessons: Occurrence[]; done: number; commitments: number; nowTime: string; free: { from: number; to: number }[] }) {
  const minutes = lessons.reduce((n, o) => n + o.durationMin, 0)
  const first = lessons[0]
  const last = lessons.at(-1)
  const now = minutesOf(nowTime)
  const ahead = free
    .map((f) => ({ from: Math.max(f.from, now), to: f.to }))
    .filter((f) => f.to - f.from >= 30)
    .sort((a, b) => b.to - b.from - (a.to - a.from))[0]
  const clock = (m: number) => time12(`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  const count = lessons.length === 1 ? 'حصة واحدة' : lessons.length === 2 ? 'حصتين' : `${toArabicDigits(lessons.length)} حصص`
  return (
    <section className="td-brief" aria-label="النهارده باختصار">
      <p>
        {lessons.length ? (
          <>
            <b>{count}</b>، {hoursWords(minutes)}
            {first && last && (first === last ? `، الساعة ${time12(first.time)}` : `، من ${time12(first.time)} لـ ${time12(last.time)}`)}
          </>
        ) : (
          <b>مفيش حصص</b>
        )}
        {commitments > 0 && `، و${commitments === 1 ? 'التزام واحد' : commitments === 2 ? 'التزامين' : `${toArabicDigits(commitments)} التزامات`}`}.
      </p>
      {lessons.length > 0 && (
        <div className="td-brief-bar" role="img" aria-label={`خلّصت ${toArabicDigits(done)} من ${toArabicDigits(lessons.length)}`}>
          {lessons.map((o, i) => (
            <span key={`${o.groupId}-${o.time}`} className={i < done ? 'is-done' : ''} />
          ))}
        </div>
      )}
      <p className="td-brief-sub">
        {lessons.length > 0 && (done === lessons.length ? 'خلّصت كل الحصص' : done ? `خلّصت ${toArabicDigits(done)}، فاضل ${toArabicDigits(lessons.length - done)}` : 'لسه مابدأتش')}
        {ahead && `${lessons.length ? '. ' : ''}أطول وقت فاضي: ${clock(ahead.from)} لـ ${clock(ahead.to)}`}
      </p>
    </section>
  )
}

/** A commitment on today's list. */
function CommitmentRow({ c, now, past }: { c: CommitmentOccurrence; now: boolean; past: boolean }) {
  return (
    <li className={`td-row ck-${c.kind}${now ? ' is-now' : ''}${past ? ' is-past' : ''}`}>
      <div className="td-time">
        <b>{time12(c.from)}</b>
        <small>{time12(c.to)}</small>
      </div>
      <div className="td-body">
        <Link to={`/commitments/${c.id}`} className="td-row-main">
          <b>
            <span aria-hidden="true">{COMMITMENT_KINDS[c.kind].icon}</span> {c.name}
          </b>
          <small>{now ? 'دلوقتي' : COMMITMENT_KINDS[c.kind].label}</small>
        </Link>
      </div>
    </li>
  )
}

const KIND_TEXT = { regular: '', makeup: 'تعويض', trial: 'تجريبية' } as const

/** One lesson on today's list. حضر / غاب / اعتذر show only once its time has come, so they take no space before. */
function LessonRow({
  o,
  title,
  session,
  started,
  now = false,
  href,
  localTimes,
  onRecord,
  attendanceHref,
  makeupHref,
  onNoMakeup,
  onUndo,
}: {
  o: Occurrence
  title: string
  session?: Session
  started: boolean
  now?: boolean
  href: string
  localTimes: string[]
  onRecord?: (status: AttendanceStatus) => void
  attendanceHref: string
  makeupHref: string
  onNoMakeup: () => void
  onUndo: () => void
}) {
  const status = lessonStatus(session)
  return (
    <li className={`td-row is-lesson${o.cancelledBy ? ' is-cancelled' : ''}${now ? ' is-now' : ''}`} id={`lesson-${o.groupId}`}>
      <div className="td-time">
        <b>{time12(o.time)}</b>
        <small>{time12(endOf(o))}</small>
      </div>
      <div className="td-body">
      <Link to={href} className="td-row-main" aria-label={title}>
        <b>{title}</b>
        <small>
          {now ? 'دلوقتي، ' : ''}
          {hoursWords(o.durationMin)}
          {localTimes.map((t) => `، ${t}`).join('')}
        </small>
      </Link>
      {(KIND_TEXT[o.kind] || o.movedFrom || o.cancelledBy) && (
        <span className="td-tags">
          {KIND_TEXT[o.kind] && <span className="td-tag">{KIND_TEXT[o.kind]}</span>}
          {o.movedFrom && <span className="td-tag">منقولة</span>}
          {o.cancelledBy && <span className="td-tag">ملغاة</span>}
        </span>
      )}
      {!o.cancelledBy && session && awaitsMakeup(session) && (
        <div className="td-makeup" role="group" aria-label={`تعويض ${title}`}>
          <span>اعتذر. تعوّض الحصة؟</span>
          <Link to={makeupHref} className="td-chip is-main">
            تعويض في موعد تاني
          </Link>
          <button type="button" className="td-chip" onClick={onNoMakeup}>
            من غير تعويض
          </button>
          <button type="button" className="td-link" onClick={onUndo}>
            تراجع
          </button>
        </div>
      )}
      {!o.cancelledBy && !status && started &&
        (onRecord ? (
          <span className="td-att" role="group" aria-label={`حضور ${title}`}>
            {(['p', 'a', 'e'] as const).map((s) => (
              <button key={s} type="button" className="td-chip" aria-label={`${title}: ${STATUS_TEXT[s]}`} onClick={() => onRecord(s)}>
                {STATUS_TEXT[s]}
              </button>
            ))}
          </span>
        ) : (
          <Link to={attendanceHref} className="td-chip">
            سجّل الحضور
          </Link>
        ))}
      </div>
    </li>
  )
}

function localTimes(o: Occurrence, studentIds: string[], students: { id: string; timeZone?: string }[], teacherTz: string): string[] {
  const zones = new Set(studentIds.map((id) => students.find((s) => s.id === id)?.timeZone).filter((tz): tz is string => !!tz && tz !== teacherTz))
  return [...zones].map((tz) => `${time12(studentLocalTime(o.date, o.time, teacherTz, tz))} في ${countryOf(tz)?.name ?? tz}`)
}
