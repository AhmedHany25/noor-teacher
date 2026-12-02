import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { ViewSwitch } from '../../components/ViewSwitch'
import { useCommitments, useData, useAllStudents, useGroups, useProfile, useSessions } from '../../data/data'
import { COMMITMENT_KINDS, withJobDaysOff, type Commitment } from '../../domain/commitment'
import { freeTimeFriendlyText, freeTimeText, hhmm, intervalText, weekSchedule, type DayPlan, type Interval, type WeekItem, type WorkDays } from '../../domain/freeTime'
import { WEEKDAY_NAMES, WEEK_ORDER, groupTitle, time12, type Weekday } from '../../domain/schedule'
import { useReleaseTimes } from '../../data/useReleaseTimes'
import { releaseTimes, stoppedHolders } from '../../domain/studentExit'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { useSavedView } from '../../lib/savedView'
import { DEFAULT_WORK, SCHEDULE_VIEWS, dayNote } from './scheduleSettings'
import { DayView, GridView, ListView } from './ScheduleViews'

const GAPS = [30, 45, 60]

const MESSAGE_STYLES: { id: 'academy' | 'teacher'; label: string }[] = [
  { id: 'academy', label: 'للأكاديمية' },
  { id: 'teacher', label: 'لمعلمي' },
]

