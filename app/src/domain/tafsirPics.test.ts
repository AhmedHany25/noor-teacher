import { describe, expect, it } from 'vitest'
import { builtInPics, picsOf, slidesIn, surahHasPics, type TafsirPic } from './tafsirPics'

describe('tafsir pictures', () => {
  it('knows the built-in pictures of النبأ, two for the long ayahs', () => {
    expect(builtInPics(78, 1)).toEqual(['/tafsir/078/001.webp'])
    expect(builtInPics(78, 38)).toEqual(['/tafsir/078/038-1.webp', '/tafsir/078/038-2.webp'])
    expect(builtInPics(79, 1)).toEqual([])
  })
  it('uses the teacher\'s pictures and words where they changed them', () => {
    const mine: TafsirPic[] = [
      { id: '78:2', s: 78, a: 2, pics: ['data:image/webp;base64,AAA'], text: 'شرحي' },
      { id: '78:3', s: 78, a: 3, pics: [] },
      { id: '80:1', s: 80, a: 1, text: 'عبس' },
    ]
    expect(picsOf(78, 2, mine)).toEqual(['data:image/webp;base64,AAA'])
    expect(picsOf(78, 3, mine)).toEqual([])
    const slides = slidesIn({ from: { s: 78, a: 1 }, to: { s: 78, a: 4 } }, mine)
    expect(slides.map((x) => `${x.a}:${x.part}/${x.parts}${x.text ? ` ${x.text}` : ''}`)).toEqual(['1:1/1', '2:1/1 شرحي', '4:1/1'])
    expect(surahHasPics(80, mine)).toBe(true)
    expect(surahHasPics(81, mine)).toBe(false)
  })
  it('lists both pictures of a long ayah', () => {
    expect(slidesIn({ from: { s: 78, a: 38 }, to: { s: 78, a: 38 } }, []).map((x) => x.src)).toEqual(['/tafsir/078/038-1.webp', '/tafsir/078/038-2.webp'])
  })
})
