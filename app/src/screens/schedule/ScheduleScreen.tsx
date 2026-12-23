import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MoreIcon, PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { useAllStudents, useCommitments, useData, useGroups, useProfile, useSessions } from '../../data/data'
import { useMissedLessons } from '../../data/useMissed'
import { useReleaseTimes } from '../../data/useReleaseTimes'
import { STATUS_TEXT, lessonStatus, quickRecord, sessionId, type AttendanceStatus, type Session } from '../../domain/attendance'
import { COMMITMENT_KINDS, withJobDaysOff, type CommitmentKind } from '../../domain/commitment'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { datedDay, owedLessons, planDaysOff, undoDaysOff, type DatedDay, type DayItem, type DaysOff, type OwedLesson } from '../../domain/dayPlan'
import { hhmm, weekSchedule } from '../../domain/freeTime'
import { WEEKDAY_NAMES, addDays, addMonths, asOn, groupTitle, membersOn, monthGrid, monthLabel, time12, weekDates, weekdayOf, type Group, type Occurrence } from '../../domain/schedule'
import { whatsappNumber, type Student } from '../../domain/student'
import { releaseTimes, stoppedHolders } from '../../domain/studentExit'
import { useClock } from '../../lib/clock'
import { hoursWords, longDate, toArabicDigits } from '../../lib/format'
import { GroupsList } from './GroupsList'
import { FreeMessage, WorkSettings } from './ScheduleSheets'
import { DEFAULT_WORK } from './scheduleSettings'

type View = 'day' | 'week' | 'month' | 'list'
const VIEWS: [View, string][] = [
  ['day', 'يوم'],
  ['week', 'أسبوع'],
  ['month', 'شهر'],
  ['list', 'قايمة'],
]
const VIEW_KEY = 'noor-schedule-v2'
const HIDE_KEY = 'noor-schedule-hide'
type Sheet = 'none' | 'menu' | 'add' | 'free' | 'hours' | 'groups' | 'off'

const stamp = () => Date.now()
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const lessonsWord = (n: number) => (n === 0 ? 'مفيش حصص' : n === 1 ? 'حصة واحدة' : n === 2 ? 'حصتين' : `${toArabicDigits(n)} ${n <= 10 ? 'حصص' : 'حصة'}`)
const dayNum = (d: string) => toArabicDigits(Number(d.slice(8)))
const dayLabel = (d: string, today: string) => `${longDate(d)}${d === today ? '، النهارده' : d === addDays(today, 1) ? '، بكرة' : ''}`
const span = (from: number, to: number) => `${time12(hhmm(from))} لـ ${time12(hhmm(to % 1440))}`

