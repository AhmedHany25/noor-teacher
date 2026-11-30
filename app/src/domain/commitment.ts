/** The teacher's own commitments outside the lessons: reciting to their sheikh, a job, study… */
import type { Weekday } from './schedule'

export type CommitmentKind = 'sheikh' | 'teacher' | 'work' | 'study' | 'personal' | 'other'

export const COMMITMENT_KINDS: Record<CommitmentKind, { label: string; icon: string }> = {
  sheikh: { label: 'تسميع على شيخ', icon: '📖' },
  teacher: { label: 'تسميع مع معلم', icon: '🤝' },
  work: { label: 'شغل', icon: '💼' },
  study: { label: 'دراسة', icon: '🎓' },
  personal: { label: 'شخصي', icon: '🏠' },
  other: { label: 'تاني', icon: '📌' },
}

/** A time span in a day, "HH:mm" (Egypt time). */
export type Span = { from: string; to: string }

export type Commitment = {
  id: string
  name: string
  kind: CommitmentKind
  /** Every week: each day with its own time. */
  slots: (Span & { weekday: Weekday })[]
  /** Or once, on a date. */
  once?: Span & { date: string }
  startDate?: string
  endDate?: string
  place?: string
  /** Remind this many minutes before; empty = no reminder. */
  remindMinutes?: number
  archived?: boolean
}

export type CommitmentInput = Omit<Commitment, 'id'>

export type CommitmentErrors = Partial<Record<'name' | 'slots' | 'once', string>>

const before = (a: string, b: string) => a < b

export function validateCommitment(c: CommitmentInput): CommitmentErrors {
  const e: CommitmentErrors = {}
  if (!c.name.trim()) e.name = 'اكتب اسم الالتزام.'
  if (c.once) {
    if (!c.once.date) e.once = 'اختار اليوم.'
    else if (!before(c.once.from, c.once.to)) e.once = 'وقت النهاية لازم يكون بعد البداية.'
  } else if (!c.slots.length) e.slots = 'اختار يوم واحد على الأقل.'
  else if (c.slots.some((s) => !before(s.from, s.to))) e.slots = 'في كل يوم، وقت النهاية لازم يكون بعد البداية.'
  return e
}

const weekdayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday
}

export type CommitmentOccurrence = Span & { id: string; name: string; kind: CommitmentKind; date: string; place?: string }

/** The commitments happening on a date, in time order. */
export function commitmentsOn(list: Commitment[], date: string): CommitmentOccurrence[] {
  const wd = weekdayOf(date)
  const out: CommitmentOccurrence[] = []
  for (const c of list) {
    if (c.archived) continue
    const base = { id: c.id, name: c.name, kind: c.kind, date, place: c.place }
    if (c.once) {
      if (c.once.date === date) out.push({ ...base, from: c.once.from, to: c.once.to })
      continue
    }
    if ((c.startDate && date < c.startDate) || (c.endDate && date > c.endDate)) continue
    for (const s of c.slots) if (s.weekday === wd) out.push({ ...base, from: s.from, to: s.to })
  }
  return out.sort((a, b) => a.from.localeCompare(b.from))
}

/** The commitments as they really happen: weekly work is skipped on the teacher's days off from work. */
export function withJobDaysOff(list: Commitment[], daysOff: Weekday[] = []): Commitment[] {
  if (!daysOff.length) return list
  return list.map((c) => (c.kind === 'work' && !c.once ? { ...c, slots: c.slots.filter((s) => !daysOff.includes(s.weekday)) } : c))
}

/** Weekly commitments active around `today` (one-off ones are left out of the weekly picture). */
export function weeklyCommitments(list: Commitment[], today: string): Commitment[] {
  return list.filter((c) => !c.archived && !c.once && (!c.endDate || c.endDate >= today))
}
