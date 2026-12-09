import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { parentMessage } from './message'
import type { Mistake } from './notes'
import { BUILTIN_NOTES, lessonFocusSummary, markOf, noteKinds, noteText, surahFocus, wordMarks } from './tajweed'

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
const kinds = noteKinds(undefined)
const GHUNNA = 'غنة بمقدار حركتين'

describe('note colours', () => {
  it('colours a mistake by its ready note; a typed note or none stays a plain mistake', () => {
    expect(markOf({ note: GHUNNA }, kinds)?.color).toBe('#1f9d55')
    expect(markOf({ note: 'إدغام' }, kinds)?.color).toBe('#2563eb')
    expect(markOf({ note: 'كلام تاني' }, kinds)).toBeUndefined()
    expect(markOf({}, kinds)).toBeUndefined()
    // Older brush marks keep their colour.
    expect(markOf({ rule: 'qalqala' }, kinds)?.text).toBe('قلقلة')
  })

  it("puts the teacher's own notes first, and their colour wins", () => {
    const list = noteKinds([
      { text: 'الوقف هنا', color: '#000000' },
      { text: 'إدغام', color: '#ff0000' },
    ])
    expect(list.slice(0, 2).map((k) => k.text)).toEqual(['الوقف هنا', 'إدغام'])
    expect(list).toHaveLength(BUILTIN_NOTES.length + 1)
    expect(markOf({ note: 'إدغام' }, list)?.color).toBe('#ff0000')
  })

  it('keeps the latest note on each word, until cleared', () => {
    const list = [
      ses('a', '2026-11-01', [
        { s: 78, a: 1, w: 0, type: 'hifz', note: GHUNNA },
        { s: 78, a: 2, w: 1, type: 'hifz', note: 'قلقلة' },
      ]),
      ses('b', '2026-11-08', [
        { s: 78, a: 1, w: 0, type: 'hifz', note: 'إدغام' },
        { s: 78, a: 3, w: 0, type: 'hifz' },
      ]),
    ]
    const m = wordMarks(list, 's1', kinds, undefined, { '78:2:1': '2026-11-05' })
    expect([...m].map(([k, v]) => [k, v.text])).toEqual([['78:1:0', 'إدغام']])
    expect(wordMarks(list, 's1', kinds, 'b').get('78:1:0')?.text).toBe(GHUNNA)
  })

  it('gathers a surah by note, most places first', () => {
    const g = kinds.find((k) => k.text === GHUNNA)!
    const d = kinds.find((k) => k.text === 'إدغام')!
    const marks = new Map([
      ['78:5:1', g],
      ['78:2:0', g],
      ['78:3:2', d],
      ['1:1:0', d],
    ])
    expect(surahFocus(marks, 78)).toEqual([
      {
        kind: g,
        places: [
          { a: 2, w: 0 },
          { a: 5, w: 1 },
        ],
      },
      { kind: d, places: [{ a: 3, w: 2 }] },
    ])
  })

  it('writes the note, and sums up the lesson in the message', () => {
    expect(noteText({ note: 'بالكسر' })).toBe('ملاحظة: بالكسر')
    const mistakes: Mistake[] = [
      { s: 78, a: 4, w: 0, type: 'hifz', note: 'إدغام' },
      { s: 78, a: 1, w: 0, type: 'hifz', note: GHUNNA },
      { s: 78, a: 2, w: 0, type: 'hifz', note: GHUNNA },
      { s: 78, a: 3, w: 0, type: 'hifz' },
    ]
    expect(lessonFocusSummary(mistakes, kinds)).toEqual([
      {
        s: 78,
        notes: [
          { text: GHUNNA, count: 2 },
          { text: 'إدغام', count: 1 },
        ],
      },
    ])
    const text = parentMessage({ name: 'يوسف', dateText: 'اليوم', status: 'p', note: { mistakes } })
    expect(text).toContain(`١. آية ١ ← ملاحظة: ${GHUNNA}`)
    expect(text).toContain(`🎯 لما تراجع سورة النبأ ركّز على: ${GHUNNA} (موضعين)، إدغام (موضع واحد)`)
  })
})
