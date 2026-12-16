import type { Academy } from './academy'
import type { Session } from './attendance'
import { addDays, occurrencesOn, type Group } from './schedule'
import type { PayMode, Student } from './student'

/** Money received from a payer: an academy, or a private student's family. */
export type Payment = {
  id: string
  payerKey: string // academy id, or `student:<id>` for a private student
  amount: number
  currency: string
  date: string // "YYYY-MM-DD"
  /**
   * For each student the payment covers: the last lesson paid for (a lesson key). Lessons after it stay unpaid.
   * Missing on payments recorded before per-student settling.
   */
  settled?: Record<string, string>
  /** Old payments only: true = covered every lesson up to its day, false = money on account. */
  resetsCycle?: boolean
  note?: string
}

export type PaymentInput = Omit<Payment, 'id'>

export type DuesLine = {
  studentId: string
  name: string
  mode: PayMode
  rate: number
  lessons: number
  minutes: number
  amount: number
}

export type PayerDues = {
  key: string
  name: string
  kind: 'academy' | 'private'
  currency: string
  lines: DuesLine[]
  total: number
}

export type DuesInput = {
  students: Student[]
  academies: Academy[]
  groups: Group[]
  sessions: Session[]
  baseCurrency: string
}

/** Currency for private students until a profile setting exists. */
export const DEFAULT_BASE_CURRENCY = 'جنيه'

/** Each private student is their own payer (their family pays); academy students share the academy. */
export function payerKey(s: Pick<Student, 'id' | 'academyId'>): string {
  return s.academyId ?? `student:${s.id}`
}

export function payRule(s: Student, academies: Academy[]): { mode: PayMode; rate: number; currency?: string } {
  const a = s.academyId ? academies.find((x) => x.id === s.academyId) : undefined
  return { mode: s.payMode ?? a?.payMode ?? 'session', rate: s.rate ?? a?.rate ?? 0, currency: a?.currency }
}

const round2 = (x: number) => Math.round(x * 100) / 100

type Billable = { date: string; lessons: number; minutes: number }

/** Billable regular lessons of one student (plus lessons taken before the app), optionally from a date on. */
function billable(student: Student, sessions: Session[], groups: Group[], from?: string): Billable[] {
  const out: Billable[] = []
  const o = student.openingLessons
  if (o && o.count > 0 && (!from || o.date >= from)) out.push({ date: o.date, lessons: o.count, minutes: o.minutes })
  for (const s of sessions) {
    if (!s.attendance[student.id]?.billable) continue
    // Regular lessons count; a trial only when it was agreed to be paid.
    if (s.kind !== 'regular' && !(s.kind === 'trial' && groups.find((g) => g.id === s.groupId)?.trial?.paid)) continue
    if (from && s.date < from) continue
    const minutes = s.actualDurationMin ?? groups.find((g) => g.id === s.groupId)?.durationMin ?? 0
    out.push({ date: s.date, lessons: 1, minutes })
  }
  return out
}

/** Billable lessons grouped by month ("YYYY-MM"). */
function byMonth(items: Billable[]) {
  const m = new Map<string, { lessons: number; minutes: number }>()
  for (const b of items) {
    const k = b.date.slice(0, 7)
    const cur = m.get(k) ?? { lessons: 0, minutes: 0 }
    m.set(k, { lessons: cur.lessons + b.lessons, minutes: cur.minutes + b.minutes })
  }
  return m
}

function billableByMonth(student: Student, sessions: Session[], groups: Group[]) {
  return byMonth(billable(student, sessions, groups))
}

function amountFor(mode: PayMode, rate: number, lessons: number, minutes: number): number {
  if (lessons === 0) return 0
  if (mode === 'session') return round2(lessons * rate)
  if (mode === 'hour') return round2((minutes / 60) * rate)
  return rate // month: the full amount once at least one billable lesson happened
}

/** What one student's lessons in a month come to; undefined when they had no billable lesson. */
export function studentMonthDues(s: Student, input: DuesInput, month: string): { amount: number; currency: string; lessons: number } | undefined {
  const m = billableByMonth(s, input.sessions, input.groups).get(month)
  if (!m) return undefined
  const { mode, rate, currency } = payRule(s, input.academies)
  return { amount: amountFor(mode, rate, m.lessons, m.minutes), currency: currency ?? input.baseCurrency, lessons: m.lessons }
}

