import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { decodeRanges, encodeRanges, placesOf, weakPlaces, wholeSurah } from './gamePlaces'

describe('gamePlaces', () => {
  it('turns ayah ranges into places, without repeats, and back and forth through the address', () => {
    const r = [
      { from: { s: 78, a: 16 }, to: { s: 78, a: 18 } },
      { from: { s: 78, a: 18 }, to: { s: 78, a: 19 } },
    ]
    expect(placesOf(r)).toEqual([
      { s: 78, a: 16 },
      { s: 78, a: 17 },
      { s: 78, a: 18 },
      { s: 78, a: 19 },
    ])
    expect(placesOf([wholeSurah(112)])).toHaveLength(4)
    const code = encodeRanges(r)
    expect(code).toBe('78.16-78.18,78.18-78.19')
    expect(decodeRanges(code)).toEqual(r)
    expect(decodeRanges('999.1-999.2,78.50-78.1,x')).toEqual([])
  })

  it('lists the ayahs a student got wrong, counted once a lesson, the most repeated first', () => {
    const lesson = (id: string, date: string, mistakes: { s: number; a: number }[]): Session =>
      ({ id, date, groupId: 'g', time: '17:00', kind: 'regular', updatedAt: 0, attendance: { y1: { status: 'p' as const, billable: true } }, notes: { y1: { mistakes: mistakes.map((m) => ({ ...m, w: 1, type: 'tajweed' as const })) } } })
    const sessions = [
      lesson('1', '2026-11-01', [{ s: 78, a: 6 }, { s: 78, a: 6 }]),
      lesson('2', '2026-11-08', [{ s: 78, a: 6 }, { s: 80, a: 3 }]),
      lesson('3', '2026-11-15', [{ s: 80, a: 3 }, { s: 79, a: 1 }]),
    ]
    const weak = weakPlaces(sessions, 'y1')
    expect(weak.map((w) => [w.s, w.a, w.times])).toEqual([
      [80, 3, 2],
      [78, 6, 2],
      [79, 1, 1],
    ])
    expect(weakPlaces(sessions, 'other')).toEqual([])
  })
})
