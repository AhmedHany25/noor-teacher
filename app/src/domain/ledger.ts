import type { Academy } from './academy'
import { sessionId } from './attendance'
import { billableKeyed, countsKind, paidThrough, payerBatch, payerKey, payRule, studentCycles, type DuesInput, type Payment, type UnpaidLesson } from './dues'
import { addDays, membersOn, occurrencesOn, type Group } from './schedule'
import type { Student } from './student'

/*
 * The account. A student's «month» is a package of lessons (4 weeks of their weekly lessons, or a number set
 * by hand): it can take any calendar days, and is owed once it is done. Money from a payer (an academy, or a
 * private student's family) pays its oldest months first. Everything is in جنيه.
 *
 * Payments recorded before this account (no `ledger` mark) are not counted again: what they paid is folded
 * into each student's starting point and the payer's opening money, proposed from the old records until the
 * teacher checks them once.
 */

export const BASE_CURRENCY = 'جنيه'
const r2 = (x: number) => Math.round(x * 100) / 100

export type LedgerInput = DuesInput & { payments: Payment[]; today: string }

export const isOldPayment = (p: Payment) => !p.ledger

function academyOf(s: Pick<Student, 'academyId'>, academies: Academy[]): Academy | undefined {
  return s.academyId ? academies.find((a) => a.id === s.academyId) : undefined
}

/** How many جنيه one unit of the student's payer currency is; undefined = not known yet. */
export function fxOf(s: Pick<Student, 'academyId'>, academies: Academy[]): number | undefined {
  const a = academyOf(s, academies)
  if (!a || !a.currency || a.currency === BASE_CURRENCY) return 1
  return a.fx
}

/** Lessons in the student's month when it starts on `date`: their weekly lessons then × 4, or the number set by hand. */
export function sizeAt(s: Student, groups: Group[], date: string): number {
  if (s.cycleLessons && s.cycleLessons > 0) return s.cycleLessons
  const mine = groups.filter((g) => !g.trial && g.studentIds.includes(s.id))
  const weekly = (list: Group[]) => list.reduce((n, g) => n + g.slots.length, 0)
  const then = mine.filter((g) => g.startDate <= date && (!g.endDate || g.endDate >= date) && (!g.archived || !!g.endDate))
  const n = weekly(then) || weekly(mine.filter((g) => !g.archived)) || weekly(mine)
  return n * 4
}

function priceOf(s: Student, academies: Academy[], n: number, minutes: number, size: number, whole: boolean): number {
  if (n <= 0) return 0
  const { mode, rate } = payRule(s, academies)
  const k = fxOf(s, academies) ?? 1
  if (mode === 'session') return r2(n * rate * k)
  if (mode === 'hour') return r2((minutes / 60) * rate * k)
  return r2(rate * k * (whole || size <= 0 ? 1 : Math.min(1, n / size)))
}

/** What one lesson of the student is worth, in جنيه. */
export function lessonValue(s: Student, academies: Academy[], minutes: number, size: number): number {
  const { mode, rate } = payRule(s, academies)
  const k = fxOf(s, academies) ?? 1
  if (mode === 'session') return rate * k
  if (mode === 'hour') return (minutes / 60) * rate * k
  return size > 0 ? (rate * k) / size : 0
}

/** Where the student's account starts: the first lesson it counts, and money already paid toward that month. */
export type Start = { key?: string; paid: number; proposed: boolean }

/** Proposed from the old records: the month holding the first lesson not paid for, less what of it was paid. */
export function proposedStart(s: Student, input: LedgerInput): Start {
  const through = paidThrough(s, input.academies, input.payments.filter(isOldPayment))
  const cycles = studentCycles(s, input)
  const all = cycles.flatMap((c) => c.items)
  const first = all.find((l) => !through || l.key > through)
  if (!first) {
    const last = all.at(-1)
    const key = [through, last && `${last.key}~`, input.cyclesFrom && `${input.cyclesFrom}|`].filter((k): k is string => !!k).sort().at(-1)
    return { key, paid: 0, proposed: true }
  }
  const c = cycles.find((x) => x.items.some((l) => l.key === first.key))!
  const before = c.items.filter((l) => l.key < first.key)
  const n = before.reduce((a, l) => a + l.lessons, 0)
  const minutes = before.reduce((a, l) => a + l.minutes, 0)
  const size = sizeAt(s, input.groups, c.items[0].date)
  return { key: c.items[0].key, paid: priceOf(s, input.academies, n, minutes, size, false), proposed: true }
}

/** Before «ابدأ حسابه» the student is frozen: all their lessons count as settled. */
const FROZEN = '\uffff'

