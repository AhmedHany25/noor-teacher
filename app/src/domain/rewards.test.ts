import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import type { LessonNote } from './notes'
import { badgesOf, gamesNews, levelOf, pointsOf } from './rewards'

const lesson = (date: string, st: 'p' | 'a' | 'e', note?: LessonNote): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  updatedAt: 0,
  attendance: { y1: { status: st, billable: true } },
  ...(note ? { notes: { y1: note } } : {}),
})

describe('rewards', () => {
  it('counts points from what lessons already record', () => {
    const sessions = [
      lesson('2026-11-01', 'p', {
        memorized: { from: { s: 112, a: 1 }, to: { s: 112, a: 4 } },
        homeworkStatus: 'done',
        rating: 'excellent',
        games: [{ game: 'next', title: 'x', at: 1, ok: 3, help: 1, bad: 1, surahs: [112], review: [] }],
      }),
      lesson('2026-11-08', 'a'),
    ]
    const p = pointsOf(sessions, 'y1')
    expect(p.parts).toEqual({ attendance: 5, memorized: 8, homework: 10, rating: 15, games: 7 })
    expect(p.total).toBe(45)
    expect(pointsOf(sessions, 'y1', '2026-11-02').total).toBe(0)
  })

  it('finds the level and how far the next one is', () => {
    expect(levelOf(0)).toMatchObject({ level: { name: 'مبتدئ' }, next: { name: 'مجتهد' }, left: 100, pct: 0 })
    expect(levelOf(200)).toMatchObject({ level: { name: 'مجتهد' }, left: 100, pct: 50 })
    expect(levelOf(5000)).toMatchObject({ level: { name: 'بطل الحفظ' }, pct: 100 })
  })

  it('gives badges on the lesson they were earned, and says what a game just changed', () => {
    const days = Array.from({ length: 8 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`)
    const sessions = days.map((d, i) => lesson(d, 'p', i === 7 ? { memorized: { from: { s: 112, a: 1 }, to: { s: 112, a: 4 } }, games: [{ game: 'next', title: 'x', at: 9, ok: 50, help: 0, bad: 0, surahs: [112], review: [] }] } : undefined))
    expect(badgesOf(sessions, 'y1')).toEqual([
      { id: 'first', date: '2026-11-01' },
      { id: 'streak8', date: '2026-11-08' },
      { id: 'surah', date: '2026-11-08' },
      { id: 'games50', date: '2026-11-08' },
      { id: 'sharp', date: '2026-11-08' },
    ])
    const news = gamesNews(sessions, 'y1', [9])
    expect(news.points).toBe(100)
    expect(news.level?.name).toBe('مجتهد')
    expect(news.badges.map((b) => b.id)).toEqual(['games50', 'sharp'])
  })
})
