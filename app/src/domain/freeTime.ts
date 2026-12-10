import { weeklyCommitments, type Commitment, type CommitmentKind, type Span } from './commitment'
import { toArabicDigits } from '../lib/format'
import { WEEKDAY_NAMES, WEEK_ORDER, time12, type Group, type Weekday } from './schedule'

export type Interval = { from: number; to: number } // minutes since midnight

/** Something on the weekly schedule: a lesson of a group, or one of the teacher's commitments. */
export type WeekItem = Interval & ({ type: 'lesson'; groupId: string } | { type: 'commitment'; id: string; name: string; kind: CommitmentKind }) & { clash?: boolean }

export type DayPlan = {
  weekday: Weekday
  /** Day off: no working hours, so no free time is offered. */
  off: boolean
  work?: Interval
  items: WeekItem[]
  busy: Interval[]
  free: Interval[]
  lessons: number
  minutes: number
}

/** Working hours per weekday; `null` = day off. Missing days use the general hours. */
export type WorkDays = Partial<Record<Weekday, Span | null>>

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const endOf = (t: string) => (t === '00:00' ? 1440 : minutesOf(t))
export const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

function merge(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.from - b.from)
  const out: Interval[] = []
  for (const x of sorted) {
    const last = out.at(-1)
    if (last && x.from <= last.to) last.to = Math.max(last.to, x.to)
    else out.push({ from: x.from, to: x.to })
  }
  return out
}

const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to

/**
 * The weekly picture: for each day (Saturday first), the lessons and weekly commitments, what clashes,
 * and the free gaps of at least `minGap` minutes within that day's working hours.
 */
export function weekSchedule(input: { groups: Group[]; commitments?: Commitment[]; today: string; work: Span; workDays?: WorkDays; minGap?: number }): DayPlan[] {
  const { today, work, workDays = {}, minGap = 30 } = input
  const active = input.groups.filter((g) => !g.archived && !g.trial && (!g.endDate || g.endDate > today))
  const commitments = weeklyCommitments(input.commitments ?? [], today)
  return WEEK_ORDER.map((weekday) => {
    const items: WeekItem[] = []
    for (const g of active) {
      for (const s of g.slots) {
        if (s.weekday !== weekday) continue
        const from = minutesOf(s.time)
        items.push({ type: 'lesson', groupId: g.id, from, to: Math.min(1440, from + g.durationMin) })
      }
    }
    for (const c of commitments) {
      for (const s of c.slots) {
        if (s.weekday === weekday) items.push({ type: 'commitment', id: c.id, name: c.name, kind: c.kind, from: minutesOf(s.from), to: endOf(s.to) })
      }
    }
    items.sort((a, b) => a.from - b.from || a.to - b.to)
    // Two things at the same time: a lesson over a commitment, or two lessons.
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlaps(items[i], items[j])) items[i].clash = items[j].clash = true

    const dayWork = weekday in workDays ? workDays[weekday] : work
    const busy = merge(items)
    const free: Interval[] = []
    let workInterval: Interval | undefined
    if (dayWork) {
      const start = minutesOf(dayWork.from)
      const end = endOf(dayWork.to)
      workInterval = { from: start, to: end }
      let cursor = start
      for (const b of busy) {
        if (b.to <= start || b.from >= end) continue
        if (b.from - cursor >= minGap) free.push({ from: cursor, to: Math.min(b.from, end) })
        cursor = Math.max(cursor, b.to)
      }
      if (end - cursor >= minGap) free.push({ from: cursor, to: end })
    }
    const lessons = items.filter((x) => x.type === 'lesson')
    return {
      weekday,
      off: !dayWork,
      work: workInterval,
      items,
      busy,
      free,
      lessons: lessons.length,
      minutes: lessons.reduce((n, x) => n + (x.to - x.from), 0),
    }
  })
}

/** The weekly picture from lessons only (kept for callers that have no commitments). */
export function weekPlan(groups: Group[], today: string, work: Span, minGap = 30): DayPlan[] {
  return weekSchedule({ groups, today, work, minGap })
}

/** What a weekly time on `weekday` would clash with: lessons of other groups and commitments. */
export function clashesWith(plan: DayPlan[], weekday: Weekday, span: Interval, skip?: { groupId?: string; commitmentId?: string }): WeekItem[] {
  const day = plan.find((d) => d.weekday === weekday)
  if (!day) return []
  return day.items.filter((x) => overlaps(x, span) && !(x.type === 'lesson' && x.groupId === skip?.groupId) && !(x.type === 'commitment' && x.id === skip?.commitmentId))
}