/** Where the student's account starts: the «ابدأ حسابه» day; until it is pressed, nothing of theirs is counted. */
export function startOf(s: Student): Start {
  if (s.ledgerFresh) return { key: `${s.ledgerFresh}|`, paid: 0, proposed: false }
  return { key: FROZEN, paid: 0, proposed: false }
}

/** A student's month. */
export type Pkg = {
  id: string
  studentId: string
  name: string
  payer: string
  items: UnpaidLesson[]
  n: number
  minutes: number
  /** Dates of its first and last lesson. */
  start: string
  end: string
  size: number
  complete: boolean
  /** Closed by hand before its number of lessons. */
  cut: boolean
  price: number
  /** What the whole month comes to (for a month still running). */
  full: number
  /** Settled before the account started. */
  before: boolean
  paid: number
}

export const finished = (p: Pkg) => p.complete || p.cut

/** The student's months, oldest first; the last one may still be running. */
export function studentPackages(s: Student, input: LedgerInput, start: Start = startOf(s)): Pkg[] {
  const from = input.cyclesFrom
  const cuts = [...(s.cycleCuts ?? [])].sort()
  const moved = s.cycleStarts ?? {}
  const out: Pkg[] = []
  let cur: Pkg | undefined
  let ci = 0
  const close = (cut = false) => {
    if (cur) {
      if (cut) cur.cut = true
      out.push(cur)
    }
    cur = undefined
  }
  for (const l of billableKeyed(s, input.sessions, input.groups)) {
    const before = (!!from && l.date < from) || (!!start.key && l.key < start.key)
    for (; ci < cuts.length && cuts[ci] < l.key; ci++) close(true)
    if (moved[l.key]) close(true)
    if (cur && cur.before !== before) close()
    if (!cur) {
      cur = {
        id: `${s.id}|${l.key}`,
        studentId: s.id,
        name: s.name,
        payer: payerKey(s),
        items: [],
        n: 0,
        minutes: 0,
        start: l.date,
        end: l.date,
        size: sizeAt(s, input.groups, l.date),
        complete: false,
        cut: false,
        price: 0,
        full: 0,
        before,
        paid: 0,
      }
    }
    cur.items.push(l)
    cur.n += l.lessons
    cur.minutes += l.minutes
    cur.end = l.date
    if (cur.size > 0 && cur.n >= cur.size) {
      cur.complete = true
      close()
    }
  }
  if (cur && ci < cuts.length) cur.cut = true
  close()
  for (const p of out) {
    p.price = priceOf(s, input.academies, p.n, p.minutes, p.size, p.complete)
    const per = p.n ? p.minutes / p.n : 0
    p.full = finished(p) || p.size <= 0 ? p.price : priceOf(s, input.academies, p.size, per * p.size, p.size, true)
  }
  return out
}

export type PayerInfo = { key: string; name: string; kind: 'academy' | 'private'; academy?: Academy; student?: Student }

export function payerInfo(key: string, input: Pick<DuesInput, 'academies' | 'students'>): PayerInfo | undefined {
  const academy = input.academies.find((a) => a.id === key)
  if (academy) return { key, name: academy.name, kind: 'academy', academy }
  const student = input.students.find((s) => `student:${s.id}` === key)
  if (student) return { key, name: student.name, kind: 'private', student }
  return undefined
}

/** Money the payer had with the teacher (+) or owed (−) when the account started. */
export function openingOf(key: string, input: LedgerInput): { amount: number; proposed: boolean } {
  const p = payerInfo(key, input)
  const stored = p?.academy?.ledgerOpening ?? p?.student?.ledgerOpening
  if (stored !== undefined) return { amount: stored, proposed: false }
  const credit = payerBatch(key, input, input.payments.filter(isOldPayment)).credit
  const a = p?.academy
  const k = !a || a.currency === BASE_CURRENCY ? 1 : (a.fx ?? 1)
  return { amount: r2(credit * k), proposed: true }
}

export type PayerLedger = PayerInfo & {
  students: Student[]
  /** Months counted in the account, oldest first, with what is paid of each. */
  packages: Pkg[]
  /** Months settled before the account started. */
  history: Pkg[]
  /** Finished months not fully paid, oldest first. */
  due: Pkg[]
  /** Months still running. */
  running: Pkg[]
  opening: number
  /** Of a debt from before the account, what is still owed. */
  debtLeft: number
  /** Money left after paying every month (paid ahead). */
  credit: number
  /** Owed now: finished months not paid, and any old debt. */
  owed: number
  payments: Payment[]
  /** Its currency is not جنيه and its value in جنيه is not set yet. */
  needsFx: boolean
  reviewed: boolean
  /** The day the account starts: its first student's «ابدأ حسابه»; before it, frozen at zero. */
  fresh?: string
}

