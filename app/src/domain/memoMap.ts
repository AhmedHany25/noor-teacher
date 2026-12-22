import type { Session } from './attendance'
import { juzOf } from './mushafPages'
import { ayahCount, type Range } from './quran'
import { toArabicDigits } from '../lib/format'
import { mistakesWord } from './ratings'
import { addDays } from './schedule'

/** Where a surah stands for a student. */
export type SurahState = 'steady' | 'known' | 'weak' | 'learning' | 'none'

export const STATE_TEXT: Record<SurahState, string> = {
  steady: 'ثابتة',
  known: 'محفوظة',
  weak: 'محتاج مراجعة',
  learning: 'بيحفظها',
  none: 'لسه',
}

export type SurahInfo = {
  s: number
  juz: number
  state: SurahState
  /** Mistakes in it over the last 30 days. */
  mistakes: number
  /** Last lesson it was memorised or reviewed in. */
  last?: string
}

export type Suggestion = { s: number; why: string; to: 'near' | 'far' }

/** The ayahs of each surah that a range covers (ranges may run backwards, or across surahs). */
function cover(r: Range, out: Map<number, Set<number>>) {
  const [a, b] = r.from.s < r.to.s || (r.from.s === r.to.s && r.from.a <= r.to.a) ? [r.from, r.to] : [r.to, r.from]
  for (let s = a.s; s <= b.s; s++) {
    const first = s === a.s ? a.a : 1
    const last = s === b.s ? b.a : ayahCount(s)
    const set = out.get(s) ?? new Set<number>()
    for (let x = first; x <= last; x++) set.add(x)
    out.set(s, set)
  }
}

const touches = (r: Range | undefined, s: number) => !!r && Math.min(r.from.s, r.to.s) <= s && s <= Math.max(r.from.s, r.to.s)

/**
 * The student's map, surah by surah: memorised in full (by lessons or marked by hand), being memorised now,
 * needing review (3+ mistakes in 30 days), or steady (seen in the last 21 days with no mistakes).
 */
export function memoMap(sessions: Session[], studentId: string, today: string, marked: number[] = [], learning?: Range): SurahInfo[] {
  const mine = sessions.filter((x) => x.notes?.[studentId]).sort((a, b) => a.date.localeCompare(b.date))
  const covered = new Map<number, Set<number>>()
  const last = new Map<number, string>()
  const mistakes = new Map<number, number>()
  const month = addDays(today, -30)
  for (const x of mine) {
    const n = x.notes![studentId]
    for (const r of [n.memorized, n.reviewed]) {
      if (!r) continue
      cover(r, covered)
      for (let s = Math.min(r.from.s, r.to.s); s <= Math.max(r.from.s, r.to.s); s++) last.set(s, x.date)
    }
    if (x.date >= month) for (const m of n.mistakes ?? []) mistakes.set(m.s, (mistakes.get(m.s) ?? 0) + 1)
  }
  const out: SurahInfo[] = []
  for (let s = 1; s <= 114; s++) {
    const done = marked.includes(s) || (covered.get(s)?.size ?? 0) >= ayahCount(s)
    const some = (covered.get(s)?.size ?? 0) > 0
    const m = mistakes.get(s) ?? 0
    const seen = last.get(s)
    const state: SurahState = touches(learning, s) && !done
      ? 'learning'
      : !done
        ? some
          ? 'learning'
          : 'none'
        : m >= 3
          ? 'weak'
          : seen && seen >= addDays(today, -21) && m === 0
            ? 'steady'
            : 'known'
    out.push({ s, juz: juzOf(s, 1), state, mistakes: m, ...(seen ? { last: seen } : {}) })
  }
  return out
}

/** What to put in the next lesson: many mistakes → the near past; not seen for 21+ days → the far past. */
export function suggestions(map: SurahInfo[], today: string, max = 5): Suggestion[] {
  const near = map
    .filter((x) => (x.state === 'weak' || x.state === 'known') && x.mistakes >= 3)
    .sort((a, b) => b.mistakes - a.mistakes)
    .map((x) => ({ s: x.s, why: `${mistakesWord(x.mistakes)} الشهر ده`, to: 'near' as const }))
  const far = map
    .filter((x) => (x.state === 'known' || x.state === 'steady') && x.mistakes < 3 && (!x.last || x.last < addDays(today, -21)))
    .sort((a, b) => (a.last ?? '').localeCompare(b.last ?? ''))
    .map((x) => ({ s: x.s, why: x.last ? `آخر مراجعة من ${toArabicDigits(Math.round((Date.parse(today) - Date.parse(x.last)) / 864e5))} يوم` : 'مااتراجعتش في الحصص', to: 'far' as const }))
  return [...near, ...far].slice(0, max)
}
