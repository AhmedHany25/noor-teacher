import { describe, expect, it } from 'vitest'
import type { AttendanceStatus, Session } from './attendance'
import { attendanceRating, levelHistory, levelPct, levelRating, progressOf, rank } from './ratings'

const ses = (date: string, status: AttendanceStatus, mistakes = 0): Session => ({
  id: date,
  groupId: 'g',
  date,
  time: '09:00',
  kind: 'regular',
  attendance: { s1: { status, billable: true } },
  notes: mistakes ? { s1: { mistakes: Array.from({ length: mistakes }, (_, i) => ({ s: 1, a: i + 1, type: 'hifz' as const })) } } : undefined,
  updatedAt: 1,
})

describe('ratings', () => {
  const list = [ses('2026-11-02', 'p', 6), ses('2026-11-09', 'p', 2), ses('2026-11-16', 'a'), ses('2026-11-23', 'e'), ses('2026-12-07', 'p', 1), ses('2026-12-14', 'p', 0)]

  it('rates attendance over the recorded lessons of the month', () => {
    expect(attendanceRating(list, 's1', '2026-11')).toEqual({ present: 2, recorded: 4, pct: 50 })
    expect(attendanceRating(list, 's1', '2026-10')).toBeUndefined()
  })

  it('rates the level from mistakes per attended lesson', () => {
    expect(levelPct(0, 3)).toBe(100)
    expect(levelPct(8, 2)).toBe(60)
    expect(levelPct(30, 1)).toBe(0)
    expect(levelRating(list, 's1', '2026-11')).toEqual({ lessons: 2, mistakes: 8, pct: 60 })
  })

  it('follows the level from the first month to now', () => {
    expect(levelHistory(list, 's1', '2026-12').map((x) => [x.month, x.level.pct])).toEqual([
      ['2026-11', 60],
      ['2026-12', 95],
    ])
    expect(progressOf(list, 's1', '2026-12')).toEqual({ first: { month: '2026-11', pct: 60 }, last: { month: '2026-12', pct: 95 }, change: 35 })
    expect(progressOf(list, 's1', '2026-10')).toBeUndefined()
  })

  it('ranks from the top, sharing a place on a tie', () => {
    const r = rank([
      { name: 'عمر', value: 80 },
      { name: 'يوسف', value: 100 },
      { name: 'أحمد', value: 80 },
      { name: 'زياد', value: 50 },
    ])
    expect(r.map((x) => [x.place, x.name])).toEqual([
      [1, 'يوسف'],
      [2, 'أحمد'],
      [2, 'عمر'],
      [4, 'زياد'],
    ])
  })
})