function hoursText(min: number): string {
  const h = Math.round((min / 60) * 10) / 10
  return h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${toArabicDigits(h)} ساعة`
}

/** «الاثنين ٥:٠٠–٦:٠٠ م، الأربعاء …» or the date of a one-off commitment. */
function whenText(c: Commitment): string {
  if (c.once) return `${longDate(c.once.date)}، ${time12(c.once.from)} – ${time12(c.once.to)}`
  return [...c.slots]
    .sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday))
    .map((s) => `${WEEKDAY_NAMES[s.weekday]} ${time12(s.from)} – ${time12(s.to)}`)
    .join('، ')
}

/** Route: /schedule — «جدولي»: lessons, commitments and free time for the week, and the commitments list. */
export function ScheduleScreen() {
  const { repos, notify } = useData()
  const { today } = useClock()
  const { items: groups, loading } = useGroups()
  const { items: students, loading: l2 } = useAllStudents()
  const release = useReleaseTimes()
  const { items: sessions, loading: l3 } = useSessions()
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()
  const work = profile.workHours ?? DEFAULT_WORK
  const workDays = profile.workDays ?? {}
  const minGap = profile.minFreeGap ?? 30
  const jobDaysOff = profile.jobDaysOff ?? []
  const plan = weekSchedule({ groups, commitments: withJobDaysOff(commitments, jobDaysOff), today, work, workDays, minGap })
  const [audience, setAudience] = useSavedView('noor-free-message', MESSAGE_STYLES)
  const text = audience === 'teacher' ? freeTimeFriendlyText(plan) : freeTimeText(plan)
  const [openFree, setOpenFree] = useState<string>()
  const [view, setView] = useSavedView('noor-schedule-view', SCHEDULE_VIEWS)

  const lessonMinutes = plan.reduce((n, d) => n + d.minutes, 0)
  const commitMinutes = plan.reduce((n, d) => n + d.items.filter((x) => x.type === 'commitment').reduce((m, x) => m + (x.to - x.from), 0), 0)
  const freeMinutes = plan.reduce((n, d) => n + d.free.reduce((m, f) => m + (f.to - f.from), 0), 0)
  const clashes = plan.reduce((n, d) => n + d.items.filter((x) => x.clash).length, 0)

  const stopped = loading || l2 || l3 ? [] : stoppedHolders(groups, students, today)
  const held = loading || l2 || l3 ? 0 : releaseTimes(groups, sessions, stopped, today, true).length
  const titleOf = (x: WeekItem) => (x.type === 'lesson' ? groupTitle(groups.find((g) => g.id === x.groupId)!, students) : x.name)
  const setWorkDay = (d: Weekday, v: WorkDays[Weekday] | 'same') => {
    const next: WorkDays = { ...workDays }
    if (v === 'same') delete next[d]
    else next[d] = v
    repos.profile.patch({ workDays: next })
  }

  type DayOff = 'none' | 'job' | 'lessons' | 'both'
  function setDayOff(d: Weekday, v: DayOff) {
    const next: WorkDays = { ...workDays }
    if (v === 'lessons' || v === 'both') next[d] = null
    else if (next[d] === null) delete next[d]
    const job = jobDaysOff.filter((x) => x !== d)
    if (v === 'job' || v === 'both') job.push(d)
    repos.profile.patch({ workDays: next, jobDaysOff: job })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      notify('اتنسخت مواعيدك الفاضية')
    } catch {
      notify('مقدرتش أنسخ. ابعتها بواتساب من الزرار التاني.')
    }
  }

  const active = commitments.filter((c) => !c.archived && (!c.once || c.once.date >= today) && (!c.endDate || c.endDate >= today))
  const past = commitments.length - active.length

  return (
    <>
      <PageHeader
        title="جدولي"
        subtitle="الحلقات والتزاماتك والوقت الفاضي"
        action={
          <Link to="/commitments/new" className="btn btn-ghost-light">
            + التزام
          </Link>
        }
      />

      <section className="stats stats-4" aria-label="الأسبوع بالأرقام">
        <div className="stat stat-good">
          <b>{toArabicDigits(plan.reduce((n, d) => n + d.lessons, 0))}</b>
          <span>حصة · {hoursText(lessonMinutes)}</span>
        </div>
        <div className="stat">
          <b>{hoursText(commitMinutes)}</b>
          <span>التزامات</span>
        </div>
        <div className="stat">
          <b>{hoursText(freeMinutes)}</b>
          <span>وقت فاضي</span>
        </div>
        <div className={clashes ? 'stat stat-warn' : 'stat'}>
          <b>{toArabicDigits(clashes ? Math.ceil(clashes / 2) : 0)}</b>
          <span>تعارض</span>
        </div>
      </section>

      {held > 0 && (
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

      <ViewSwitch label="شكل الجدول" views={SCHEDULE_VIEWS} value={view} onChange={setView} />

      {view === 'day' && <DayView plan={plan} jobDaysOff={jobDaysOff} titleOf={titleOf} />}
      {view === 'grid' && <GridView plan={plan} jobDaysOff={jobDaysOff} titleOf={titleOf} />}
      {view === 'list' && <ListView plan={plan} jobDaysOff={jobDaysOff} titleOf={titleOf} />}
      {view === 'cards' && (
        <ul className="sched-days" aria-label="أيام الأسبوع">
          {plan.map((d) => (
            <DayCard
              key={d.weekday}
              d={d}
              jobOff={jobDaysOff.includes(d.weekday)}
              titleOf={titleOf}
              openFree={openFree}
              onFree={(k) => setOpenFree(openFree === k ? undefined : k)}
            />
          ))}
        </ul>
      )}

      <section className="lesson-section card free-message" aria-label="رسالة مواعيدي الفاضية">
        <div className="message-head">
          <h2 className="lesson-section-title">ابعت مواعيدك الفاضية</h2>
        </div>
        <div className="segmented" role="group" aria-label="الرسالة لمين">
          {MESSAGE_STYLES.map((m) => (
            <button key={m.id} type="button" className={audience === m.id ? 'segment-btn is-on' : 'segment-btn'} aria-pressed={audience === m.id} onClick={() => setAudience(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <details className="more">
          <summary>شكل الرسالة</summary>
          <p className="reminder-preview free-preview">{text.replace(/\*/g, '').replace(/(^|\n)_(.*)_(?=\n|$)/g, '$1$2')}</p>
        </details>
      <div className="form-actions week-actions">
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          نسخ الرسالة
        </button>
        <a className="btn btn-quiet btn-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          إرسال بواتساب
        </a>
      </div>
      <p className="field-hint">
        {audience === 'teacher' ? 'رسالة بسيطة بالأيام اللي فيها وقت فاضي بس، بالكلام العادي.' : 'كل أيام الأسبوع بالساعة، ومجموع الساعات.'} مفيش فيها تفاصيل التزاماتك.
      </p>
      </section>

      <section className="lesson-section card" aria-label="التزاماتي">
        <div className="message-head">
          <h2 className="lesson-section-title">التزاماتي</h2>
          <Link to="/commitments/new" className="btn btn-quiet">
            + إضافة
          </Link>
        </div>
        {active.length === 0 ? (
          <p className="field-hint">ضيف التزاماتك (تسميع على شيخ، شغل، دراسة…) عشان الجدول والوقت الفاضي يبقوا مظبوطين، ويوصلك تذكير بيها.</p>
        ) : (
          <ul className="commit-list">
            {active.map((c) => (
              <li key={c.id}>
                <Link to={`/commitments/${c.id}`} className={`commit-row ck-${c.kind}`}>
                  <span className="commit-icon" aria-hidden="true">
                    {COMMITMENT_KINDS[c.kind].icon}
                  </span>
                  <span className="commit-main">
                    <b>{c.name}</b>
                    <span>{whenText(c)}</span>
                    <small>
                      {COMMITMENT_KINDS[c.kind].label}
                      {c.remindMinutes ? ` · تذكير قبلها بـ ${toArabicDigits(c.remindMinutes)} دقيقة` : ''}
                      {c.place ? ` · ${c.place}` : ''}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {past > 0 && <p className="field-hint">{toArabicDigits(past)} التزام خلص أو اتأرشف.</p>}
      </section>

      <details className="more card sched-settings">
        <summary>ساعات الحصص والإجازات</summary>
        <div className="more-body">
          <div className="form-row">
            <label className="field">
              <span>بداية الحصص</span>
              <input type="time" value={work.from} onChange={(e) => e.target.value && repos.profile.patch({ workHours: { ...work, from: e.target.value } })} />
            </label>
            <label className="field">
              <span>نهاية الحصص</span>
              <input type="time" value={work.to} onChange={(e) => e.target.value && repos.profile.patch({ workHours: { ...work, to: e.target.value } })} />
            </label>
            <label className="field">
              <span>أقل وقت يتحسب فاضي</span>
              <select value={minGap} onChange={(e) => repos.profile.patch({ minFreeGap: Number(e.target.value) })}>
                {GAPS.map((g) => (
                  <option key={g} value={g}>
                    {g === 60 ? 'ساعة' : `${toArabicDigits(g)} دقيقة`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="field-hint">
            <li>إجازة من الشغل: التزامات «شغل» الأسبوعية مابتتحسبش اليوم ده ومابيجيش تذكيرها، ومعادها يبقى فاضي للحصص.</li>
            <li>إجازة من الحصص: مابيتعرضش وقت فاضي اليوم ده. الحصص اللي عليه بتفضل زي ما هي، انقلها أو الغيها بنفسك.</li>
          </ul>
          <ul className="workday-list">
            {WEEK_ORDER.map((d) => {
              const v = workDays[d]
              const lessonsOff = v === null
              const jobOff = jobDaysOff.includes(d)
              const dayOff: DayOff = lessonsOff ? (jobOff ? 'both' : 'lessons') : jobOff ? 'job' : 'none'
              const state = v ? 'custom' : 'same'
              return (
                <li key={d}>
                  <b>{WEEKDAY_NAMES[d]}</b>
                  <select aria-label={`إجازة ${WEEKDAY_NAMES[d]}`} value={dayOff} onChange={(e) => setDayOff(d, e.target.value as DayOff)}>
                    <option value="none">مش إجازة</option>
                    <option value="job">إجازة من الشغل بس</option>
                    <option value="lessons">إجازة من الحصص بس</option>
                    <option value="both">إجازة من الشغل والحصص</option>
                  </select>
                  {!lessonsOff && (
                    <select aria-label={`ساعات ${WEEKDAY_NAMES[d]}`} value={state} onChange={(e) => setWorkDay(d, e.target.value === 'same' ? 'same' : { ...work })}>
                      <option value="same">ساعات الحصص: مثل باقي الأيام</option>
                      <option value="custom">ساعات الحصص: خاصة</option>
                    </select>
                  )}
                  {state === 'custom' && v && (
                    <span className="day-span">
                      <input type="time" aria-label={`من ${WEEKDAY_NAMES[d]}`} value={v.from} onChange={(e) => e.target.value && setWorkDay(d, { ...v, from: e.target.value })} />
                      <span aria-hidden="true">–</span>
                      <input type="time" aria-label={`إلى ${WEEKDAY_NAMES[d]}`} value={v.to} onChange={(e) => e.target.value && setWorkDay(d, { ...v, to: e.target.value })} />
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </details>
    </>
  )
}

function DayCard({ d, jobOff, titleOf, openFree, onFree }: { d: DayPlan; jobOff: boolean; titleOf: (x: WeekItem) => string; openFree?: string; onFree: (k: string) => void }) {
  // The visible window: working hours, stretched to include anything outside them.
  const starts = [d.work?.from ?? 24 * 60, ...d.items.map((x) => x.from)]
  const ends = [d.work?.to ?? 0, ...d.items.map((x) => x.to)]
  const from = Math.floor(Math.min(...starts) / 60) * 60
  const to = Math.max(from + 60, Math.ceil(Math.max(...ends) / 60) * 60)
  const span = Math.max(60, to - from)
  const pos = (i: Interval) => ({ insetInlineStart: `${((i.from - from) / span) * 100}%`, width: `${((i.to - i.from) / span) * 100}%` })
  const vpos = (i: Interval) => ({ top: `${((i.from - from) / span) * 100}%`, height: `${((i.to - i.from) / span) * 100}%` })
  const rows: ({ kind: 'item'; x: WeekItem } | { kind: 'free'; f: Interval })[] = [
    ...d.items.map((x) => ({ kind: 'item' as const, x })),
    ...d.free.map((f) => ({ kind: 'free' as const, f })),
  ].sort((a, b) => (a.kind === 'item' ? a.x.from : a.f.from) - (b.kind === 'item' ? b.x.from : b.f.from))
  const empty = !d.items.length && !d.free.length

  return (
    <li className={d.off ? 'sched-day is-off' : 'sched-day'} aria-label={WEEKDAY_NAMES[d.weekday]}>
      <div className="sched-head">
        <b>{WEEKDAY_NAMES[d.weekday]}</b>
        <span className="field-hint">
          {dayNote(d, jobOff)}
          {d.items.some((x) => x.clash) && <span className="tag tag-warn">تعارض</span>}
        </span>
      </div>

      {!empty && (
        <>
          <div className="sched-bar" aria-hidden="true">
            {d.free.map((f) => (
              <span key={`f${f.from}`} className="seg seg-free" style={pos(f)} />
            ))}
            {d.items.map((x, i) => (
              <span key={i} className={`seg ${x.type === 'lesson' ? 'seg-busy' : `seg-ck ck-${x.kind}`}${x.clash ? ' is-clash' : ''}`} style={pos(x)} />
            ))}
          </div>
          <div className="sched-col" aria-hidden="true">
            {d.free.map((f) => (
              <span key={`f${f.from}`} className="vseg seg-free" style={vpos(f)} />
            ))}
            {d.items.map((x, i) => (
              <span key={i} className={`vseg ${x.type === 'lesson' ? 'seg-busy' : `seg-ck ck-${x.kind}`}${x.clash ? ' is-clash' : ''}`} style={vpos(x)}>
                <small>{x.type === 'lesson' ? titleOf(x) : `${COMMITMENT_KINDS[x.kind].icon} ${x.name}`}</small>
              </span>
            ))}
            <span className="vscale vscale-top">{time12(hhmm(from))}</span>
            <span className="vscale vscale-bottom">{time12(hhmm(to % 1440))}</span>
          </div>
        </>
      )}

      <ul className="sched-items">
        {rows.map((r, i) =>
          r.kind === 'item' ? (
            <li key={i} className={`sched-item ${r.x.type === 'lesson' ? 'si-lesson' : `si-ck ck-${r.x.kind}`}${r.x.clash ? ' is-clash' : ''}`}>
              <span className="si-time">{intervalText(r.x)}</span>
              <span className="si-name">
                {r.x.type === 'lesson' ? '🕌 ' : `${COMMITMENT_KINDS[r.x.kind].icon} `}
                {titleOf(r.x)}
              </span>
              {r.x.type === 'commitment' ? (
                <Link to={`/commitments/${r.x.id}`} className="link-btn" aria-label={`تعديل ${r.x.name}`}>
                  تعديل
                </Link>
              ) : (
                <Link to={`/groups/${r.x.groupId}`} className="link-btn" aria-label={`تعديل حلقة ${titleOf(r.x)}`}>
                  تعديل
                </Link>
              )}
            </li>
          ) : (
            <li key={i} className="sched-item si-free">
              <button type="button" className="si-free-btn" aria-label={`فاضي ${intervalText(r.f)}`} aria-expanded={openFree === `${d.weekday}-${r.f.from}`} onClick={() => onFree(`${d.weekday}-${r.f.from}`)}>
                <span className="si-time">{intervalText(r.f)}</span>
                <span className="si-name">فاضي</span>
              </button>
              {openFree === `${d.weekday}-${r.f.from}` && (
                <span className="si-actions">
                  <Link to={`/groups/new?day=${d.weekday}&time=${hhmm(r.f.from)}`} className="btn btn-quiet">
                    اعمل حلقة هنا
                  </Link>
                  <Link to={`/commitments/new?day=${d.weekday}&from=${hhmm(r.f.from)}`} className="btn btn-quiet">
                    التزام هنا
                  </Link>
                </span>
              )}
            </li>
          ),
        )}
        {empty && <li className="field-hint">{d.off ? 'يوم إجازة.' : 'مفيش حاجة.'}</li>}
      </ul>
    </li>
  )
}
