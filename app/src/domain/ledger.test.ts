import { describe, expect, it } from 'vitest'
import type { Academy } from './academy'
import type { Session } from './attendance'
import type { Payment } from './dues'
import { coverage, monthAccount, pastMonths, payerLedger, studentPackages, sumValue, type LedgerInput } from './ledger'
import { addDays, type Group } from './schedule'
import type { Student } from './student'

const nour: Academy = { id: 'a1', name: 'النور', currency: 'جنيه', payMode: 'hour', rate: 60, archived: false }

const stu = (id: string, over: Partial<Student> = {}): Student => ({ id, name: id, academyId: 'a1', status: 'active', createdAt: 1, ...over })

// Wednesdays and Saturdays: 8 lessons a month.
const group = (id: string, studentIds: string[], over: Partial<Group> = {}): Group => ({
  id,
  studentIds,
  startDate: '2026-09-01',
  slots: [
    { weekday: 3, time: '17:00' },
    { weekday: 6, time: '17:00' },
  ],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})

const P = { status: 'p' as const, billable: true }
const E = { status: 'e' as const, billable: false }

/** A session on each Wednesday and Saturday from `from` to `to`. */
function lessons(groupId: string, ids: string[], from: string, to: string, att: Session['attendance'][string] = P): Session[] {
  const out: Session[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    if (wd !== 3 && wd !== 6) continue
    out.push({ id: `${groupId}_${d}`, groupId, date: d, time: '17:00', kind: 'regular', attendance: Object.fromEntries(ids.map((i) => [i, att])), updatedAt: 1 })
  }
  return out
}

const pay = (amount: number, date: string, over: Partial<Payment> = {}): Payment => ({ id: `p${date}${amount}`, payerKey: 'a1', amount, currency: 'جنيه', date, ledger: true, ...over })

const base = (over: Partial<LedgerInput> = {}): LedgerInput => ({
  students: [stu('s1', { ledgerStart: '' })],
  academies: [nour],
  groups: [group('g1', ['s1'])],
  sessions: lessons('g1', ['s1'], '2026-10-01', '2026-11-30'),
  payments: [],
  baseCurrency: 'جنيه',
  today: '2026-12-01',
  ...over,
})

describe('studentPackages', () => {
  it('makes months of 8 lessons, over any calendar days', () => {
    const input = base({ sessions: lessons('g1', ['s1'], '2026-10-03', '2026-11-30') })
    const p = studentPackages(input.students[0], input)
    expect(p.map((x) => [x.start, x.end, x.n, x.complete])).toEqual([
      ['2026-10-03', '2026-10-28', 8, true],
      ['2026-10-31', '2026-11-25', 8, true],
      ['2026-11-28', '2026-11-28', 1, false],
    ])
    // 8 lessons × half an hour × 60 = 240
    expect(p[0].price).toBe(240)
    expect(p[2].full).toBe(240)
  })

  it('keeps the old size for a month that started before the schedule changed', () => {
    const g1 = group('g1', ['s1'], { endDate: '2026-10-31' })
    const g2 = group('g2', ['s1'], { startDate: '2026-11-01', slots: [...g1.slots, { weekday: 1, time: '17:00' }] })
    const input = base({ groups: [g1, g2], sessions: lessons('g1', ['s1'], '2026-10-24', '2026-10-31') })
    expect(studentPackages(input.students[0], input)[0].size).toBe(8)
    const later = base({ groups: [g1, g2], sessions: lessons('g2', ['s1'], '2026-11-04', '2026-11-30') })
    expect(studentPackages(later.students[0], later)[0].size).toBe(12)
  })

  it('a month closed by hand is charged for its lessons', () => {
    const s = stu('s1', { ledgerStart: '', payMode: 'month', rate: 200 })
    const input = base({ students: [s], sessions: lessons('g1', ['s1'], '2026-11-04', '2026-11-07') })
    const last = studentPackages(s, input)[0].items.at(-1)!.key
    const cut = { ...s, cycleCuts: [last] }
    const p = studentPackages(cut, { ...input, students: [cut] })[0]
    expect([p.n, p.cut, p.price]).toEqual([2, true, 50])
  })
})

