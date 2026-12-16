import { describe, expect, it } from 'vitest'
import type { Academy } from './academy'
import type { Session } from './attendance'
import { monthPlan, monthSize, payerSplit, studentCycles, unpaidLessons, type DuesInput, type Payment } from './dues'
import type { Group } from './schedule'
import type { Student } from './student'

const academy: Academy = { id: 'a1', name: 'الفرقان', currency: 'ريال', payMode: 'session', rate: 40, archived: false }
const ahmad: Student = { id: 's1', name: 'أحمد', academyId: 'a1', status: 'active', createdAt: 1 }
// Twice a week (Sunday and Wednesday): a month is 8 lessons.
const group: Group = {
  id: 'g1',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [
    { weekday: 0, time: '17:00' },
    { weekday: 3, time: '17:00' },
  ],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}
const ses = (date: string): Session => ({
  id: `g1_${date}`,
  groupId: 'g1',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { s1: { status: 'p', billable: true } },
  updatedAt: 1,
})
// Sundays and Wednesdays of November 2026, then December.
const NOV = ['2026-11-01', '2026-11-04', '2026-11-08', '2026-11-11', '2026-11-15', '2026-11-18', '2026-11-22', '2026-11-25', '2026-11-29']
const input = (sessions: Session[], student: Student = ahmad, extra: Partial<DuesInput> = {}): DuesInput => ({
  students: [student],
  academies: [academy],
  groups: [group],
  sessions,
  baseCurrency: 'جنيه',
  ...extra,
})

describe("a student's month is a number of lessons", () => {
  it('is 4 weeks of the weekly lessons, or a number set by hand', () => {
    expect(monthSize(ahmad, [group])).toBe(8)
    expect(monthSize({ ...ahmad, cycleLessons: 12 }, [group])).toBe(12)
    expect(monthSize(ahmad, [])).toBe(0)
  })

  it('closes by itself after that many lessons; the next month takes the next name', () => {
    const cycles = studentCycles(ahmad, input(NOV.map(ses)))
    expect(cycles.map((c) => [c.month, c.done, c.complete])).toEqual([
      ['2026-11', 8, true],
      ['2026-12', 1, false],
    ])
    // The ninth lesson is in November's days, but it starts December's month.
    expect(cycles[1].items[0].date).toBe('2026-11-29')
  })

  it('a late month keeps its name: lessons in the next calendar month finish it first', () => {
    const late = [...NOV.slice(0, 6), '2026-12-02', '2026-12-06', '2026-12-09'].map(ses)
    const cycles = studentCycles(ahmad, input(late))
    expect(cycles.map((c) => [c.month, c.done])).toEqual([
      ['2026-11', 8],
      ['2026-12', 1],
    ])
  })

  it('a month closed by hand ends at its last lesson, and the next one starts', () => {
    const student = { ...ahmad, cycleCuts: ['2026-11-11|17:00|g1_2026-11-11'] }
    const cycles = studentCycles(student, input(NOV.slice(0, 6).map(ses), student))
    expect(cycles.map((c) => [c.month, c.done, c.cut])).toEqual([
      ['2026-11', 4, true],
      ['2026-12', 2, false],
    ])
  })

  it('lessons moved by hand to a later month start it, whatever their dates; the old month ends before them', () => {
    // 29 November was the first lesson: by itself it would be November's month.
    const late = ['2026-11-29', '2026-12-02', '2026-12-06'].map(ses)
    expect(studentCycles(ahmad, input(late)).map((c) => c.month)).toEqual(['2026-11'])
    const moved = { ...ahmad, cycleStarts: { '2026-11-29|17:00|g1_2026-11-29': '2026-12' } }
    expect(studentCycles(moved, input(late, moved)).map((c) => [c.month, c.done])).toEqual([['2026-12', 3]])
    // Moving the last two of a month: the month keeps the rest and is closed.
    const tail = { ...ahmad, cycleStarts: { '2026-11-15|17:00|g1_2026-11-15': '2026-12' } }
    expect(studentCycles(tail, input(NOV.slice(0, 6).map(ses), tail)).map((c) => [c.month, c.done, c.cut])).toEqual([
      ['2026-11', 4, true],
      ['2026-12', 2, false],
    ])
  })

  it('a pause skips names: the month after it is named after its first lesson', () => {
    const cycles = studentCycles(ahmad, input([...NOV.slice(0, 8), '2027-03-01'].map(ses)))
    expect(cycles.map((c) => c.month)).toEqual(['2026-11', '2027-03'])
  })

  it('months started fresh from a day leave the lessons before it out', () => {
    const i = input(NOV.map(ses), ahmad, { cyclesFrom: '2026-11-15' })
    expect(studentCycles(ahmad, i).map((c) => [c.month, c.done])).toEqual([['2026-11', 5]])
    expect(unpaidLessons(ahmad, i, [])).toHaveLength(5)
  })
})

