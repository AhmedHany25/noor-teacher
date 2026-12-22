import { commitmentsOn, withJobDaysOff, type Commitment, type CommitmentKind, type CommitmentOccurrence, type Span } from './commitment'
import { sessionId, type Session } from './attendance'
import type { Interval, WorkDays } from './freeTime'
import { addDays, occurrencesOn, time12, weekdayOf, WEEKDAY_NAMES, type Group, type Occurrence, type Weekday } from './schedule'

/** A stretch of days off from lessons, from one date to another (both included). */
export type DaysOff = { from: string; to: string; note?: string }

/** Something on a real date: a lesson (maybe cancelled) or a commitment. */
export type DayItem = Interval &
  ({ type: 'lesson'; occ: Occurrence; cancelled: boolean } | { type: 'commitment'; c: CommitmentOccurrence; kind: CommitmentKind }) & { clash?: boolean }

export type DatedDay = {
  date: string
  /** No working hours that day (a weekly day off, or an أجازة). */
  off: boolean
  daysOff?: DaysOff
  work?: Interval
  items: DayItem[]
  free: Interval[]
  lessons: number
  minutes: number
}

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const endOf = (t: string) => (t === '00:00' ? 1440 : minutesOf(t))
const overlaps = (a: Interval, b: Interval) => a.from < b.to && b.from < a.to

export const daysOffOn = (list: DaysOff[] = [], date: string) => list.find((x) => x.from <= date && date <= x.to)

/** One real day: its lessons (cancelled ones kept, but not busy), commitments, clashes and free gaps in working hours. */
export function datedDay(input: {
  groups: Group[]
  commitments?: Commitment[]
  date: string
  work: Span
  workDays?: WorkDays
  jobDaysOff?: Weekday[]
  minGap?: number
  daysOff?: DaysOff[]
}): DatedDay {
  const { date, work, workDays = {}, minGap = 30 } = input
  const items: DayItem[] = []
  for (const occ of occurrencesOn(input.groups, date)) {
    const from = minutesOf(occ.time)
    items.push({ type: 'lesson', occ, cancelled: !!occ.cancelledBy, from, to: Math.min(1440, from + occ.durationMin) })
  }
  for (const c of commitmentsOn(withJobDaysOff(input.commitments ?? [], input.jobDaysOff), date)) {
    items.push({ type: 'commitment', c, kind: c.kind, from: minutesOf(c.from), to: endOf(c.to) })
  }
  items.sort((a, b) => a.from - b.from || a.to - b.to)
  const live = items.filter((x) => !(x.type === 'lesson' && x.cancelled))
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (overlaps(live[i], live[j])) live[i].clash = live[j].clash = true

  const off = daysOffOn(input.daysOff, date)
  const wd = weekdayOf(date)
  const dayWork = off ? null : wd in workDays ? workDays[wd] : work
  const free: Interval[] = []
  let workInterval: Interval | undefined
  if (dayWork) {
    const start = minutesOf(dayWork.from)
    const end = endOf(dayWork.to)
    workInterval = { from: start, to: end }
    let cursor = start
    for (const b of [...live].sort((a, b) => a.from - b.from)) {
      if (b.to <= start || b.from >= end) continue
      if (b.from - cursor >= minGap) free.push({ from: cursor, to: Math.min(b.from, end) })
      cursor = Math.max(cursor, b.to)
    }
    if (end - cursor >= minGap) free.push({ from: cursor, to: end })
  }
  const lessons = live.filter((x) => x.type === 'lesson')
  return {
    date,
    off: !dayWork,
    ...(off ? { daysOff: off } : {}),
    work: workInterval,
    items,
    free,
    lessons: lessons.length,
    minutes: lessons.reduce((n, x) => n + (x.to - x.from), 0),
  }
}

/** A lesson that did not happen and was not made up yet. */
export type OwedLesson = { groupId: string; date: string; time: string; why: 'teacher' | 'student' | 'excused'; noMakeup: boolean }

/**
 * Lessons cancelled or excused, from `back` days ago to `ahead` days on, that were not made up:
 * even those marked «من غير تعويض», so any of them can still be made up later. Oldest first.
 */
export function owedLessons(groups: Group[], sessions: Session[], today: string, back = 60, ahead = 60): OwedLesson[] {
  const madeUp = new Set<string>()
  for (const g of groups) for (const e of Object.values(g.exceptions)) if (e.type === 'extra' && e.makeupFor) madeUp.add(`${g.id}_${e.makeupFor}`)
  for (const x of sessions) if (x.makeupFor) madeUp.add(`${x.groupId}_${x.makeupFor}`)
  const out: OwedLesson[] = []
  for (let d = addDays(today, -back); d <= addDays(today, ahead); d = addDays(d, 1)) {
    for (const o of occurrencesOn(groups, d)) {
      if (madeUp.has(`${o.groupId}_${o.movedFrom ?? d}`)) continue
      if (o.cancelledBy) {
        out.push({ groupId: o.groupId, date: d, time: o.time, why: o.cancelledBy, noMakeup: false })
        continue
      }
      if (d > today) continue
      const s = sessions.find((x) => x.id === sessionId(o.groupId, d))
      const all = s ? Object.values(s.attendance) : []
      if (all.length && all.every((a) => a.status === 'e')) out.push({ groupId: o.groupId, date: d, time: o.time, why: 'excused', noMakeup: !!s?.noMakeup })
    }
  }
  return out
}

/** The student's next lesson from now: not cancelled, not recorded yet, looking up to two weeks ahead. */
export function nextLessonOf(groups: Group[], sessions: Session[], studentId: string, today: string, nowTime: string): Occurrence | undefined {
  const mine = groups.filter((g) => g.studentIds.includes(studentId))
  if (!mine.length) return undefined
  const done = new Set(sessions.filter((x) => x.attendance[studentId]).map((x) => x.id))
  for (let i = 0; i <= 14; i++) {
    const date = addDays(today, i)
    const found = occurrencesOn(mine, date)
      .filter((o) => !o.cancelledBy && !done.has(sessionId(o.groupId, o.date)) && (i > 0 || o.time >= nowTime.slice(0, 5) || minutesLeft(o, nowTime) > 0))
      .sort((a, b) => a.time.localeCompare(b.time))[0]
    if (found) return found
  }
  return undefined
}

const minutesLeft = (o: Occurrence, nowTime: string) => {
  const [h, m] = o.time.split(':').map(Number)
  const [nh, nm] = nowTime.split(':').map(Number)
  return h * 60 + m + o.durationMin - (nh * 60 + nm)
}

/** «النهارده ٥:٠٠ م», «بكرة …», or the day's name. */
export function whenText(o: Occurrence, today: string): string {
  const day = o.date === today ? 'النهارده' : o.date === addDays(today, 1) ? 'بكرة' : WEEKDAY_NAMES[weekdayOf(o.date)]
  return `${day} ${time12(o.time)}`
}
