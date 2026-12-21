import { ayahCount, surahName, validRange, type Position, type Range } from '../domain/quran'
import { SURAHS } from '../domain/surahs'
import { toArabicDigits } from './format'

/** A range of the Quran while it is being typed. */
export type RangeDraft = { fs: string; fa: string; ts: string; ta: string; cross: boolean }

export const emptyDraft: RangeDraft = { fs: '', fa: '', ts: '', ta: '', cross: false }

export function draftOf(r?: Range, start?: Position): RangeDraft {
  if (r) return { fs: String(r.from.s), fa: String(r.from.a), ts: String(r.to.s), ta: String(r.to.a), cross: r.from.s !== r.to.s }
  if (start) return { ...emptyDraft, fs: String(start.s), fa: String(start.a) }
  return emptyDraft
}

/** A range from the draft, undefined if not filled in, or an error message if impossible. */
export function rangeOf(d: RangeDraft): Range | undefined | string {
  if (!d.fs || !d.fa || !d.ta) return undefined
  const from = { s: Number(d.fs), a: Number(d.fa) }
  const to = { s: d.cross && d.ts ? Number(d.ts) : from.s, a: Number(d.ta) }
  const r = { from, to }
  if (validRange(r)) return r
  for (const p of [from, to]) {
    if (p.a > ayahCount(p.s)) return `${surahName(p.s)} فيها ${toArabicDigits(ayahCount(p.s))} آية.`
  }
  return 'آية النهاية لازم تكون بعد آية البداية.'
}

export const SURAH_OPTIONS = SURAHS.map(([name], i) => (
  <option key={i + 1} value={i + 1}>
    {toArabicDigits(i + 1)}. {name}
  </option>
))