describe('the dues page splits this month from older months', () => {
  it('an older month still open or unpaid is old; this month is now', () => {
    const late = [...NOV.slice(0, 6), '2026-12-02', '2026-12-06', '2026-12-09'].map(ses)
    const split = payerSplit('a1', input(late), [], '2026-12')
    expect(split.old.lines.map((l) => [l.month, l.lessons, l.amount, l.complete])).toEqual([['2026-11', 8, 320, true]])
    expect(split.now.lines.map((l) => [l.month, l.lessons, l.amount])).toEqual([['2026-12', 1, 40]])
    expect(split.now.total).toBe(40)
  })

  it('a paid month is gone from old; one still running stays, even when paid', () => {
    const sessions = NOV.slice(0, 6).map(ses)
    const paid: Payment = { id: 'p', payerKey: 'a1', amount: 240, currency: 'ريال', date: '2026-11-20', settled: { s1: '2026-11-18|17:00|g1_2026-11-18' } }
    const split = payerSplit('a1', input(sessions), [paid], '2026-12')
    expect(split.old.lines.map((l) => [l.month, l.done, l.size, l.lessons])).toEqual([['2026-11', 6, 8, 0]])
    expect(split.old.total).toBe(0)
  })
})

describe("this month's plan", () => {
  const TODAY = '2026-12-16'
  const dec = (days: string[]) => days.map(ses)
  // December 2026: Sundays and Wednesdays are 2,6,9,13,16,20,23,27,30 (9 lessons; the month needs 8).
  it('expects the whole month, done so far, and the shortfall of cancelled lessons', () => {
    const cancelled: Group = { ...group, exceptions: { '2026-12-20': { type: 'cancel', by: 'student' } } }
    const i = { ...input(dec(['2026-12-02', '2026-12-06', '2026-12-09', '2026-12-13'])), groups: [cancelled], month: '2026-12', today: TODAY }
    const plan = monthPlan(i)
    // 4 done; 16, 23, 27, 30 still to come (20th cancelled) = 8, no shortfall.
    expect(plan.money).toEqual([{ currency: 'ريال', done: 160, expected: 320, full: 320 }])
    expect([plan.done, plan.size]).toEqual([4, 8])
    expect(plan.cancelled).toEqual({ student: 1, teacher: 0 })
  })

  it('a late month takes the first lessons, so this month falls short', () => {
    const late = dec(['2026-12-02', '2026-12-06'])
    const i = { ...input([...NOV.slice(0, 2).map(ses), ...late]), groups: [{ ...group, startDate: '2026-11-01' }], month: '2026-12', today: TODAY }
    // November's month has 4 of 8: 16, 20, 23, 27 finish it; only the 30th is left for December.
    const plan = monthPlan(i)
    expect(plan.money).toEqual([{ currency: 'ريال', done: 0, expected: 40, full: 320 }])
  })
})
