import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { parentMessage } from './message'
import type { Mistake } from './notes'
import { lessonRuleSummary, noteText, surahFocus, wordRules } from './tajweed'

const ses = (id: string, date: string, mistakes: Mistake[]): Session => ({
  id,
  groupId: 'g',
  date,
  time: '09:00',
  kind: 'regular',
  attendance: { s1: { status: 'p', billable: true } },
  notes: { s1: { mistakes } },
  updatedAt: 1,
})

describe('tajweed marks', () => {
  it('keeps the latest rule on each word, until cleared', () => {
    const list = [
      ses('a', '2026-11-01', [
        { s: 78, a: 1, w: 0, type: 'hifz', rule: 'ghunna' },
        { s: 78, a: 2, w: 1, type: 'hifz', rule: 'madd' },
      ]),
      ses('b', '2026-11-08', [
        { s: 78, a: 1, w: 0, type: 'hifz', rule: 'idgham' },
        { s: 78, a: 3, w: 0, type: 'hifz' },
      ]),
    ]
    const m = wordRules(list, 's1', undefined, { '78:2:1': '2026-11-05' })
    expect([...m]).toEqual([['78:1:0', 'idgham']])
    expect(wordRules(list, 's1', 'b').get('78:1:0')).toBe('ghunna')
  })

  it('gathers a surah by rule, in mushaf order', () => {
    const marks = new Map([
      ['78:5:1', 'ghunna'],
      ['78:2:0', 'ghunna'],
      ['78:3:2', 'idgham'],
      ['1:1:0', 'madd'],
    ] as const)
    expect(surahFocus(new Map(marks), 78)).toEqual([
      {
        rule: 'ghunna',
        places: [
          { a: 2, w: 0 },
          { a: 5, w: 1 },
        ],
      },
      { rule: 'idgham', places: [{ a: 3, w: 2 }] },
    ])
  })

  it('writes the rule before the note', () => {
    expect(noteText({ rule: 'ghunna', note: 'بمقدار حركتين' })).toBe('خد بالك: غنة · ملاحظة: بمقدار حركتين')
    expect(noteText({ note: 'بالكسر' })).toBe('ملاحظة: بالكسر')
    expect(noteText({})).toBeUndefined()
  })

  it('sums up the rules of a lesson in the message', () => {
    const mistakes: Mistake[] = [
      { s: 78, a: 4, w: 0, type: 'hifz', rule: 'idgham' },
      { s: 78, a: 1, w: 0, type: 'hifz', rule: 'ghunna' },
      { s: 78, a: 2, w: 0, type: 'hifz', rule: 'ghunna' },
      { s: 78, a: 3, w: 0, type: 'hifz' },
    ]
    expect(lessonRuleSummary(mistakes)).toEqual([
      {
        s: 78,
        rules: [
          { rule: 'ghunna', count: 2 },
          { rule: 'idgham', count: 1 },
        ],
      },
    ])
    const text = parentMessage({ name: 'يوسف', dateText: 'اليوم', status: 'p', note: { mistakes } })
    expect(text).toContain('١. آية ١ ← خد بالك: غنة')
    expect(text).toContain('🎯 لما تراجع سورة النبأ ركّز على: غنة (موضعين)، إدغام (موضع واحد)')
  })
})