export function payerLedger(key: string, input: LedgerInput): PayerLedger | undefined {
  const info = payerInfo(key, input)
  if (!info) return undefined
  const students = input.students.filter((s) => payerKey(s) === key)
  const history: Pkg[] = []
  const live: Pkg[] = []
  let pool = 0
  for (const s of students) {
    const start = startOf(s)
    const mine = studentPackages(s, input, start)
    for (const p of mine) (p.before ? history : live).push(p)
    for (const p of mine) if (p.before) p.paid = p.price
    const first = mine.find((p) => !p.before)
    if (first && start.paid > 0) {
      first.paid = Math.min(first.full, start.paid)
      pool += start.paid - first.paid
    } else pool += start.paid
  }
  // Frozen until its first student is started: money from before that day is not counted.
  const fresh = students.map((s) => s.ledgerFresh).filter((d): d is string => !!d).sort()[0]
  const opening = 0
  const payments = fresh ? input.payments.filter((p) => p.payerKey === key && p.date >= fresh).sort((a, b) => a.date.localeCompare(b.date)) : []
  pool += Math.max(0, opening) + payments.reduce((a, p) => a + p.amount, 0)
  const debt = Math.max(0, -opening)
  const debtPaid = Math.min(pool, debt)
  pool -= debtPaid
  const byEnd = (a: Pkg, b: Pkg) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'ar')
  const done = live.filter(finished).sort(byEnd)
  const running = live.filter((p) => !finished(p)).sort((a, b) => a.start.localeCompare(b.start))
  for (const p of done) {
    const take = Math.min(pool, Math.max(0, p.price - p.paid))
    p.paid = r2(p.paid + take)
    pool -= take
  }
  for (const p of running) {
    const take = Math.min(pool, Math.max(0, p.full - p.paid))
    p.paid = r2(p.paid + take)
    pool -= take
  }
  const due = done.filter((p) => p.paid < p.price - 0.5)
  const debtLeft = r2(debt - debtPaid)
  const a = info.academy
  return {
    ...info,
    students,
    packages: [...done, ...running],
    history,
    due,
    running,
    opening,
    debtLeft,
    credit: r2(pool),
    owed: r2(debtLeft + due.reduce((n, p) => n + p.price - p.paid, 0)),
    payments,
    needsFx: !!a && !!a.currency && a.currency !== BASE_CURRENCY && !a.fx,
    reviewed: true,
    fresh,
  }
}


/** Every payer: academies, and each private student (their family). */
export function payerKeys(input: Pick<DuesInput, 'academies' | 'students'>): string[] {
  return [...input.academies.map((a) => a.id), ...input.students.filter((s) => !s.academyId).map(payerKey)]
}

export function allLedgers(input: LedgerInput): PayerLedger[] {
  return payerKeys(input)
    .map((k) => payerLedger(k, input))
    .filter((l): l is PayerLedger => !!l)
}

/** What a new amount from the payer would pay, oldest first. */
export function coverage(l: PayerLedger, amount: number): { pkg?: Pkg; debt?: number; take: number }[] {
  const out: { pkg?: Pkg; debt?: number; take: number }[] = []
  let left = amount
  if (l.debtLeft > 0 && left > 0) {
    const take = Math.min(left, l.debtLeft)
    out.push({ debt: l.debtLeft, take })
    left -= take
  }
  for (const p of l.packages) {
    if (left <= 0) break
    const owe = (finished(p) ? p.price : p.full) - p.paid
    if (owe <= 0.5) continue
    const take = Math.min(left, owe)
    out.push({ pkg: p, take: r2(take) })
    left -= take
  }
  if (left > 0.5) out.push({ take: r2(left) })
  return out
}

/** One lesson of one student in a calendar month. */
export type MonthLine = { studentId: string; name: string; payer: string; groupId: string; date: string; time: string; minutes: number; value: number }

export type MonthAccount = {
  done: MonthLine[]
  /** Past lessons with no attendance yet. */
  unrecorded: MonthLine[]
  upcoming: MonthLine[]
  /** Cancelled and not made up. */
  cancelled: MonthLine[]
  /** Recorded as not counted (excused, or marked so). */
  absent: MonthLine[]
}

export const sumValue = (l: MonthLine[]) => r2(l.reduce((a, x) => a + x.value, 0))

/** The student is in the account on that day: started («ابدأ حسابه») on it or before. */
const counted = (s: Student, date: string) => !!s.ledgerFresh && date >= s.ledgerFresh

