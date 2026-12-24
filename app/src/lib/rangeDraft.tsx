import { partRanges, taskParts, type PartKey, type Task } from '../domain/notes'
import { ayahCount, surahName, validRange, type Position, type Range } from '../domain/quran'
import { SURAHS } from '../domain/surahs'
import { toArabicDigits } from './format'

/**
 * A range of the Quran while it is being typed. `ayat`: ayahs of one surah (from, to). `suwar`: from one surah to
 * another (as far as the end of the mushaf or back from it); its ayahs are left blank for the whole surahs.
 */
export type RangeDraft = { mode: 'ayat' | 'suwar'; fs: string; fa: string; ts: string; ta: string }

export const emptyDraft: RangeDraft = { mode: 'ayat', fs: '', fa: '', ts: '', ta: '' }

export function draftOf(r?: Range, start?: Position): RangeDraft {
  if (r && r.from.s !== r.to.s) {
    return { mode: 'suwar', fs: String(r.from.s), fa: r.from.a === 1 ? '' : String(r.from.a), ts: String(r.to.s), ta: r.to.a === ayahCount(r.to.s) ? '' : String(r.to.a) }
  }
  if (r) return { mode: 'ayat', fs: String(r.from.s), fa: String(r.from.a), ts: String(r.to.s), ta: String(r.to.a) }
  if (start) return { ...emptyDraft, fs: String(start.s), fa: String(start.a) }
  return emptyDraft
}

/** A range from the draft, undefined if not filled in, or an error message if impossible. */
export function rangeOf(d: RangeDraft): Range | undefined | string {
  if (d.mode === 'suwar') {
    if (!d.fs || !d.ts) return undefined
    const fs = Number(d.fs)
    const ts = Number(d.ts)
    const r = { from: { s: fs, a: d.fa ? Number(d.fa) : 1 }, to: { s: ts, a: d.ta ? Number(d.ta) : ayahCount(ts) } }
    return validRange(r) ? r : problem(r)
  }
  if (!d.fs || !d.fa || !d.ta) return undefined
  const s = Number(d.fs)
  const r = { from: { s, a: Number(d.fa) }, to: { s, a: Number(d.ta) } }
  return validRange(r) ? r : problem(r)
}

function problem(r: Range): string {
  for (const p of [r.from, r.to]) {
    if (p.a < 1 || p.a > ayahCount(p.s)) return `${surahName(p.s)} فيها ${toArabicDigits(ayahCount(p.s))} آية.`
  }
  return 'آية النهاية لازم تكون بعد آية البداية.'
}

/** Something picked but not finished: a surah without its ayahs, or a first surah with no last one. */
export const halfDone = (d: RangeDraft): boolean => !!d.fs && rangeOf(d) === undefined

export const SURAH_OPTIONS = SURAHS.map(([name], i) => (
  <option key={i + 1} value={i + 1}>
    {toArabicDigits(i + 1)}. {name}
  </option>
))

/** The three parts of «المطلوب» while being typed: each a list of passages. */
export type PartsDraft = Record<PartKey, RangeDraft[]>

export function partsDraft(t: Pick<Task, PartKey | 'more'> | undefined, firstNew?: RangeDraft): PartsDraft {
  const of = (k: PartKey) => partRanges(t, k).map((r) => draftOf(r))
  const mem = of('memorize')
  return { memorize: mem.length ? mem : firstNew ? [firstNew] : [], recite: of('recite'), far: of('far') }
}

/**
 * The parts to save, or what is wrong. `untouched`: a draft suggested at first (the place the new
 * memorising would start), left as it was, which is not the teacher's and is dropped when unfinished.
 */
export function partsOf(d: PartsDraft, untouched?: RangeDraft): { parts: Pick<Task, PartKey | 'more'> } | { error: string } {
  const lists: Partial<Record<PartKey, Range[]>> = {}
  for (const k of ['memorize', 'recite', 'far'] as const) {
    const out: Range[] = []
    for (const x of d[k]) {
      const r = rangeOf(x)
      if (typeof r === 'string') return { error: r }
      if (r) out.push(r)
      else if (x.fs && x !== untouched)
        return { error: x.mode === 'suwar' ? 'اختار السورة اللي المقطع بيخلص عندها.' : 'اكتب من آية كام لآية كام، أو دوس «السورة كلها».' }
    }
    if (out.length) lists[k] = out
  }
  return { parts: taskParts(lists) }
}