/** What each payer owes for one month. Payers with nothing due are left out. */
export function monthDues(input: DuesInput & { month: string }): PayerDues[] {
  const payers = new Map<string, PayerDues>()
  const sorted = [...input.students].sort((a, b) => a.name.localeCompare(b.name, 'ar'))

  for (const s of sorted) {
    const { mode, rate, currency } = payRule(s, input.academies)
    const m = billableByMonth(s, input.sessions, input.groups).get(input.month)
    if (!m) continue
    const amount = amountFor(mode, rate, m.lessons, m.minutes)
    const key = payerKey(s)
    const academy = s.academyId ? input.academies.find((a) => a.id === s.academyId) : undefined
    const payer = payers.get(key) ?? {
      key,
      name: academy?.name ?? s.name,
      kind: academy ? ('academy' as const) : ('private' as const),
      currency: currency ?? input.baseCurrency,
      lines: [],
      total: 0,
    }
    payer.lines.push({ studentId: s.id, name: s.name, mode, rate, lessons: m.lessons, minutes: m.minutes, amount })
    payer.total = round2(payer.total + amount)
    payers.set(key, payer)
  }

  return [...payers.values()].sort((a, b) => Number(a.kind === 'private') - Number(b.kind === 'private') || a.name.localeCompare(b.name, 'ar'))
}

/**
 * This month so far and where it is heading, per currency: `earned` counts the billable lessons already
 * done in the month; `expected` adds the lessons still on the schedule from today to the month's end
 * (not cancelled, not recorded yet). Past months have nothing left to come.
 */
export function monthForecast(input: DuesInput & { month: string; today: string }): { currency: string; earned: number; expected: number }[] {
  const { month, today } = input
  const out = new Map<string, { earned: number; expected: number }>()
  // Days of the month still to come, today included.
  const days: string[] = []
  if (today.slice(0, 7) <= month) {
    for (let d = today.slice(0, 7) === month ? today : `${month}-01`; d.startsWith(month); d = addDays(d, 1)) days.push(d)
  }
  const recorded = new Set(input.sessions.map((x) => x.id))
  const upcoming = days.flatMap((d) => occurrencesOn(input.groups, d)).filter((o) => !o.cancelledBy && !recorded.has(`${o.groupId}_${o.date}`))

  for (const s of input.students) {
    const { mode, rate, currency } = payRule(s, input.academies)
    const done = billableByMonth(s, input.sessions, input.groups).get(month) ?? { lessons: 0, minutes: 0 }
    let lessons = done.lessons
    let minutes = done.minutes
    if (s.status === 'active' && !s.deletedAt) {
      for (const o of upcoming) {
        const g = input.groups.find((x) => x.id === o.groupId)
        if (!g?.studentIds.includes(s.id)) continue
        if (o.kind !== 'regular' && !(o.kind === 'trial' && g.trial?.paid)) continue
        lessons += 1
        minutes += o.durationMin
      }
    }
    if (!lessons) continue
    const cur = currency ?? input.baseCurrency
    const t = out.get(cur) ?? { earned: 0, expected: 0 }
    out.set(cur, { earned: round2(t.earned + amountFor(mode, rate, done.lessons, done.minutes)), expected: round2(t.expected + amountFor(mode, rate, lessons, minutes)) })
  }
  return [...out].map(([currency, v]) => ({ currency, ...v }))
}

/** All-time earned vs received per payer key. */
export function balances(input: DuesInput, payments: Payment[]): Map<string, { earned: number; received: number; outstanding: number }> {
  const out = new Map<string, { earned: number; received: number; outstanding: number }>()
  const get = (k: string) => out.get(k) ?? { earned: 0, received: 0, outstanding: 0 }

  for (const s of input.students) {
    const { mode, rate } = payRule(s, input.academies)
    let earned = 0
    for (const m of billableByMonth(s, input.sessions, input.groups).values()) earned += amountFor(mode, rate, m.lessons, m.minutes)
    if (!earned) continue
    const k = payerKey(s)
    const cur = get(k)
    out.set(k, { ...cur, earned: round2(cur.earned + earned) })
  }
  for (const p of payments) {
    const cur = get(p.payerKey)
    out.set(p.payerKey, { ...cur, received: round2(cur.received + p.amount) })
  }
  for (const [k, v] of out) out.set(k, { ...v, outstanding: round2(v.earned - v.received) })
  return out
}

/** Day after a date string. */
function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/*
 * What is still unpaid is counted in lessons, never in dates the teacher has to remember: a payment says,
 * for each student it covers, which was the last lesson paid for. Every billable lesson after it is unpaid.
 */

/** A billable lesson in paying order. Its key sorts in time: "date|time|id". */
export type UnpaidLesson = Billable & { key: string }

const keyOf = (date: string, time: string, id: string) => `${date}|${time}|${id}`

