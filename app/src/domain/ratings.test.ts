import { describe, expect, it } from 'vitest'
import type { AttendanceStatus, Session } from './attendance'
import { attendanceRating, cumulativeLevel, gradeOf, lessonScore, levelHistory, levelRating, progressOf, rank } from './ratings'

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

  it('scores each lesson from the rating and the mistakes', () => {
    expect(lessonScore({ mistakes: [] })).toBe(100)
    expect(lessonScore({ rating: 'very_good', mistakes: Array(4).fill({ s: 1, a: 1, type: 'hifz' }) })).toBe(73) // (85 + 60) / 2
    expect(lessonScore({ rating: 'good', mistakes: Array(5).fill({ s: 1, a: 1, type: 'hifz' }) })).toBe(60) // (70 + 50) / 2
    expect(lessonScore({ mistakes: Array(12).fill({ s: 1, a: 1, type: 'hifz' }) })).toBe(0)
    // November: 40 and 80 → 60.
    expect(levelRating(list, 's1', '2026-11')).toEqual({ lessons: 2, mistakes: 8, pct: 60 })
  })

  it('averages every lesson so far, like a grade point average', () => {
    // 40, 80, 90, 100 → 77.5
    expect(cumulativeLevel(list, 's1', '2026-12')).toEqual({ lessons: 4, mistakes: 9, pct: 78 })
    expect(cumulativeLevel(list, 's1', '2026-11')?.pct).toBe(60)
    expect([95, 85, 70, 55, 30].map(gradeOf)).toEqual(['ممتاز', 'جيد جدًا', 'جيد', 'مقبول', 'ضعيف'])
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

describe('rank with more lessons first', () => {
  it('puts 4 of 4 before 1 of 1, and shares a place only when both are equal', async () => {
    const { rank } = await import('./ratings')
    const r = rank([
      { name: 'أ', value: 100, then: 1 },
      { name: 'ب', value: 100, then: 4 },
      { name: 'ج', value: 100, then: 1 },
    ])
    expect(r.map((x) => [x.name, x.place])).toEqual([
      ['ب', 1],
      ['أ', 2],
      ['ج', 2],
    ])
  })
})
