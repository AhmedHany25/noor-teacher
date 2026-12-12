import { describe, expect, it } from 'vitest'
import { ayahPieces, type BoardAyah } from './board'
import { BOARD_LESSONS, GHUNNA, NO_GHUNNA } from './boardLessons'
import { parseQuran } from './mushaf'
import raw from '../../public/quran.txt?raw'

const quran = parseQuran(raw)
const letters = (w: string) => w.replace(/[^ء-غف-يٱ]/g, '').replace('ٱ', 'ا')
const TANWEEN = /[ً-ٍ]/

describe('ready lessons', () => {
  const pages = BOARD_LESSONS.find((l) => l.id === 'idgham')!.pages()
  const ayahs = pages.flatMap((p) => p.items).filter((i): i is BoardAyah => i.t === 'ayah')

  it('takes every shown word from the mushaf', () => {
    for (const a of ayahs) {
      const { pieces } = ayahPieces(quran, a)
      expect(pieces.length, `${a.s}:${a.a}`).toBeGreaterThan(0)
      for (const m of a.marks ?? []) expect(m.w >= (a.from ?? 0) && m.w <= (a.until ?? 999), `${a.s}:${a.a} word ${m.w}`).toBe(true)
    }
  })

  it('marks real idgham: a sakin noon or tanween at the end of a word, then a letter of يرملون', () => {
    for (const a of ayahs.filter((x) => x.marks && x.marks.length >= 2 && x.marks[0].c !== '#e11d48')) {
      const { pieces } = ayahPieces(quran, { ...a, from: undefined, until: undefined })
      const marked = new Set(a.marks!.map((m) => m.w))
      // Each marked word ending in a sakin noon or tanween, followed by a marked word: that is the idgham.
      const places = [...marked].filter((w) => marked.has(w + 1) && (letters(pieces[w].text).endsWith('ن') || TANWEEN.test(pieces[w].text)))
      expect(places.length, `${a.s}:${a.a}`).toBeGreaterThan(0)
      for (const w of places) {
        const next = letters(pieces[w + 1].text)[0]
        expect('يرملون'.includes(next), `${a.s}:${a.a} «${pieces[w + 1].text}»`).toBe(true)
        expect(a.marks!.find((m) => m.w === w)!.c, `${a.s}:${a.a}`).toBe('ينمو'.includes(next) ? GHUNNA : NO_GHUNNA)
      }
    }
  })

  it('shows the one-word exceptions (الدنيا، بنيان، صنوان، قنوان)', () => {
    const one = ayahs.filter((a) => a.from != null && a.from === a.until).map((a) => letters(ayahPieces(quran, a).pieces[0].text))
    expect(one).toEqual(['الدنيا', 'بنين', 'صنوان', 'قنوان'])
  })
})

describe('lesson templates', () => {
  it('have places to fill on every page', () => {
    for (const l of BOARD_LESSONS.filter((x) => x.kind === 'template')) {
      for (const p of l.pages())
        expect(
          p.items.some((i) => i.t === 'slot'),
          l.id,
        ).toBe(true)
    }
  })
  it('give fresh ids each time, so one board can hold a template twice', () => {
    const t = BOARD_LESSONS.find((x) => x.id === 'rule-template')!
    const ids = [...t.pages(), ...t.pages()].flatMap((p) => p.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