function billableKeyed(student: Student, sessions: Session[], groups: Group[]): UnpaidLesson[] {
  const out: UnpaidLesson[] = []
  const o = student.openingLessons
  if (o && o.count > 0) out.push({ date: o.date, lessons: o.count, minutes: o.minutes, key: keyOf(o.date, '00:00', 'opening') })
  for (const s of sessions) {
    if (!s.attendance[student.id]?.billable) continue
    if (s.kind !== 'regular' && !(s.kind === 'trial' && groups.find((g) => g.id === s.groupId)?.trial?.paid)) continue
    const minutes = s.actualDurationMin ?? groups.find((g) => g.id === s.groupId)?.durationMin ?? 0
    out.push({ date: s.date, lessons: 1, minutes, key: keyOf(s.date, s.time ?? '', s.id) })
  }
  return out.sort((a, b) => a.key.localeCompare(b.key))
}

/** Does this payment settle lessons (rather than only add money on account)? */
const settles = (p: Payment) => (p.settled ? Object.keys(p.settled).length > 0 : p.resetsCycle !== false)

/**
 * The last lesson of the student that is paid for (as a lesson key), or undefined when nothing is.
 * A payment from before per-student settling covers every lesson up to its day; a start date set by hand
 * counts everything before it as paid.
 */
export function paidThrough(s: Student, academies: Academy[], payments: Payment[]): string | undefined {
  const key = payerKey(s)
  const marks: string[] = []
  const manual = s.academyId ? academies.find((a) => a.id === s.academyId)?.trackFrom : s.trackFrom
  if (manual) marks.push(`${manual}|`)
  for (const p of payments) {
    if (p.payerKey !== key) continue
    if (p.settled) {
      if (p.settled[s.id]) marks.push(p.settled[s.id])
    } else if (p.resetsCycle !== false) marks.push(`${p.date}|~`)
  }
  return marks.sort().at(-1)
}

/** The student's billable lessons not paid for yet, oldest first. */
export function unpaidLessons(s: Student, input: DuesInput, payments: Payment[]): UnpaidLesson[] {
  const through = paidThrough(s, input.academies, payments)
  return billableKeyed(s, input.sessions, input.groups).filter((l) => !through || l.key > through)
}

/** What these lessons of the student are worth. */
export function lessonsAmount(s: Student, academies: Academy[], items: Billable[]): number {
  const { mode, rate } = payRule(s, academies)
  let amount = 0
  for (const m of byMonth(items).values()) amount += amountFor(mode, rate, m.lessons, m.minutes)
  return round2(amount)
}

export type BatchLine = { studentId: string; name: string; lessons: number; amount: number; /** Date of the oldest unpaid lesson. */ since: string }
export type PayerBatch = { start?: string; lessons: number; total: number; lines: BatchLine[]; /** Money received on account, not tied to lessons. */ credit: number }

/** What the payer still owes: each student's unpaid lessons, less money paid on account since. */
export function payerBatch(key: string, input: DuesInput, payments: Payment[]): PayerBatch {
  const lines: BatchLine[] = []
  const sorted = input.students.filter((s) => payerKey(s) === key).sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  for (const s of sorted) {
    const items = unpaidLessons(s, input, payments)
    if (!items.length) continue
    lines.push({ studentId: s.id, name: s.name, lessons: items.reduce((n, l) => n + l.lessons, 0), amount: lessonsAmount(s, input.academies, items), since: items[0].date })
  }
  const own = payments.filter((p) => p.payerKey === key)
  const lastSettling =
    own
      .filter(settles)
      .map((p) => p.date)
      .sort()
      .at(-1) ?? ''
  const credit = round2(own.filter((p) => !settles(p) && p.date >= lastSettling).reduce((n, p) => n + p.amount, 0))
  const owed = lines.reduce((n, l) => n + l.amount, 0)
  return {
    start: lines.map((l) => l.since).sort()[0],
    lessons: lines.reduce((n, l) => n + l.lessons, 0),
    total: round2(Math.max(0, owed - credit)),
    lines,
    credit,
  }
}

/** Where this payer's current month starts (a lesson key), if the teacher started one by hand. */
export function monthFromOf(key: string, input: Pick<DuesInput, 'students' | 'academies'>): string | undefined {
  if (key.startsWith('student:')) return input.students.find((s) => `student:${s.id}` === key)?.monthFrom
  return input.academies.find((a) => a.id === key)?.monthFrom
}

/** The boundary key for «start a new month now»: every lesson up to this moment joins the old month. */
export const monthMark = (date: string, time: string) => `${date}|${time}`

export type PayerSplit = {
  /** This month: unpaid lessons since the payer's month started, less money on account left after the old ones. */
  now: PayerBatch
  /** Older months still unpaid (only once the teacher started a new month without being paid). */
  old: PayerBatch
}