/** The calendar month's lessons and what they are worth: done, not recorded, still to come, and the shortfall. */
export function monthAccount(input: LedgerInput & { month: string; nowTime: string }): MonthAccount {
  const { month, today, nowTime, groups, sessions, students, academies } = input
  const out: MonthAccount = { done: [], unrecorded: [], upcoming: [], cancelled: [], absent: [] }
  const byId = new Map(students.map((s) => [s.id, s]))
  const line = (s: Student, groupId: string, date: string, time: string, minutes: number): MonthLine => ({
    studentId: s.id,
    name: s.name,
    payer: payerKey(s),
    groupId,
    date,
    time,
    minutes,
    value: lessonValue(s, academies, minutes, sizeAt(s, groups, date)),
  })
  for (const x of sessions) {
    if (!x.date.startsWith(month)) continue
    const g = groups.find((y) => y.id === x.groupId)
    if (!countsKind(x.kind, g)) continue
    const minutes = x.actualDurationMin ?? g?.durationMin ?? 0
    for (const [id, a] of Object.entries(x.attendance)) {
      const s = byId.get(id)
      if (!s || s.deletedAt || !counted(s, x.date)) continue
      ;(a.billable ? out.done : out.absent).push(line(s, x.groupId, x.date, x.time, minutes))
    }
  }
  const recorded = new Set(sessions.map((x) => x.id))
  const madeUp = new Set<string>()
  const days: string[] = []
  for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) days.push(d)
  const occ = days.flatMap((d) => occurrencesOn(groups, d))
  for (const o of occ) if (o.makeupFor) madeUp.add(`${o.groupId}_${o.makeupFor}`)
  for (const x of sessions) if (x.makeupFor) madeUp.add(`${x.groupId}_${x.makeupFor}`)
  for (const o of occ) {
    if (recorded.has(sessionId(o.groupId, o.date))) continue
    const g = groups.find((y) => y.id === o.groupId)
    if (!g || !countsKind(o.kind, g)) continue
    for (const id of membersOn(g, o.date)) {
      const s = byId.get(id)
      if (!s || s.deletedAt || s.status === 'left' || !counted(s, o.date)) continue
      const l = line(s, o.groupId, o.date, o.time, o.durationMin)
      if (o.cancelledBy) {
        if (!madeUp.has(`${o.groupId}_${o.date}`)) out.cancelled.push(l)
      } else if (o.date < today || (o.date === today && o.time <= nowTime)) out.unrecorded.push(l)
      else if (s.status === 'active') out.upcoming.push(l)
    }
  }
  const order = (a: MonthLine, b: MonthLine) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
  for (const k of Object.keys(out) as (keyof MonthAccount)[]) out[k].sort(order)
  return out
}

/** What a payment was worth in جنيه (old ones may be in the academy's currency). */
export function paymentValue(p: Payment, academies: Academy[]): number {
  if (!p.currency || p.currency === BASE_CURRENCY) return p.amount
  const a = academies.find((x) => x.id === p.payerKey)
  return r2(p.amount * (a?.currency === p.currency ? (a.fx ?? 1) : 1))
}

export type PastMonth = { month: string; earned: number; received: number; packages: Pkg[]; payments: Payment[] }

/** Per calendar month: the students' months that finished in it (earned) and the money that came in (received). */
export function pastMonths(ledgers: PayerLedger[], input: LedgerInput, months: string[]): PastMonth[] {
  const pk = ledgers.flatMap((l) => l.packages).filter(finished)
  const pays = ledgers.flatMap((l) => l.payments)
  return months.map((month) => {
    const packages = pk.filter((p) => p.end.startsWith(month)).sort((a, b) => a.end.localeCompare(b.end))
    const payments = pays.filter((p) => p.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date))
    return {
      month,
      earned: r2(packages.reduce((a, p) => a + p.price, 0)),
      received: r2(payments.reduce((a, p) => a + paymentValue(p, input.academies), 0)),
      packages,
      payments,
    }
  })
}

export type SheetStatus = 'paid' | 'part' | 'due' | 'running' | 'ahead' | 'before'
export function sheetStatus(p: Pkg): SheetStatus {
  if (p.before) return 'before'
  // A month still running that money already went to (paid ahead).
  if (!finished(p)) return p.paid > 0.5 ? 'ahead' : 'running'
  if (p.paid >= p.price - 0.5) return 'paid'
  return p.paid > 0.5 ? 'part' : 'due'
}

/** The month a recorded lesson of the student is counted in, if it is paid (to warn before changing it). */
export function paidMonthOf(ledgers: PayerLedger[], sessionId: string, studentId: string): { pkg: Pkg; payer: string } | undefined {
  for (const l of ledgers)
    for (const pkg of [...l.history, ...l.packages]) {
      if (pkg.studentId !== studentId) continue
      if (!pkg.items.some((it) => it.key.endsWith(`|${sessionId}`))) continue
      const st = sheetStatus(pkg)
      return st === 'paid' || st === 'part' || st === 'before' || st === 'ahead' ? { pkg, payer: l.name } : undefined
    }
  return undefined
}
