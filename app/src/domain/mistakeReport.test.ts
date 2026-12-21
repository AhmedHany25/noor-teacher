import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { mistakeReport, reportMessage } from './mistakeReport'
import { reviewDue, type LessonNote } from './notes'

const lesson = (date: string, note: LessonNote = {}, status: 'p' | 'a' = 'p'): Session => ({
  id: date,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { s1: { status, billable: true } },
  notes: { s1: note },
  updatedAt: 1,
})
const m = (s: number, a: number, w: number, w2?: number) => ({ s, a, w, type: 'hifz' as const, ...(w2 ? { w2 } : {}) })

describe('what is left to review', () => {
  const p = { s: 54, from: 9, to: 12 }
  it('stays from lesson to lesson until it is ticked off', () => {
    const asked = lesson('2026-12-01', { reviewSurahs: [78], reviewPassages: [p] })
    expect(reviewDue([asked, lesson('2026-12-05')], 's1', '2026-12-08').map((x) => x.key)).toEqual(['54:9-12', '78'])
    expect(reviewDue([asked], 's1', '2026-12-01')).toEqual([])
    expect(reviewDue([lesson('2026-12-05', { reviewDone: ['78'] }), asked], 's1', '2026-12-08').map((x) => x.key)).toEqual(['54:9-12'])
  })
  it('comes back when a later lesson asks again', () => {
    const list = [lesson('2026-12-01', { reviewPassages: [p] }), lesson('2026-12-05', { reviewDone: ['54:9-12'] }), lesson('2026-12-09', { reviewPassages: [p] })]
    expect(reviewDue(list, 's1', '2026-12-12')).toMatchObject([{ key: '54:9-12', since: '2026-12-09' }])
  })
})

describe('mistakes of a period', () => {
  const list = [
    lesson('2026-12-01', { mistakes: [m(112, 1, 2)] }),
    lesson('2026-12-05', { mistakes: [m(112, 1, 1, 2), m(114, 1, 0)] }),
    lesson('2026-12-09', { mistakes: [m(112, 1, 2)], reviewSurahs: [112] }),
    lesson('2026-12-10', {}, 'a'),
    lesson('2026-12-20', { mistakes: [m(113, 1, 0)] }),
  ]
  it('counts only the lessons between the two days, both included', () => {
    const r = mistakeReport(list, { id: 's1' }, '2026-12-05', '2026-12-09', [])
    expect(r).toMatchObject({ lessons: 2, mistakes: 3, repeated: [{ s: 112, a: 1, w: 2, lessons: 2 }], review: ['سورة الإخلاص كلها'] })
  })
  it('names fixed words, unless the mistake came back', () => {
    const cleared = { '114:1:0': '2026-12-09', '114:1:1': '2026-12-09', '112:1:2': '2026-12-05', '113:1:0': '2026-11-01' }
    expect(mistakeReport(list, { id: 's1', clearedWords: cleared }, '2026-12-01', '2026-12-21', []).fixed).toEqual([{ s: 114, a: 1, w: 0, w2: 1 }])
  })
  it('writes the message', () => {
    const report = mistakeReport(list, { id: 's1' }, '2026-12-01', '2026-12-09', [])
    const text = reportMessage({ name: 'يوسف', fromText: 'أول', toText: 'آخر', report, wordOf: () => 'أحد' })
    expect(text).toContain('الحصص: ٣ حصص')
    expect(text).toContain('٤ غلطات')
    expect(text).toContain('سورة الإخلاص آية ١: «أحد» (في ٣ حصص)')
    const none = reportMessage({ name: 'يوسف', fromText: 'أول', toText: 'آخر', report: mistakeReport([], { id: 's1' }, '2026-12-01', '2026-12-09', []) })
    expect(none).toContain('مفيش حصص')
  })
})
