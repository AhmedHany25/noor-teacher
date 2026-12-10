import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { COMMITMENT_KINDS } from '../../domain/commitment'
import { hhmm, intervalText, minutesOfTime, type DayPlan, type Interval, type WeekItem } from '../../domain/freeTime'
import { layoutLanes } from '../../domain/lanes'
import { WEEKDAY_NAMES, time12, type Weekday } from '../../domain/schedule'
import { dateOf, useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'
import { dayNote } from './scheduleSettings'

type Props = { plan: DayPlan[]; jobDaysOff: Weekday[]; titleOf: (x: WeekItem) => string }
type Selected = { d: DayPlan; x?: WeekItem; f?: Interval }

const HOUR = 4.5 // rem
/** The shortest block that still shows a line of text. */
const MIN_MINUTES = 20

const useTodayWeekday = () => dateOf(useClock().today).getDay() as Weekday
const iconOf = (x: WeekItem) => (x.type === 'lesson' ? '🕌' : COMMITMENT_KINDS[x.kind].icon)
const editPath = (x: WeekItem) => (x.type === 'lesson' ? `/groups/${x.groupId}` : `/commitments/${x.id}`)
const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to

/** The hours shown: the working hours, stretched to hold everything outside them. */
function windowOf(days: DayPlan[]): Interval {
  const all = days.flatMap((d) => [...d.items, ...(d.work ? [d.work] : [])])
  if (!all.length) return { from: 14 * 60, to: 23 * 60 }
  const from = Math.floor(Math.min(...all.map((x) => x.from)) / 60) * 60
  return { from, to: Math.max(from + 60, Math.ceil(Math.max(...all.map((x) => x.to)) / 60) * 60) }
}

const rem = (minutes: number) => `${(minutes / 60) * HOUR}rem`
const hoursOf = (w: Interval) => Array.from({ length: (w.to - w.from) / 60 }, (_, i) => w.from + i * 60)
const lanesOf = (d: DayPlan) => Math.max(1, ...layoutLanes(d.items, MIN_MINUTES).map((p) => p.lanes))

function Hours({ w }: { w: Interval }) {
  return (
    <div className="sv-hours" aria-hidden="true">
      {hoursOf(w).map((m) => (
        <span key={m} style={{ height: rem(60) }}>
          {time12(hhmm(m))}
        </span>
      ))}
    </div>
  )
}

/** One day drawn on the hours, with clashing items side by side. */
function DayTrack({ d, w, titleOf, selected, onSelect }: { d: DayPlan; w: Interval; titleOf: Props['titleOf']; selected?: Selected; onSelect: (s: Selected) => void }) {
  const { nowTime } = useClock()
  const now = minutesOfTime(nowTime)
  const isToday = useTodayWeekday() === d.weekday
  const box = (i: Interval): CSSProperties => ({ top: rem(i.from - w.from), height: rem(Math.max(MIN_MINUTES, i.to - i.from)) })
  return (
    <div className="sv-track" style={{ height: rem(w.to - w.from), '--hour': rem(60) } as CSSProperties}>
      {d.free.map((f) => (
        <button
          key={`f${f.from}`}
          type="button"
          className="sv-free"
          style={box(f)}
          aria-label={`فاضي ${intervalText(f)}`}
          aria-pressed={selected?.d.weekday === d.weekday && selected.f?.from === f.from}
          onClick={() => onSelect({ d, f })}
        >
          فاضي
        </button>
      ))}
      {layoutLanes(d.items, MIN_MINUTES).map(({ item: x, lane, lanes, span }) => {
        const minutes = x.to - x.from
        const size = minutes < 30 ? 'is-tiny' : minutes < 45 ? 'is-short' : ''
        return (
          <button
            key={`${editPath(x)}-${x.from}`}
            type="button"
            className={`sv-item ${x.type === 'lesson' ? 'sv-lesson' : `ck-${x.kind}`} ${size}${x.clash ? ' is-clash' : ''}`}
            style={{ ...box(x), insetInlineStart: `${(lane / lanes) * 100}%`, width: `${(span / lanes) * 100}%` }}
            aria-label={`${titleOf(x)} ${intervalText(x)}${x.clash ? '، تعارض' : ''}`}
            aria-pressed={selected?.d.weekday === d.weekday && selected.x === x}
            onClick={() => onSelect({ d, x })}
          >
            <b>{x.type === 'lesson' ? titleOf(x) : `${iconOf(x)} ${titleOf(x)}`}</b>
            {minutes >= 30 && <small>{minutes < 45 ? time12(hhmm(x.from)) : intervalText(x)}</small>}
          </button>
        )
      })}
      {isToday && now >= w.from && now < w.to && <span className="sv-now" style={{ top: rem(now - w.from) }} aria-hidden="true" />}
    </div>
  )
}

function FreeActions({ d, f }: { d: DayPlan; f: Interval }) {
  return (
    <>
      <Link to={`/groups/new?day=${d.weekday}&time=${hhmm(f.from)}`} className="btn btn-quiet">
        اعمل حلقة هنا
      </Link>
      <Link to={`/commitments/new?day=${d.weekday}&from=${hhmm(f.from)}`} className="btn btn-quiet">
        التزام هنا
      </Link>
    </>
  )
}

/** What was tapped: the full details and what can be done with it. */
function Details({ s, titleOf, onClose }: { s: Selected; titleOf: Props['titleOf']; onClose: () => void }) {
  const { d, x, f } = s
  const clashing = x ? d.items.filter((o) => o !== x && overlaps(o, x)) : []
  return (
    <section className="sv-details" aria-label="تفاصيل المعاد">
      <div className="sv-details-text">
        <b>{x ? `${iconOf(x)} ${titleOf(x)}` : 'وقت فاضي'}</b>
        <span>
          {WEEKDAY_NAMES[d.weekday]} · {intervalText(x ?? f!)}
        </span>
        {clashing.length > 0 && <span className="sv-clash-text">تعارض مع {clashing.map((o) => `${titleOf(o)} (${intervalText(o)})`).join('، ')}</span>}
      </div>
      <button type="button" className="sv-close" aria-label="إغلاق التفاصيل" onClick={onClose}>
        ✕
      </button>
      <div className="si-actions">
        {x && (
          <Link to={editPath(x)} className="btn btn-primary">
            {x.type === 'lesson' ? 'افتح الحلقة' : 'تعديل الالتزام'}
          </Link>
        )}
        {f && <FreeActions d={d} f={f} />}
      </div>
    </section>
  )
}

/** The tapped item, kept in step with the data (it closes when the item is gone). */
function useSelected(plan: DayPlan[]) {
  const [key, setKey] = useState<{ weekday: Weekday; path?: string; from: number }>()
  const d = plan.find((p) => p.weekday === key?.weekday)
  const x = key?.path ? d?.items.find((i) => editPath(i) === key.path && i.from === key.from) : undefined
  const f = key && !key.path ? d?.free.find((i) => i.from === key.from) : undefined
  const selected: Selected | undefined = d && (x || f) ? { d, x, f } : undefined
  const same = (s: Selected) => selected?.d === s.d && selected.x === s.x && selected.f === s.f
  return {
    selected,
    select: (s: Selected) => setKey(same(s) ? undefined : { weekday: s.d.weekday, path: s.x && editPath(s.x), from: (s.x ?? s.f!).from }),
    close: () => setKey(undefined),
  }
}

/** One day at a time, on the hours: made for the phone. */
export function DayView({ plan, jobDaysOff, titleOf }: Props) {
  const todayWd = useTodayWeekday()
  const [weekday, setWeekday] = useState<Weekday>(todayWd)
  const { selected, select, close } = useSelected(plan)
  const d = plan.find((p) => p.weekday === weekday)!
  const w = windowOf([d])
  const lanes = lanesOf(d)
  return (
    <>
      <div className="sv-tabs" role="group" aria-label="اختيار اليوم">
        {plan.map((p) => (
          <button
            key={p.weekday}
            type="button"
            aria-pressed={p.weekday === weekday}
            className={`sv-tab${p.weekday === todayWd ? ' is-today' : ''}${p.items.some((x) => x.clash) ? ' has-clash' : ''}`}
            onClick={() => {
              setWeekday(p.weekday)
              close()
            }}
          >
            <span>{WEEKDAY_NAMES[p.weekday].replace(/^ال/, '')}</span>
            <small>{p.off && !p.lessons ? 'إجازة' : toArabicDigits(p.lessons)}</small>
          </button>
        ))}
      </div>
      <section className="sv-day" aria-label={WEEKDAY_NAMES[weekday]}>
        <div className="sched-head">
          <b>{WEEKDAY_NAMES[weekday]}</b>
          <span className="field-hint">
            {dayNote(d, jobDaysOff.includes(weekday))}
            {d.items.some((x) => x.clash) && <span className="tag tag-warn">تعارض</span>}
          </span>
        </div>
        {!d.items.length && !d.free.length ? (
          <p className="field-hint">{d.off ? 'يوم إجازة.' : 'مفيش حاجة.'}</p>
        ) : (
          <div className="sv-scroll">
            <div className="sv-one" style={{ minWidth: lanes > 3 ? `${3.5 + lanes * 5}rem` : undefined }}>
              <Hours w={w} />
              <DayTrack d={d} w={w} titleOf={titleOf} selected={selected} onSelect={select} />
            </div>
          </div>
        )}
      </section>
      {selected && <Details s={selected} titleOf={titleOf} onClose={close} />}
    </>
  )
}

/** The whole week on one set of hours: made for the computer (it scrolls sideways on the phone). */
export function GridView({ plan, jobDaysOff, titleOf }: Props) {
  const todayWd = useTodayWeekday()
  const { selected, select, close } = useSelected(plan)
  const w = windowOf(plan)
  const scroller = useRef<HTMLDivElement>(null)
  // Start at today's column and the current hour when the week does not fit.
  useEffect(() => {
    const box = scroller.current
    const col = box?.querySelector('.sv-col.is-today')
    const hours = box?.querySelector('.sv-hours')
    if (box && col && hours) box.scrollLeft += col.getBoundingClientRect().right - hours.getBoundingClientRect().left
    if (box) box.scrollTop = (box.querySelector<HTMLElement>('.sv-now')?.offsetTop ?? 0) - box.clientHeight / 3
  }, [])
  return (
    <>
      <div className="sv-scroll sv-grid" ref={scroller} tabIndex={0} role="region" aria-label="شبكة الأسبوع">
        <div className="sv-week">
          <div className="sv-axis">
            <div className="sv-col-head" aria-hidden="true" />
            <Hours w={w} />
          </div>
          <ul
            className="sv-cols"
            aria-label="أيام الأسبوع"
            style={{ gridTemplateColumns: plan.map((d) => `minmax(${Math.max(7, lanesOf(d) * 5.5)}rem, ${lanesOf(d)}fr)`).join(' ') }}
          >
            {plan.map((d) => (
              <li key={d.weekday} aria-label={WEEKDAY_NAMES[d.weekday]} className={`sv-col${d.off ? ' is-off' : ''}${d.weekday === todayWd ? ' is-today' : ''}`}>
                <div className="sv-col-head">
                  <b>{WEEKDAY_NAMES[d.weekday]}</b>
                  <small>{dayNote(d, jobDaysOff.includes(d.weekday))}</small>
                </div>
                <DayTrack d={d} w={w} titleOf={titleOf} selected={selected} onSelect={select} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      {selected && <Details s={selected} titleOf={titleOf} onClose={close} />}
    </>
  )
}

/** One line per item, days folding: nothing to squeeze however much there is. */
export function ListView({ plan, jobDaysOff, titleOf }: Props) {
  const todayWd = useTodayWeekday()
  const [openFree, setOpenFree] = useState<string>()
  return (
    <ul className="sv-list" aria-label="أيام الأسبوع">
      {plan.map((d) => {
        const open = d.free.find((f) => openFree === `${d.weekday}-${f.from}`)
        return (
          <li key={d.weekday} aria-label={WEEKDAY_NAMES[d.weekday]}>
            <details open className={d.weekday === todayWd ? 'is-today' : undefined}>
              <summary>
                <b>{WEEKDAY_NAMES[d.weekday]}</b>
                <span className="field-hint">
                  {dayNote(d, jobDaysOff.includes(d.weekday))}
                  {d.items.some((x) => x.clash) && <span className="tag tag-warn">تعارض</span>}
                </span>
              </summary>
              <ul className="sv-lines">
                {d.items.map((x) => (
                  <li key={`${editPath(x)}-${x.from}`}>
                    <Link to={editPath(x)} className={`sv-line ${x.type === 'lesson' ? 'sv-lesson' : `ck-${x.kind}`}`}>
                      <time>{intervalText(x)}</time>
                      <span>{x.type === 'lesson' ? titleOf(x) : `${iconOf(x)} ${titleOf(x)}`}</span>
                      {x.clash && <em>تعارض</em>}
                    </Link>
                  </li>
                ))}
              </ul>
              {d.free.length > 0 && (
                <div className="sv-chips">
                  <span className="field-hint">فاضي:</span>
                  {d.free.map((f) => (
                    <button
                      key={f.from}
                      type="button"
                      className="sv-chip"
                      aria-label={`فاضي ${intervalText(f)}`}
                      aria-expanded={open === f}
                      onClick={() => setOpenFree(open === f ? undefined : `${d.weekday}-${f.from}`)}
                    >
                      {intervalText(f)}
                    </button>
                  ))}
                </div>
              )}
              {open && (
                <div className="si-actions">
                  <FreeActions d={d} f={open} />
                </div>
              )}
              {!d.items.length && !d.free.length && <p className="field-hint">{d.off ? 'يوم إجازة.' : 'مفيش حاجة.'}</p>}
            </details>
          </li>
        )
      })}
    </ul>
  )
}
