import { describe, expect, it } from 'vitest'
import type { Academy } from './academy'
import type { Session } from './attendance'
import type { Payment } from './dues'
import { monthAccount, payerLedger, studentPackages, type LedgerInput } from './ledger'
import { addDays, type Group } from './schedule'
import type { Student } from './student'

const nour: Academy = { id: 'a1', name: 'النور', currency: 'جنيه', payMode: 'hour', rate: 60, archived: false }
const stu = (id: string, over: Partial<Student> = {}): Student => ({ id, name: id, academyId: 'a1', status: 'active', createdAt: 1, ...over })
const group = (id: string, studentIds: string[]): Group => ({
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
})
function lessons(groupId: string, ids: string[], from: string, to: string): Session[] {
  const out: Session[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    if (wd !== 3 && wd !== 6) continue
    out.push({ id: `${groupId}_${d}`, groupId, date: d, time: '17:00', kind: 'regular', attendance: Object.fromEntries(ids.map((i) => [i, { status: 'p' as const, billable: true }])), updatedAt: 1 })
  }
  return out
}
const pay = (amount: number, date: string): Payment => ({ id: `p${date}`, payerKey: 'a1', amount, currency: 'جنيه', date, ledger: true })

const input = (students: Student[], payments: Payment[] = []): LedgerInput => ({
  students,
  academies: [{ ...nour, ledgerOpening: 500, ledgerReviewed: false }],
  groups: [group('g1', ['s1']), group('g2', ['s2'])],
  sessions: [...lessons('g1', ['s1'], '2026-10-01', '2026-12-23'), ...lessons('g2', ['s2'], '2026-10-01', '2026-12-23')],
  payments,
  baseCurrency: 'جنيه',
  today: '2026-12-24',
})

describe('«ابدأ حسابه»', () => {
  it('counts the student from the day on; all before is settled', () => {
    const i = input([stu('s1', { ledgerFresh: '2026-12-05' })])
    const p = studentPackages(i.students[0], i)
    const live = p.filter((x) => !x.before)
    expect(live[0].start).toBe('2026-12-05')
    // Dec 5, 9, 12, 16, 19, 23
    expect(live.reduce((n, x) => n + x.n, 0)).toBe(6)
    expect(live[0].paid).toBe(0)
    expect(p.filter((x) => x.before).every((x) => x.end < '2026-12-05')).toBe(true)
  })

  it('a student not started counts for nothing: no months, no money, no lessons this month', () => {
    const i = input([stu('s1'), stu('s2')], [pay(300, '2026-11-20')])
    const l = payerLedger('a1', i)!
    expect(l.packages).toHaveLength(0)
    expect(l.payments).toHaveLength(0)
    expect(l.owed).toBe(0)
    expect(l.credit).toBe(0)
    const m = monthAccount({ ...i, month: '2026-12', nowTime: '20:00' })
    expect(m.done.length + m.unrecorded.length + m.upcoming.length).toBe(0)
  })

  it('from the first start, money before it is out, and the students not started stay out', () => {
    const i = input([stu('s1', { ledgerFresh: '2026-12-05' }), stu('s2')], [pay(300, '2026-11-20'), pay(100, '2026-12-20')])
    const l = payerLedger('a1', i)!
    expect(l.fresh).toBe('2026-12-05')
    expect(l.opening).toBe(0)
    expect(l.payments.map((p) => p.date)).toEqual(['2026-12-20'])
    expect(l.packages.every((p) => p.studentId === 's1')).toBe(true)
    // 6 lessons of s1 from Dec 5 (half an hour × 60 = 30 each), still running; the 100 goes to it ahead.
    expect(l.running[0].n).toBe(6)
    expect(l.running[0].paid).toBe(100)
    expect(l.owed).toBe(0)
    const m = monthAccount({ ...i, month: '2026-12', nowTime: '20:00' })
    expect(new Set(m.done.map((x) => x.studentId))).toEqual(new Set(['s1']))
    expect(m.done.every((x) => x.date >= '2026-12-05')).toBe(true)
  })

  it('closes the student month when its lessons are done, apart from the calendar month', () => {
    const i = input([stu('s1', { ledgerFresh: '2026-11-21' })])
    const p = payerLedger('a1', { ...i, today: '2026-12-24' })!.packages
    // Nov 21 → Dec 16 is 8 lessons; Dec 19 starts the next month.
    expect(p.map((x) => [x.start, x.end, x.n, x.complete])).toEqual([
      ['2026-11-21', '2026-12-16', 8, true],
      ['2026-12-19', '2026-12-23', 2, false],
    ])
  })
})
