import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import type { LessonNote } from './notes'
import { memoMap, suggestions } from './memoMap'

const lesson = (date: string, note: LessonNote): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { s1: { status: 'p', billable: true } },
  notes: { s1: note },
  updatedAt: 1,
})
const TODAY = '2026-12-21'
const whole = (s: number, n: number) => ({ from: { s, a: 1 }, to: { s, a: n } })
const stateOf = (m: ReturnType<typeof memoMap>, s: number) => m.find((x) => x.s === s)!.state

describe('memoMap', () => {
  it('surahs memorised in full, in part, marked by hand, weak, steady and not yet', () => {
    const sessions = [
      lesson('2026-10-01', { memorized: whole(114, 6) }), // seen long ago
      lesson('2026-12-10', { memorized: whole(113, 5), reviewed: whole(112, 4) }), // reviewed lately, no mistakes
      lesson('2026-12-15', {
        memorized: { from: { s: 78, a: 1 }, to: { s: 78, a: 10 } },
        reviewed: whole(80, 42),
        mistakes: [1, 2, 3].map((a) => ({ s: 80, a, type: 'hifz' as const })),
      }),
    ]
    const m = memoMap(sessions, 's1', TODAY, [111])
    expect(stateOf(m, 114)).toBe('known')
    expect(stateOf(m, 113)).toBe('steady')
    expect(stateOf(m, 112)).toBe('steady')
    expect(stateOf(m, 111)).toBe('known') // marked by hand, never seen in a lesson
    expect(stateOf(m, 80)).toBe('weak')
    expect(stateOf(m, 78)).toBe('learning')
    expect(stateOf(m, 79)).toBe('none')
    expect(m.find((x) => x.s === 78)!.juz).toBe(30)

    const sug = suggestions(m, TODAY)
    expect(sug[0]).toEqual({ s: 80, why: '٣ غلطات الشهر ده', to: 'near' })
    expect(sug.map((x) => x.s)).toEqual([80, 111, 114])
    expect(sug.find((x) => x.s === 114)?.why).toBe('آخر مراجعة من ٨١ يوم')
  })
})