/** Route: /schedule?v=day|week|month|list&d=2026-12-21 — the real days: lessons with what became of them, commitments, free time. */
export function ScheduleScreen() {
  const { repos, notify } = useData()
  const { today, nowTime } = useClock()
  const [params, setParams] = useSearchParams()
  const { items: groups, loading } = useGroups()
  const { items: students, loading: l2 } = useAllStudents()
  const { items: sessions, loading: l3 } = useSessions()
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()
  const { missed } = useMissedLessons()
  const release = useReleaseTimes()
  const [sheet, setSheet] = useState<Sheet>('none')
  const [panel, setPanel] = useState<'' | 'missed' | 'owed'>('')
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIDE_KEY) ?? '[]') as string[]
    } catch {
      return []
    }
  })

  const view = (params.get('v') as View | null) ?? ((localStorage.getItem(VIEW_KEY) as View | null) || 'day')
  const cursor = params.get('d') ?? today
  const work = profile.workHours ?? DEFAULT_WORK
  const daysOff = profile.daysOff ?? []
  const settings = { groups, commitments, work, workDays: profile.workDays, jobDaysOff: profile.jobDaysOff, minGap: profile.minFreeGap ?? 30, daysOff }
  const dayOf = (date: string) => datedDay({ ...settings, date })
  const owed = useMemo(() => owedLessons(groups, sessions, today), [groups, sessions, today])
  const kinds = [...new Set(commitments.filter((c) => !c.archived).map((c) => c.kind))] as CommitmentKind[]

  if (loading || l2 || l3) return null

  const groupOf = (id: string) => groups.find((g) => g.id === id)
  const titleOf = (gid: string, date?: string) => {
    const g = groupOf(gid)
    return g ? groupTitle(date ? asOn(g, date) : g, students) : 'حلقة محذوفة'
  }
  const sessionOf = (o: Pick<Occurrence, 'groupId' | 'date'>) => sessions.find((x) => x.id === sessionId(o.groupId, o.date))
  const shows = (x: DayItem) => (x.type === 'lesson' ? !hidden.includes('lessons') : !hidden.includes(x.kind))
  const showFree = !hidden.includes('free')

  function go(patch: { v?: View; d?: string }) {
    const next = new URLSearchParams(params)
    if (patch.v) {
      next.set('v', patch.v)
      localStorage.setItem(VIEW_KEY, patch.v)
    }
    if (patch.d) next.set('d', patch.d)
    setPanel('')
    setParams(next, { replace: true })
  }
  function toggle(key: string) {
    const next = hidden.includes(key) ? hidden.filter((x) => x !== key) : [...hidden, key]
    setHidden(next)
    localStorage.setItem(HIDE_KEY, JSON.stringify(next))
  }
  function record(o: Occurrence, status: AttendanceStatus) {
    const g = groupOf(o.groupId)
    if (!g) return
    const id = sessionId(o.groupId, o.date)
    repos.sessions.put(id, quickRecord(o, g, status, sessionOf(o), stamp()))
    notify(`${groupTitle(asOn(g, o.date), students)}: ${STATUS_TEXT[status]}، اتحفظت`)
  }

  /** The nearest free time from now that fits a lesson this long. */
  function nearestFree(minutes: number): string | undefined {
    for (let i = 0; i < 14; i++) {
      const d = addDays(today, i)
      for (const f of dayOf(d).free) {
        const from = i === 0 ? Math.max(f.from, Math.ceil(mins(nowTime) / 15) * 15) : f.from
        if (f.to - from >= minutes) return `${WEEKDAY_NAMES[weekdayOf(d)]}${i === 0 ? ' النهارده' : i === 1 ? ' بكرة' : ''} ${time12(hhmm(from))}`
      }
    }
    return undefined
  }

  // The days the view covers, and the line that sums them up.
  const week = weekDates(cursor)
  const month = cursor.slice(0, 7)
  const days = view === 'day' ? [cursor] : view === 'month' ? monthGrid(month).filter((d) => d.startsWith(month)) : week
  const plans = days.map(dayOf)
  const count = plans.reduce((n, d) => n + d.lessons, 0)
  const teach = plans.reduce((n, d) => n + d.minutes, 0)
  const free = plans.reduce((n, d) => n + d.free.reduce((m, f) => m + f.to - f.from, 0), 0)
  const clashes = plans.reduce((n, d) => n + (d.items.some((x) => x.clash) ? 1 : 0), 0)
  const sum = [lessonsWord(count), teach ? hoursWords(teach) : '', free ? `فاضي ${hoursWords(Math.round(free / 15) * 15)}` : '', clashes ? (view === 'day' ? 'تعارض' : `تعارض ${toArabicDigits(clashes)}`) : '']
    .filter(Boolean)
    .join('، ')
  const step = (n: number) => (view === 'day' ? addDays(cursor, n) : view === 'month' ? `${addMonths(month, n)}-01` : addDays(cursor, 7 * n))
  const navLabel = view === 'day' ? dayLabel(cursor, today) : view === 'month' ? monthLabel(month) : `${shortDate(week[0])} لـ ${shortDate(week[6])}`

  const stopped = stoppedHolders(groups, students, today)
  const held = releaseTimes(groups, sessions, stopped, today, true).length

  const lessonRow = (x: Extract<DayItem, { type: 'lesson' }>, compact = false) => {
    const o = x.occ
    const s = sessionOf(o)
    const st = lessonStatus(s)
    const due = !x.cancelled && !s && (o.date < today || (o.date === today && o.time <= nowTime))
    const note = [
      time12(o.time),
      x.cancelled ? (o.cancelledBy === 'teacher' ? 'انت لغيتها' : 'الطالب لغاها') : st ? (st === 'mixed' ? 'اتسجلت' : STATUS_TEXT[st]) : due ? 'ناقص تسجيل' : '',
      o.kind === 'makeup' || o.makeupFor ? 'تعويض' : o.kind === 'trial' ? 'تجريبية' : '',
      o.movedFrom ? `اتنقلت من ${shortDate(o.movedFrom)}` : '',
      x.clash ? 'تعارض' : '',
    ]
      .filter(Boolean)
      .join('، ')
    return (
      <li key={`${o.groupId}-${o.time}`} className={['sched-row', 'sk-lesson', x.cancelled ? 'is-cancelled' : '', x.clash ? 'is-clash' : ''].join(' ')}>
        <Link to={`/lessons/${o.groupId}/${o.date}`}>
          <b>{titleOf(o.groupId, o.date)}</b>
          <small>{note}</small>
        </Link>
        {due && !compact && (
          <div className="sched-att" role="group" aria-label={`حضور ${titleOf(o.groupId, o.date)}`}>
            {(['p', 'a', 'e'] as const).map((k) => (
              <button key={k} type="button" className="btn btn-quiet" onClick={() => record(o, k)}>
                {STATUS_TEXT[k]}
              </button>
            ))}
          </div>
        )}
      </li>
    )
  }
  const commitRow = (x: Extract<DayItem, { type: 'commitment' }>) => (
    <li key={`c-${x.c.id}-${x.from}`} className={`sched-row sk-${x.kind}${x.clash ? ' is-clash' : ''}`}>
      <Link to={`/commitments/${x.c.id}`}>
        <b>{x.c.name}</b>
        <small>{[span(x.from, x.to), x.clash ? 'تعارض' : ''].filter(Boolean).join('، ')}</small>
      </Link>
    </li>
  )
  const dayRows = (d: DatedDay, compact = false) => {
    type Row = { at: number; node: ReactNode }
    const rows: Row[] = d.items.filter(shows).map((x) => ({ at: x.from, node: x.type === 'lesson' ? lessonRow(x, compact) : commitRow(x) }))
    if (showFree && !compact)
      for (const f of d.free)
        rows.push({
          at: f.from,
          node: (
            <li key={`f-${f.from}`} className="sched-row sk-free">
              <span>
                <b>فاضي {span(f.from, f.to)}</b>
              </span>
              <Link className="sched-add" to={`/groups/new?day=${weekdayOf(d.date)}&time=${hhmm(f.from)}`} aria-label={`حصة جديدة ${span(f.from, f.to)}`}>
                + حصة
              </Link>
            </li>
          ),
        })
    rows.sort((a, b) => a.at - b.at)
    return rows.map((r) => r.node)
  }

  return (
    <div className="schedule-screen">
      <PageHeader
        title="الجدول"
        action={
          <div className="band-actions">
            <button type="button" className="icon-btn" aria-label="خيارات الجدول" onClick={() => setSheet('menu')}>
              <MoreIcon />
            </button>
            <button type="button" className="icon-btn" aria-label="إضافة" onClick={() => setSheet('add')}>
              <PlusIcon />
            </button>
          </div>
        }
      />

      <div className="segmented sched-views" role="group" aria-label="شكل الجدول">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" className="segment-btn" aria-pressed={view === id && !panel} onClick={() => go({ v: id })}>
            {label}
          </button>
        ))}
      </div>

      {!panel && (
        <div className="sched-show" role="group" aria-label="اعرض">
          <span>اعرض:</span>
          {[['lessons', 'الحصص'] as const, ...kinds.map((k) => [k, COMMITMENT_KINDS[k].label] as const), ['free', 'الوقت الفاضي'] as const].map(([k, label]) => (
            <button key={k} type="button" className={`sched-chip sk-${k === 'lessons' ? 'lesson' : k}`} aria-pressed={!hidden.includes(k)} onClick={() => toggle(k)}>
              {!hidden.includes(k) && <span aria-hidden="true">✓ </span>}
              {label}
            </button>
          ))}
        </div>
      )}

      {(missed.length > 0 || owed.length > 0) && (
        <div className="sched-alerts">
          {missed.length > 0 && (
            <button type="button" className="sched-alert" aria-pressed={panel === 'missed'} onClick={() => setPanel(panel === 'missed' ? '' : 'missed')}>
              ناقص تسجيل {toArabicDigits(missed.length)}
            </button>
          )}
          {owed.length > 0 && (
            <button type="button" className="sched-alert" aria-pressed={panel === 'owed'} onClick={() => setPanel(panel === 'owed' ? '' : 'owed')}>
              حصص ماتعوضتش {toArabicDigits(owed.length)}
            </button>
          )}
        </div>
      )}

      {held > 0 && !panel && (
        <div className="notice stopped-note" role="status">
          <p>
            {held === 1 ? 'حلقة واحدة لسه حاجزة معاد' : held === 2 ? 'حلقتين لسه حاجزين معاد' : `${toArabicDigits(held)} حلقات لسه حاجزة معاد`} لطالب واقف أو محذوف، أو من غير طلاب
            {stopped.length > 0 && `: ${stopped.map((id) => students.find((x) => x.id === id)?.name ?? 'طالب محذوف').join('، ')}`}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              release(stopped, true)
              notify('المواعيد بقت فاضية')
            }}
          >
            فضّي المواعيد دي
          </button>
        </div>
      )}

      {panel === 'missed' && (
        <section aria-label="ناقص تسجيل">
          <p className="lesson-hint">{lessonsWord(missed.length)} عدّى معادها ولسه ماتسجلش حضورها.</p>
          <ul className="card sched-list">
            {missed.map((o) => (
              <li key={`${o.groupId}-${o.date}-${o.time}`} className="sched-row sk-lesson">
                <Link to={`/lessons/${o.groupId}/${o.date}`}>
                  <b>{titleOf(o.groupId, o.date)}</b>
                  <small>
                    {longDate(o.date)}، {time12(o.time)}
                  </small>
                </Link>
                <div className="sched-att" role="group" aria-label={`حضور ${titleOf(o.groupId, o.date)}`}>
                  {(['p', 'a', 'e'] as const).map((k) => (
                    <button key={k} type="button" className="btn btn-quiet" onClick={() => record(o, k)}>
                      {STATUS_TEXT[k]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {panel === 'owed' && (
        <section aria-label="حصص ماتعوضتش">
          <p className="lesson-hint">{lessonsWord(owed.length)} اتلغت أو اتأجلت ولسه ماتعوضتش.</p>
          <ul className="card sched-list">
            {owed.map((x) => (
              <OwedRow key={`${x.groupId}-${x.date}`} x={x} title={titleOf(x.groupId)} near={nearestFree(groupOf(x.groupId)?.durationMin ?? 30)} />
            ))}
          </ul>
          <p className="lesson-hint">حتى اللي لغيتها «من غير تعويض» بتفضل هنا، عشان لو حبيت تعوّضها بعدين.</p>
        </section>
      )}

      {!panel && (
        <>
          <div className="sched-nav">
            <button type="button" className="icon-btn" aria-label="اللي قبله" onClick={() => go({ d: step(-1) })}>
              ›
            </button>
            <button type="button" className="sched-nav-label" onClick={() => go({ d: today })} aria-label={`${navLabel}، دوس ترجع للنهارده`}>
              {navLabel}
            </button>
            <button type="button" className="icon-btn" aria-label="اللي بعده" onClick={() => go({ d: step(1) })}>
              ‹
            </button>
          </div>
          <p className="lesson-hint sched-sum">{sum}</p>

          {view === 'day' && (
            <>
              {plans[0].daysOff && <p className="notice sched-off">أجازة{plans[0].daysOff.note ? `: ${plans[0].daysOff.note}` : ''}</p>}
              <ul className="card sched-list" aria-label={dayLabel(cursor, today)}>
                {dayRows(plans[0])}
                {!plans[0].items.filter(shows).length && !(showFree && plans[0].free.length) && <li className="sched-empty">{plans[0].off ? 'يوم أجازة من الحصص.' : 'مفيش حاجة اليوم ده.'}</li>}
              </ul>
            </>
          )}

          {view === 'week' && <WeekGrid plans={plans} today={today} nowTime={nowTime} shows={shows} showFree={showFree} titleOf={titleOf} onDay={(d) => go({ v: 'day', d })} />}

          {view === 'month' && <MonthGrid month={month} today={today} dayOf={dayOf} shows={shows} onDay={(d) => go({ v: 'day', d })} />}

          {view === 'list' &&
            plans.map((d) => {
              const rows = dayRows(d, true)
              return (
                <section key={d.date} className="sched-list-day" aria-label={dayLabel(d.date, today)}>
                  <h2>
                    <button type="button" onClick={() => go({ v: 'day', d: d.date })}>
                      {dayLabel(d.date, today)}
                    </button>
                  </h2>
                  {d.daysOff ? <p className="lesson-hint">أجازة</p> : rows.length ? <ul className="card sched-list">{rows}</ul> : <p className="lesson-hint">مفيش حاجة.</p>}
                </section>
              )
            })}
        </>
      )}

      {sheet !== 'none' && (
        <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setSheet('none')}>
          <div className="sheet-body lesson-sheet" role="dialog" aria-label={SHEET_TITLES[sheet]}>
            {sheet === 'menu' && (
              <>
                <h2 className="lesson-sub">الجدول</h2>
                <div className="lesson-menu">
                  <button type="button" onClick={() => setSheet('free')}>
                    ابعت مواعيدك الفاضية
                  </button>
                  <button type="button" onClick={() => setSheet('hours')}>
                    ساعات الشغل والأجازات الثابتة
                  </button>
                  <button type="button" onClick={() => setSheet('groups')}>
                    كل الحلقات
                  </button>
                  <Link to="/commitments">التزاماتي (تسميع على الشيخ، شغل، دراسة…)</Link>
                </div>
              </>
            )}
            {sheet === 'add' && (
              <>
                <h2 className="lesson-sub">إضافة</h2>
                <div className="lesson-menu">
                  <Link to="/groups/new">حلقة جديدة (طالب أو أكتر بمواعيد ثابتة)</Link>
                  <Link to="/commitments/new">التزام (تسميع على الشيخ، شغل…)</Link>
                  <Link to="/reschedule?mode=move">نقل حصة لموعد تاني</Link>
                  <Link to="/reschedule?mode=change">تغيير موعد طالب الثابت</Link>
                  <button type="button" onClick={() => setSheet('off')}>
                    أجازة (يوم أو أكتر)
                  </button>
                </div>
              </>
            )}
            {sheet === 'free' && <FreeMessage plan={weekSchedule({ groups, commitments: withJobDaysOff(commitments, profile.jobDaysOff ?? []), today, work, workDays: profile.workDays ?? {}, minGap: settings.minGap })} />}
            {sheet === 'hours' && (
              <>
                <WorkSettings />
                <DaysOffList list={daysOff} groups={groups} sessions={sessions} />
              </>
            )}
            {sheet === 'groups' && <GroupsList groups={groups} students={students} today={today} />}
            {sheet === 'off' && <DaysOffForm groups={groups} students={students} sessions={sessions} today={today} list={daysOff} />}
            <button type="button" className="btn btn-quiet btn-block" onClick={() => setSheet('none')}>
              قفل
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const SHEET_TITLES: Record<Sheet, string> = {
  none: '',
  menu: 'خيارات الجدول',
  add: 'إضافة',
  free: 'ابعت مواعيدك الفاضية',
  hours: 'ساعات الشغل والأجازات الثابتة',
  groups: 'كل الحلقات',
  off: 'أجازة',
}

const shortDate = (d: string) => longDate(d).replace(/^[^،]*،\s*/, '')

const OWED_TAG: Record<OwedLesson['why'], string> = { teacher: 'عليك تعويض', student: 'الطالب لغاها', excused: 'اعتذر' }

function OwedRow({ x, title, near }: { x: OwedLesson; title: string; near?: string }) {
  const why = x.why === 'teacher' ? 'انت لغيتها' : x.why === 'student' ? 'الطالب لغاها' : 'اعتذر'
  return (
    <li className="sched-row sched-owed">
      <div>
        <b>{title}</b>
        <span className={x.noMakeup ? 'log-tag' : 'log-tag is-warm'}>{x.noMakeup ? 'من غير تعويض' : OWED_TAG[x.why]}</span>
        <small>
          {why}، {longDate(x.date)}
        </small>
        {near && <small>أقرب وقت فاضي: {near}</small>}
      </div>
      <Link className="btn btn-quiet" to={`/reschedule?mode=move&group=${x.groupId}&date=${x.date}`} aria-label={`حدد موعد تعويض ${title}`}>
        حدد موعد
      </Link>
    </li>
  )
}

/** The week as columns of days over the hours: a tap on a day opens it, on a lesson opens the lesson. */
function WeekGrid({
  plans,
  today,
  nowTime,
  shows,
  showFree,
  titleOf,
  onDay,
}: {
  plans: DatedDay[]
  today: string
  nowTime: string
  shows: (x: DayItem) => boolean
  showFree: boolean
  titleOf: (g: string, date?: string) => string
  onDay: (d: string) => void
}) {
  const all = plans.flatMap((d) => d.items.filter(shows))
  const starts = [...all.map((x) => x.from), ...plans.flatMap((d) => (d.work ? [d.work.from] : []))]
  const ends = [...all.map((x) => x.to), ...plans.flatMap((d) => (d.work ? [d.work.to] : []))]
  const from = starts.length ? Math.floor(Math.min(...starts) / 60) * 60 : 14 * 60
  const to = Math.max(from + 60, ends.length ? Math.ceil(Math.max(...ends) / 60) * 60 : 22 * 60)
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60)
  const pct = (m: number) => `${((m - from) / (to - from)) * 100}%`
  const pos = (a: number, b: number): CSSProperties => ({ top: pct(a), height: `${((b - a) / (to - from)) * 100}%` })
  const now = mins(nowTime)
  const clock = (m: number) => time12(`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return (
    <div className="week-grid" style={{ '--hours': hours.length } as CSSProperties}>
      <div className="wg-head">
        <span />
        {plans.map((d) => {
          const n = d.items.filter((x) => x.type === 'lesson' && !x.cancelled && shows(x)).length
          return (
            <button key={d.date} type="button" className={d.date === today ? 'is-today' : ''} onClick={() => onDay(d.date)} aria-label={`${longDate(d.date)}: ${d.daysOff ? 'أجازة' : lessonsWord(n)}`}>
              {WEEKDAY_NAMES[weekdayOf(d.date)].replace(/^ال/, '').slice(0, 4)}
              <b>{dayNum(d.date)}</b>
              <small aria-hidden="true">{d.daysOff ? 'أجازة' : n ? toArabicDigits(n) : '–'}</small>
            </button>
          )
        })}
      </div>
      <div className="wg-body">
        <div className="wg-hours" aria-hidden="true">
          {hours.map((h) => (
            <span key={h}>{clock(h).replace(':٠٠', '')}</span>
          ))}
        </div>
        {plans.map((d) => (
          <div key={d.date} className={['wg-day', d.daysOff ? 'is-off' : '', d.date === today ? 'is-today' : '', d.date < today ? 'is-past' : ''].filter(Boolean).join(' ')}>
            {d.daysOff && <span className="wg-off">أجازة</span>}
            {showFree &&
              d.free
                .filter((f) => f.to > from && f.from < to && (d.date > today || (d.date === today && f.to > now)))
                .map((f) => <span key={`f-${f.from}`} className="wg-free" style={pos(Math.max(f.from, from), Math.min(f.to, to))} title={`فاضي ${clock(f.from)} لـ ${clock(f.to)}`} aria-hidden="true" />)}
            {d.items.filter(shows).map((x) =>
              x.type === 'lesson' ? (
                <Link
                  key={`${x.occ.groupId}-${x.from}`}
                  to={`/lessons/${x.occ.groupId}/${d.date}`}
                  className={`wg-item sk-lesson${x.cancelled ? ' is-cancelled' : ''}${x.clash ? ' is-clash' : ''}${x.occ.kind !== 'regular' ? ' is-extra' : ''}`}
                  style={pos(x.from, x.to)}
                  aria-label={`${titleOf(x.occ.groupId, x.occ.date)} ${time12(x.occ.time)}${x.cancelled ? '، اتلغت' : ''}`}
                >
                  <b>{titleOf(x.occ.groupId, x.occ.date).split(' ')[0]}</b>
                  {x.to - x.from >= 45 && <small>{clock(x.from).replace(/ [صم]$/, '')}</small>}
                </Link>
              ) : (
                <span key={`c-${x.c.id}-${x.from}`} className={`wg-item wg-commit sk-${x.kind}${x.clash ? ' is-clash' : ''}`} style={pos(x.from, x.to)} title={`${x.c.name} ${clock(x.from)}`}>
                  <b>{x.c.name.split(' ').slice(-1)[0]}</b>
                </span>
              ),
            )}
            {d.date === today && now >= from && now <= to && <span className="wg-now" style={{ top: pct(now) }} aria-label={`دلوقتي ${clock(now)}`} />}
          </div>
        ))}
      </div>
      <ul className="wg-legend" aria-label="الألوان">
        <li className="sk-lesson">حصة</li>
        <li className="sk-sheikh">التزام</li>
        {showFree && <li className="sk-free">فاضي</li>}
        <li className="is-cancelled">اتلغت</li>
      </ul>
      <p className="lesson-hint">دوس على اليوم فوق يفتحه بالتفصيل، أو على حصة تفتحها.</p>
    </div>
  )
}

/** The month: each day with its number of lessons; a tap opens the day. */
function MonthGrid({ month, today, dayOf, shows, onDay }: { month: string; today: string; dayOf: (d: string) => DatedDay; shows: (x: DayItem) => boolean; onDay: (d: string) => void }) {
  const grid = monthGrid(month)
  return (
    <div className="month-grid" role="group" aria-label={monthLabel(month)}>
      {['سبت', 'أحد', 'اثنين', 'ثلاث', 'أربع', 'خميس', 'جمعة'].map((n) => (
        <span key={n} className="mg-name" aria-hidden="true">
          {n}
        </span>
      ))}
      {grid.map((date) => {
        if (!date.startsWith(month)) return <span key={date} className="mg-pad" />
        const d = dayOf(date)
        const lessons = d.items.filter((x) => x.type === 'lesson' && !x.cancelled && shows(x)).length
        const others = d.items.filter((x) => x.type === 'commitment' && shows(x)).length
        return (
          <button
            key={date}
            type="button"
            className={['mg-day', date === today ? 'is-today' : '', d.daysOff ? 'is-off' : '', d.items.some((x) => x.clash) ? 'is-clash' : ''].join(' ')}
            onClick={() => onDay(date)}
            aria-label={`${longDate(date)}: ${d.daysOff ? 'أجازة' : lessonsWord(lessons)}`}
          >
            <b>{dayNum(date)}</b>
            {d.daysOff ? <small>أجازة</small> : lessons > 0 && <small>{toArabicDigits(lessons)}</small>}
            {others > 0 && !d.daysOff && <i aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

/** A new أجازة: the lessons in it are cancelled by the teacher (so each stays owed a makeup), with a message per family. */
function DaysOffForm({ groups, students, sessions, today, list }: { groups: Group[]; students: Student[]; sessions: Session[]; today: string; list: DaysOff[] }) {
  const { repos, notify } = useData()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [note, setNote] = useState('')
  const [done, setDone] = useState<{ from: string; to: string; ids: string[] }>()
  const ok = !!from && !!to && from <= to
  // At most two months at a time.
  const last = ok && to > addDays(from, 61) ? addDays(from, 61) : to
  const plan = useMemo(() => (ok ? planDaysOff(groups, sessions, from, last) : { hit: [], changes: [], undo: {} }), [ok, groups, sessions, from, last])
  const hit = plan.hit

  function save() {
    for (const { group, exceptions } of plan.changes) repos.groups.update(group.id, groupInputOf(group, exceptions))
    repos.profile.patch({ daysOff: [...list, { from, to: last, ...(note.trim() ? { note: note.trim() } : {}), ...(Object.keys(plan.undo).length ? { undo: plan.undo } : {}) }] })
    const ids = [...new Set(hit.flatMap((o) => { const g = groups.find((x) => x.id === o.groupId); return g ? membersOn(g, o.date) : [] }))]
    setDone({ from, to: last, ids })
    notify(hit.length ? `اتسجلت الأجازة، واتلغى ${lessonsWord(hit.length)} مستنيين تعويض` : 'اتسجلت الأجازة')
  }

  if (done) {
    const when = done.from === done.to ? `يوم ${longDate(done.from)}` : `من ${longDate(done.from)} لـ ${longDate(done.to)}`
    return (
      <section aria-label="رسايل الأجازة">
        <h2 className="lesson-sub">ابعت لأولياء الأمور</h2>
        {!done.ids.length && <p className="lesson-hint">مفيش حصص في الأيام دي، فمفيش حد تبعتله.</p>}
        <ul className="sched-list card">
          {done.ids.map((id) => {
            const s = students.find((x) => x.id === id)
            if (!s) return null
            const text = `السلام عليكم ورحمة الله، حبيت أبلغ حضرتك إن حصص ${s.name.split(' ')[0]} ${when} مش هتكون عشان عندي أجازة، وهنتفق على مواعيد التعويض إن شاء الله.`
            const phone = s.guardianPhone ? whatsappNumber(s.guardianPhone, s.timeZone, DEFAULT_TIME_ZONE) : null
            return (
              <li key={id} className="sched-row">
                <span>
                  <b>{s.name}</b>
                </span>
                <a className="btn btn-quiet" href={`https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
                  ابعت على واتساب
                </a>
              </li>
            )
          })}
        </ul>
        <p className="lesson-hint">الحصص دي في «حصص ماتعوضتش»، وتقدر تحدد مواعيد تعويضها من هناك.</p>
      </section>
    )
  }

  return (
    <section aria-label="أجازة جديدة">
      <h2 className="lesson-sub">أجازة</h2>
      <div className="log-range">
        <label>
          <span>من يوم</span>
          <input type="date" aria-label="أول يوم في الأجازة" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>ليوم</span>
          <input type="date" aria-label="آخر يوم في الأجازة" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>السبب (اختياري، ليك انت بس)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="سفر، امتحانات…" />
      </label>
      {!ok ? (
        <p className="field-error">اختار يومين، والأول قبل التاني.</p>
      ) : (
        <p className="lesson-hint">
          {hit.length ? `هيتلغى ${lessonsWord(hit.length)}، وكلها هتفضل مستنية تعويض: ${[...new Set(hit.map((o) => groupTitle(groups.find((g) => g.id === o.groupId)!, students)))].join('، ')}.` : 'مفيش حصص في الأيام دي.'}
        </p>
      )}
      <button type="button" className="btn btn-primary btn-block" disabled={!ok} onClick={save}>
        احفظ الأجازة
      </button>
    </section>
  )
}

/** A group with new exceptions, ready to save. */
function groupInputOf(g: Group, exceptions: Group['exceptions']) {
  const { id: _id, ...rest } = g
  return { ...rest, exceptions }
}

/** The أجازات saved: taking one off brings back only what it changed. */
function DaysOffList({ list, groups, sessions }: { list: DaysOff[]; groups: Group[]; sessions: Session[] }) {
  const { repos, notify } = useData()
  if (!list.length) return null
  function remove(x: DaysOff) {
    for (const { group, exceptions } of undoDaysOff(groups, sessions, x)) repos.groups.update(group.id, groupInputOf(group, exceptions))
    repos.profile.patch({ daysOff: list.filter((y) => y !== x) })
    notify('اتشالت الأجازة ورجعت حصصها')
  }
  return (
    <section aria-label="الأجازات">
      <h2 className="lesson-sub">الأجازات</h2>
      <ul className="sched-list card">
        {list.map((x) => (
          <li key={`${x.from}-${x.to}`} className="sched-row">
            <span>
              <b>{x.from === x.to ? longDate(x.from) : `${shortDate(x.from)} لـ ${shortDate(x.to)}`}</b>
              {x.note && <small>{x.note}</small>}
            </span>
            <button type="button" className="btn btn-quiet" onClick={() => remove(x)}>
              شيلها
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
