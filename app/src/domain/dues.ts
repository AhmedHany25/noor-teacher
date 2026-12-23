import type { Academy } from './academy'
import type { Session } from './attendance'
import { addDays, addMonths, membersOn, occurrencesOn, type Group } from './schedule'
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
  /** Recorded in the account by money (see ledger.ts): it pays the payer's oldest months first. */
  ledger?: boolean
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
  /** Months are counted from this day (the teacher started them fresh); lessons before it are left out. */
  cyclesFrom?: string
  /** Today, for which schedules still run. */
  today?: string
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

/**
 * Which lessons are paid for: regular ones and make-ups (a make-up stands in for a cancelled lesson, which
 * is not counted, so the student's month still ends after its number of lessons); a trial only when it was
 * agreed to be paid.
 */
export function countsKind(kind: Session['kind'], g: Group | undefined): boolean {
  return kind === 'regular' || kind === 'makeup' || (kind === 'trial' && !!g?.trial?.paid)
}

type Billable = { date: string; lessons: number; minutes: number; /** The student's month this lesson belongs to. */ cycle?: string }

/** Billable regular lessons of one student (plus lessons taken before the app), optionally from a date on. */
function billable(student: Student, sessions: Session[], groups: Group[], from?: string): Billable[] {
  const out: Billable[] = []
  const o = student.openingLessons
  if (o && o.count > 0 && (!from || o.date >= from)) out.push({ date: o.date, lessons: o.count, minutes: o.minutes })
  for (const s of sessions) {
    if (!s.attendance[student.id]?.billable) continue
    if (
      !countsKind(
        s.kind,
        groups.find((g) => g.id === s.groupId),
      )
    )
      continue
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
    const k = b.cycle ?? b.date.slice(0, 7)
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
        if (!g || !membersOn(g, o.date).includes(s.id)) continue
        if (!countsKind(o.kind, g)) continue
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

export function billableKeyed(student: Student, sessions: Session[], groups: Group[]): UnpaidLesson[] {
  const out: UnpaidLesson[] = []
  const o = student.openingLessons
  if (o && o.count > 0) out.push({ date: o.date, lessons: o.count, minutes: o.minutes, key: keyOf(o.date, '00:00', 'opening') })
  for (const s of sessions) {
    if (!s.attendance[student.id]?.billable) continue
    if (
      !countsKind(
        s.kind,
        groups.find((g) => g.id === s.groupId),
      )
    )
      continue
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

/** The student's billable lessons not paid for yet, oldest first, each with the month it belongs to. */
export function unpaidLessons(s: Student, input: DuesInput, payments: Payment[]): UnpaidLesson[] {
  const through = paidThrough(s, input.academies, payments)
  return studentCycles(s, input)
    .flatMap((c) => c.items)
    .filter((l) => !through || l.key > through)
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

/*
 * A student's «month» is a number of lessons, not the calendar: 4 weeks of their weekly lessons (or a
 * number set by hand). It closes by itself once that many lessons are counted, on time or late, or by
 * hand («اقفله على كده»). It is named after the month its first lesson fell in, and each month after it
 * takes the next name, so a late month keeps its name and no two months share one.
 */

/** How many lessons make one month for the student; 0 = no fixed number (closed by hand only). */
export function monthSize(s: Student, groups: Group[], today?: string): number {
  if (s.cycleLessons && s.cycleLessons > 0) return s.cycleLessons
  const weekly = groups
    .filter((g) => !g.archived && !g.trial && g.studentIds.includes(s.id) && (!g.endDate || !today || g.endDate >= today))
    .reduce((n, g) => n + g.slots.length, 0)
  return weekly * 4
}

export type Cycle = {
  /** Its name, "YYYY-MM". */
  month: string
  /** Every billable lesson in it, oldest first. */
  items: UnpaidLesson[]
  size: number
  done: number
  minutes: number
  /** Reached its number of lessons. */
  complete: boolean
  /** Closed by hand before that. */
  cut: boolean
}

/** The student's months, oldest first; the last one may still be running. */
export function studentCycles(s: Student, input: DuesInput): Cycle[] {
  const size = monthSize(s, input.groups, input.today)
  const from = input.cyclesFrom
  const all = billableKeyed(s, input.sessions, input.groups).filter((l) => !from || l.date >= from)
  const cuts = [...(s.cycleCuts ?? [])].sort()
  const starts = s.cycleStarts ?? {}
  const out: Cycle[] = []
  let cur: Cycle | undefined
  let ci = 0
  const close = () => {
    if (cur) out.push(cur)
    cur = undefined
  }
  for (const l of all) {
    // A month closed by hand ends at its last lesson.
    for (; ci < cuts.length && cuts[ci] < l.key; ci++) {
      if (cur) cur.cut = true
      close()
    }
    // Lessons moved to a later month by hand: that month starts here, and the one before ends.
    const moved = starts[l.key]
    if (moved) {
      if (cur) cur.cut = true
      close()
    }
    if (!cur) {
      const prev = out.at(-1)?.month
      const own = l.date.slice(0, 7)
      const next = prev ? addMonths(prev, 1) : own
      const name = moved && (!prev || moved > prev) ? moved : next > own ? next : own
      cur = { month: name, items: [], size, done: 0, minutes: 0, complete: false, cut: false }
    }
    cur.items.push({ ...l, cycle: cur.month })
    cur.done += l.lessons
    cur.minutes += l.minutes
    if (size > 0 && cur.done >= size) {
      cur.complete = true
      close()
    }
  }
  if (cur && ci < cuts.length) cur.cut = true
  close()
  return out
}

/** The month the student's next lessons go to: the running one, or the one after the last. */
function runningMonth(cycles: Cycle[]): { month: string; room: number } | undefined {
  const last = cycles.at(-1)
  if (last && !last.complete && !last.cut) return { month: last.month, room: last.size - last.done }
  return undefined
}

export type CycleLine = BatchLine & {
  /** The month's name, "YYYY-MM". */
  month: string
  done: number
  size: number
  complete: boolean
  cut: boolean
  /** Every lesson of the month, and the last one paid for. */
  items: UnpaidLesson[]
  through?: string
}
export type PayerPart = { lessons: number; total: number; lines: CycleLine[]; credit: number; start?: string }
export type PayerSplit = {
  /** This month (and any month already begun after it). */
  now: PayerPart
  /** Older months not paid yet, or not finished yet. */
  old: PayerPart
}

/** What the payer owes, by its students' months: this month, and older ones still open or unpaid. */
export function payerSplit(key: string, input: DuesInput, payments: Payment[], month: string): PayerSplit {
  const now: CycleLine[] = []
  const old: CycleLine[] = []
  for (const s of input.students.filter((x) => payerKey(x) === key).sort((a, b) => a.name.localeCompare(b.name, 'ar'))) {
    const through = paidThrough(s, input.academies, payments)
    for (const c of studentCycles(s, input)) {
      const unpaid = c.items.filter((l) => !through || l.key > through)
      const open = !c.complete && !c.cut
      if (!unpaid.length && !open) continue
      const line: CycleLine = {
        studentId: s.id,
        name: s.name,
        lessons: unpaid.reduce((n, l) => n + l.lessons, 0),
        amount: lessonsAmount(s, input.academies, unpaid),
        since: (unpaid[0] ?? c.items[0]).date,
        month: c.month,
        done: c.done,
        size: c.size,
        complete: c.complete,
        cut: c.cut,
        items: c.items,
        through,
      }
      ;(c.month >= month ? now : old).push(line)
    }
  }
  const credit = payerBatch(key, input, payments).credit
  const owed = (lines: CycleLine[]) => round2(lines.reduce((n, l) => n + l.amount, 0))
  // Money on account pays the old months first.
  const toOld = Math.min(credit, owed(old))
  const part = (lines: CycleLine[], c: number): PayerPart => ({
    lines,
    lessons: lines.reduce((n, l) => n + l.lessons, 0),
    total: round2(Math.max(0, owed(lines) - c)),
    credit: round2(c),
    start: lines.map((l) => l.since).sort()[0],
  })
  return { old: part(old, toOld), now: part(now, credit - toOld) }
}

export type MonthPlan = {
  /** Per currency: done so far, expected by the month's end after cancelled lessons, and the full month. */
  money: { currency: string; done: number; expected: number; full: number }[]
  /** Lessons counted in this month so far, and how many make the whole month. */
  done: number
  size: number
  /** Lessons cancelled in the calendar month, by who. */
  cancelled: { student: number; teacher: number }
}

/**
 * This month's account and where it is heading: each student's month named `month`. Lessons still on the
 * schedule until the calendar month ends go first to a late month still running, then to this one, up to
 * its number of lessons; what will not fit (cancelled, not made up) is the shortfall.
 */
export function monthPlan(input: DuesInput & { month: string; today: string }): MonthPlan {
  const { month, today } = input
  const days: string[] = []
  for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) days.push(d)
  const occ = days.flatMap((d) => occurrencesOn(input.groups, d))
  const recorded = new Set(input.sessions.map((x) => x.id))
  const upcoming = occ.filter((o) => o.date >= today && !o.cancelledBy && !recorded.has(`${o.groupId}_${o.date}`))
  const cancelled = { student: 0, teacher: 0 }
  for (const o of occ) if (o.cancelledBy) cancelled[o.cancelledBy] += 1

  const out = new Map<string, { done: number; expected: number; full: number }>()
  let doneAll = 0
  let sizeAll = 0
  for (const s of input.students) {
    const { mode, rate, currency } = payRule(s, input.academies)
    const cycles = studentCycles(s, { ...input, today })
    const mine = cycles.filter((c) => c.month === month)
    const done = mine.reduce((n, c) => n + c.done, 0)
    const doneMin = mine.reduce((n, c) => n + c.minutes, 0)
    const active = s.status === 'active' && !s.deletedAt
    const size = active ? monthSize(s, input.groups, today) : 0
    let lessons = done
    let minutes = doneMin
    let fullL = done
    let fullMin = doneMin
    if (active) {
      const ups = upcoming.filter((o) => {
        const g = input.groups.find((x) => x.id === o.groupId)
        return !!g && membersOn(g, o.date).includes(s.id) && countsKind(o.kind, g)
      })
      const run = runningMonth(cycles)
      const closed = mine.some((c) => c.cut || c.complete)
      // Lessons first finish a late month still running; a month after this one has nothing to take.
      let skip = run && run.month < month && size > 0 ? Math.max(0, run.room) : 0
      const ahead = cycles.some((c) => c.month > month)
      for (const o of ups) {
        if (skip > 0) {
          skip -= 1
          continue
        }
        if (closed || ahead || (size > 0 && lessons >= size)) break
        lessons += 1
        minutes += o.durationMin
      }
      if (size > 0 && !mine.some((c) => c.cut)) {
        const per = lessons ? minutes / lessons : (input.groups.find((g) => g.studentIds.includes(s.id) && !g.archived)?.durationMin ?? 0)
        fullL = Math.max(size, done)
        fullMin = Math.max(fullL * per, doneMin)
      } else {
        fullL = lessons
        fullMin = minutes
      }
    }
    if (!fullL && !lessons) continue
    doneAll += done
    sizeAll += fullL
    const cur = currency ?? input.baseCurrency
    const t = out.get(cur) ?? { done: 0, expected: 0, full: 0 }
    out.set(cur, {
      done: round2(t.done + amountFor(mode, rate, done, doneMin)),
      expected: round2(t.expected + amountFor(mode, rate, lessons, minutes)),
      full: round2(t.full + amountFor(mode, rate, fullL, fullMin)),
    })
  }
  return { money: [...out].map(([currency, v]) => ({ currency, ...v })), done: doneAll, size: sizeAll, cancelled }
}

export type PastMonth = { month: string; lessons: number; money: { currency: string; earned: number; paid: number }[] }

/** Students' months before `before`, newest first: lessons done, what they came to, and how much is paid. */
export function pastMonths(input: DuesInput, payments: Payment[], before: string): PastMonth[] {
  const out = new Map<string, { lessons: number; money: Map<string, { earned: number; paid: number }> }>()
  for (const s of input.students) {
    const through = paidThrough(s, input.academies, payments)
    const currency = payRule(s, input.academies).currency ?? input.baseCurrency
    for (const c of studentCycles(s, input)) {
      if (c.month >= before) continue
      const earned = lessonsAmount(s, input.academies, c.items)
      const unpaid = lessonsAmount(
        s,
        input.academies,
        c.items.filter((l) => !through || l.key > through),
      )
      const m = out.get(c.month) ?? { lessons: 0, money: new Map() }
      const cur = m.money.get(currency) ?? { earned: 0, paid: 0 }
      m.money.set(currency, { earned: round2(cur.earned + earned), paid: round2(cur.paid + earned - unpaid) })
      out.set(c.month, { lessons: m.lessons + c.done, money: m.money })
    }
  }
  return [...out].sort((a, b) => b[0].localeCompare(a[0])).map(([month, v]) => ({ month, lessons: v.lessons, money: [...v.money].map(([currency, x]) => ({ currency, ...x })) }))
}