/** «٢:٠٠ م – ٥:٠٠ م». */
export function intervalText(i: Interval): string {
  return `${time12(hhmm(i.from))} – ${time12(hhmm(i.to === 1440 ? 0 : i.to))}`
}

const hoursWord = (min: number) => {
  const h = Math.round((min / 60) * 10) / 10
  return h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${toArabicDigits(h)} ${h > 2 && h <= 10 && Number.isInteger(h) ? 'ساعات' : 'ساعة'}`
}

/** A message for an academy, laid out for WhatsApp: each day's free times (commitments are never named). */
export function freeTimeText(plan: DayPlan[]): string {
  const total = plan.reduce((n, d) => n + d.free.reduce((m, f) => m + (f.to - f.from), 0), 0)
  const days = plan.map((d) => {
    if (d.off) return `*${WEEKDAY_NAMES[d.weekday]}*: إجازة`
    if (!d.free.length) return `*${WEEKDAY_NAMES[d.weekday]}*: مفيش وقت فاضي`
    return [`*${WEEKDAY_NAMES[d.weekday]}*`, ...d.free.map((f) => `▫️ من ${time12(hhmm(f.from))} لـ ${time12(hhmm(f.to === 1440 ? 0 : f.to))}`)].join('\n')
  })
  return ['🗓️ *مواعيدي الفاضية*', '_بتوقيت مصر_', '', days.join('\n\n'), ...(total ? ['', `المجموع: ${hoursWord(total)} في الأسبوع`] : [])].join('\n')
}

/** «٥ العصر», «٧:٣٠ بالليل»: how people say a time, not how a clock shows it. */
export function spokenTime(min: number): string {
  // Midnight as an end time is the end of the night, not the morning.
  const m = min === 1440 ? 1440 : min % 1440
  const h = m === 1440 ? 24 : Math.floor(m / 60)
  const part = h === 24 ? 'بالليل' : h < 12 ? 'الصبح' : h < 15 ? 'الضهر' : h < 18 ? 'العصر' : 'بالليل'
  const h12 = h % 12 || 12
  const mm = m % 60
  return `${toArabicDigits(h12)}${mm ? `:${toArabicDigits(String(mm).padStart(2, '0'))}` : ''} ${part}`
}

/** «من ٥ لـ ٨ بالليل», or «من ٢ الضهر لـ ٥ العصر» when the part of day changes. */
export function spokenSpan(i: Interval): string {
  const from = spokenTime(i.from)
  const to = spokenTime(i.to)
  const [fromClock, ...fromPart] = from.split(' ')
  const sameDay = fromPart.join(' ') === to.split(' ').slice(1).join(' ')
  return `من ${sameDay ? fromClock : from} لـ ${to}`
}

/** A warm message for the teacher's own teacher: only the days with free time, said the way people talk. */
export function freeTimeFriendlyText(plan: DayPlan[]): string {
  const days = plan.filter((d) => !d.off && d.free.length)
  const lines = days.map((d) => `• *${WEEKDAY_NAMES[d.weekday]}*: ${d.free.map(spokenSpan).join('، و')}`)
  return [
    'السلام عليكم ورحمة الله وبركاته 🌿',
    days.length ? 'دي الأوقات اللي أقدر أسمّع فيها الأسبوع ده، اختار منها اللي يناسب حضرتك:' : 'الأسبوع ده مواعيدي مليانة، ممكن نتفق على وقت يناسب حضرتك؟',
    ...(days.length ? ['', ...lines] : []),
    '',
    'وجزاكم الله خيرًا 🤍',
  ].join('\n')
}

export const minutesOfTime = minutesOf

/** Every two things in the week at the same time, as a sentence each («الاثنين: A ٥:٠٠–٥:٣٠ م مع B …»). */
export function clashPairs(plan: DayPlan[], titleOf: (x: WeekItem) => string): { key: string; weekday: Weekday; text: string }[] {
  const out: { key: string; weekday: Weekday; text: string }[] = []
  for (const d of plan) {
    const xs = d.items.filter((x) => x.clash)
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) {
        const a = xs[i]
        const b = xs[j]
        if (!(a.from < b.to && b.from < a.to)) continue
        out.push({
          key: `${d.weekday}-${i}-${j}`,
          weekday: d.weekday,
          text: `${WEEKDAY_NAMES[d.weekday]}: ${titleOf(a)} (${intervalText(a)}) مع ${titleOf(b)} (${intervalText(b)})`,
        })
      }
  }
  return out
}