/** What the payer owes, split into this month and older months still waiting for their money. */
export function payerSplit(key: string, input: DuesInput, payments: Payment[]): PayerSplit {
  const all = payerBatch(key, input, payments)
  const from = monthFromOf(key, input)
  const part = (pick: (l: UnpaidLesson) => boolean): Omit<PayerBatch, 'credit' | 'total'> & { owed: number } => {
    const lines: BatchLine[] = []
    for (const s of input.students.filter((x) => payerKey(x) === key).sort((a, b) => a.name.localeCompare(b.name, 'ar'))) {
      const items = unpaidLessons(s, input, payments).filter(pick)
      if (!items.length) continue
      lines.push({ studentId: s.id, name: s.name, lessons: items.reduce((n, l) => n + l.lessons, 0), amount: lessonsAmount(s, input.academies, items), since: items[0].date })
    }
    return { start: lines.map((l) => l.since).sort()[0], lessons: lines.reduce((n, l) => n + l.lessons, 0), lines, owed: round2(lines.reduce((n, l) => n + l.amount, 0)) }
  }
  const empty = (credit: number): PayerBatch => ({ lessons: 0, total: 0, lines: [], credit })
  if (!from) return { now: all, old: empty(0) }
  const o = part((l) => l.key < from)
  const n = part((l) => l.key >= from)
  // Money on account pays the old month first.
  const toOld = Math.min(all.credit, o.owed)
  const { owed: oOwed, ...oRest } = o
  const { owed: nOwed, ...nRest } = n
  return {
    old: { ...oRest, credit: toOld, total: round2(Math.max(0, oOwed - toOld)) },
    now: { ...nRest, credit: round2(all.credit - toOld), total: round2(Math.max(0, nOwed - (all.credit - toOld))) },
  }
}

/** Where a student's unpaid lessons begin, as a date (undefined = from the very start). */
function unpaidFrom(s: Student, academies: Academy[], payments: Payment[]): string | undefined {
  const through = paidThrough(s, academies, payments)
  if (!through) return undefined
  const [date, rest] = through.split('|')
  // A start date set by hand begins on that day; a paid lesson or payment day ends it.
  return rest === '' ? date : nextDay(date)
}

/** Where the payer's unpaid lessons begin: the earliest of its students (undefined when one has no start). */
export function batchStart(key: string, academies: Academy[], students: Student[], payments: Payment[]): string | undefined {
  const own = students.filter((s) => payerKey(s) === key)
  if (!own.length) {
    const manual = academies.find((a) => a.id === key)?.trackFrom
    const last = payments
      .filter((p) => p.payerKey === key && settles(p))
      .map((p) => p.date)
      .sort()
      .at(-1)
    return [manual, last && nextDay(last)].filter(Boolean).sort().at(-1)
  }
  const starts = own.map((s) => unpaidFrom(s, academies, payments))
  if (starts.some((x) => !x)) return undefined
  return (starts as string[]).sort()[0]
}

/** For a group: the earliest unpaid start among its students (undefined if any has none). */
export function groupBatchStart(group: Group, students: Student[], academies: Academy[], payments: Payment[]): string | undefined {
  const starts = group.studentIds.map((id) => {
    const s = students.find((x) => x.id === id)
    return s ? unpaidFrom(s, academies, payments) : undefined
  })
  if (starts.length === 0 || starts.some((s) => !s)) return undefined
  return (starts as string[]).sort()[0]
}

/**
 * The settlement a payment makes: for each student, how many of their unpaid lessons stay unpaid
 * (0 = all paid; undefined = not in this payment). Returns the last paid lesson of each, and the amount.
 */
export function settle(input: DuesInput, payments: Payment[], students: Student[], left: Record<string, number | undefined>): { settled: Record<string, string>; amount: number } {
  const settled: Record<string, string> = {}
  let amount = 0
  for (const s of students) {
    const keep = left[s.id]
    if (keep === undefined) continue
    const items = unpaidLessons(s, input, payments)
    const paid = paidPart(items, keep)
    if (!paid.length) continue
    settled[s.id] = paid.at(-1)!.key
    amount += lessonsAmount(s, input.academies, paid)
  }
  return { settled, amount: round2(amount) }
}

/** The oldest lessons, leaving the last `keep` lessons unpaid (lessons taken before the app count as many). */
export function paidPart(items: UnpaidLesson[], keep: number): UnpaidLesson[] {
  let leftToKeep = Math.max(0, keep)
  const out = [...items]
  while (leftToKeep > 0 && out.length) {
    const last = out.pop()!
    leftToKeep -= last.lessons
  }
  return out
}