describe('payerLedger', () => {
  it('pays the oldest months first; a part payment is left owing, the rest is paid ahead', () => {
    const input = base({ payments: [pay(300, '2026-11-20')] })
    const l = payerLedger('a1', input)!
    expect(l.due.map((p) => [p.start, p.paid])).toEqual([['2026-10-31', 60]])
    expect(l.owed).toBe(180)
    const more = payerLedger('a1', base({ payments: [pay(300, '2026-11-20'), pay(500, '2026-12-01')] }))!
    expect(more.owed).toBe(0)
    // 800 − 480 for two months = 320: the running month (240) is paid ahead, 80 is left.
    expect(more.running[0].paid).toBe(240)
    expect(more.credit).toBe(80)
  })

  it('shares an academy payment across its students, oldest month first', () => {
    const input = base({
      students: [stu('s1', { ledgerStart: '' }), stu('s2', { ledgerStart: '' })],
      groups: [group('g1', ['s1']), group('g2', ['s2'])],
      sessions: [...lessons('g1', ['s1'], '2026-10-01', '2026-10-31'), ...lessons('g2', ['s2'], '2026-10-10', '2026-11-11')],
      payments: [pay(240, '2026-11-15')],
    })
    const l = payerLedger('a1', input)!
    expect(l.due.map((p) => p.studentId)).toEqual(['s2'])
  })

  it('without a check, starts after what the old payments settled', () => {
    const s = stu('s1')
    const ses = lessons('g1', ['s1'], '2026-10-01', '2026-11-30')
    const lastOct = ses.filter((x) => x.date <= '2026-10-28').at(-1)!
    const old: Payment = { id: 'o', payerKey: 'a1', amount: 240, currency: 'جنيه', date: '2026-10-29', settled: { s1: `${lastOct.date}|${lastOct.time}|${lastOct.id}` } }
    const l = payerLedger('a1', base({ students: [s], sessions: ses, payments: [old] }))!
    expect(l.history.length).toBe(1)
    expect(l.due.length).toBe(1)
    expect(l.owed).toBe(240)
  })

  it('an opening debt is paid before the months', () => {
    const input = base({ academies: [{ ...nour, ledgerOpening: -100 }], sessions: lessons('g1', ['s1'], '2026-11-04', '2026-11-28'), payments: [pay(150, '2026-11-30')] })
    const l = payerLedger('a1', input)!
    expect(l.debtLeft).toBe(0)
    expect(l.due[0].paid).toBe(50)
    expect(coverage(l, 200).map((x) => x.take)).toEqual([190, 10])
  })
})

describe('monthAccount', () => {
  it('sorts the month into done, not recorded, coming and shortfall', () => {
    const g = group('g1', ['s1'], { exceptions: { '2026-12-12': { type: 'cancel', by: 'teacher' } } })
    const input = base({
      groups: [g],
      sessions: [...lessons('g1', ['s1'], '2026-12-01', '2026-12-05'), ...lessons('g1', ['s1'], '2026-12-09', '2026-12-09', E)],
      today: '2026-12-20',
    })
    const m = monthAccount({ ...input, month: '2026-12', nowTime: '12:00' })
    expect([m.done.length, m.absent.length, m.cancelled.length, m.unrecorded.length, m.upcoming.length]).toEqual([2, 1, 1, 2, 3])
    expect(sumValue(m.done)).toBe(60)
  })
})

describe('pastMonths', () => {
  it('counts a month as earned in the calendar month it finished', () => {
    const input = base({ payments: [pay(240, '2026-11-02')] })
    const l = payerLedger('a1', input)!
    const [oct, nov] = pastMonths([l], input, ['2026-10', '2026-11'])
    expect([oct.earned, oct.received]).toEqual([240, 0])
    expect([nov.earned, nov.received]).toEqual([240, 240])
  })
})
