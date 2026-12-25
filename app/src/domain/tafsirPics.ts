import type { Range } from './quran'
import { ayahCount } from './quran'

/**
 * The illustrated tafsir: a picture or more for an ayah, explaining it for children.
 * Built-in pictures are files on the site (public/tafsir/SSS/AAA.webp, or AAA-1, AAA-2 when an ayah takes two);
 * the teacher can change any ayah's pictures and add their own words, kept in users/{uid}/tafsirPics/{s:a}.
 */

/** Built-in pictures: surah → ayah → how many pictures it has. */
export const BUILT_IN: Record<number, Record<number, number>> = {
  78: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, i + 1 === 38 || i + 1 === 40 ? 2 : 1])),
}

/** The teacher's version of an ayah: their own list of pictures (replacing the built-in ones) and their words. */
export type TafsirPic = {
  id: string
  s: number
  a: number
  /** The pictures in order: built-in paths and the teacher's own (small WebP/JPEG data URLs). Unset = the built-in ones. */
  pics?: string[]
  /** The teacher's own explanation, shown under the pictures. */
  text?: string
}
export type TafsirPicInput = Omit<TafsirPic, 'id'>

export const picId = (s: number, a: number) => `${s}:${a}`
const pad = (n: number) => String(n).padStart(3, '0')

/** The built-in pictures of an ayah, as site paths. */
export function builtInPics(s: number, a: number): string[] {
  const n = BUILT_IN[s]?.[a] ?? 0
  if (!n) return []
  return n === 1 ? [`/tafsir/${pad(s)}/${pad(a)}.webp`] : Array.from({ length: n }, (_, i) => `/tafsir/${pad(s)}/${pad(a)}-${i + 1}.webp`)
}

/** The pictures shown for an ayah: the teacher's if they changed them, otherwise the built-in ones. */
export function picsOf(s: number, a: number, mine: TafsirPic[]): string[] {
  const own = mine.find((x) => x.id === picId(s, a))
  return own?.pics ?? builtInPics(s, a)
}

/** One picture to show, with the ayah it explains. */
export type PicSlide = { s: number; a: number; src: string; part: number; parts: number; text?: string }

/** The pictures of every ayah in a range, in order (a range may run through several surahs, forward or back). */
export function slidesIn(r: Pick<Range, 'from' | 'to'>, mine: TafsirPic[]): PicSlide[] {
  const out: PicSlide[] = []
  const step = r.to.s >= r.from.s ? 1 : -1
  for (let s = r.from.s; step > 0 ? s <= r.to.s : s >= r.to.s; s += step) {
    const first = s === r.from.s ? r.from.a : 1
    const last = s === r.to.s ? r.to.a : ayahCount(s)
    for (let a = first; a <= last; a++) {
      const pics = picsOf(s, a, mine)
      const text = mine.find((x) => x.id === picId(s, a))?.text
      pics.forEach((src, i) => out.push({ s, a, src, part: i + 1, parts: pics.length, text: i === pics.length - 1 ? text : undefined }))
      if (!pics.length && text) out.push({ s, a, src: '', part: 1, parts: 1, text })
    }
  }
  return out
}

/** Whether a surah has any picture or teacher's words. */
export function surahHasPics(s: number, mine: TafsirPic[]): boolean {
  return !!BUILT_IN[s] || mine.some((x) => x.s === s && (x.pics?.length || x.text))
}
