/** The ayahs a lesson's games ask about: ranges chosen by the teacher, and the student's weak places. */
import type { Session } from './attendance'
import type { Range } from './quran'
import { ayahCount } from './quran'

export type Place = { s: number; a: number }

/** Every ayah of a range, in order (a range may run over several surahs, toward the end of the mushaf or back from it). */
export function placesIn(r: Range): Place[] {
  const out: Place[] = []
  const step = r.from.s <= r.to.s ? 1 : -1
  for (let s = r.from.s; step > 0 ? s <= r.to.s : s >= r.to.s; s += step) {
    const first = s === r.from.s ? r.from.a : 1
    const last = s === r.to.s ? Math.min(r.to.a, ayahCount(s)) : ayahCount(s)
    for (let a = first; a <= last; a++) out.push({ s, a })
  }
  return out
}

/** The ayahs of several ranges, each once. */
export function placesOf(ranges: Range[]): Place[] {
  const seen = new Set<string>()
  const out: Place[] = []
  for (const r of ranges)
    for (const p of placesIn(r)) {
      const k = `${p.s}:${p.a}`
      if (!seen.has(k)) {
        seen.add(k)
        out.push(p)
      }
    }
  return out
}

/** The surahs the ranges touch, in order. */
export const surahsOf = (ranges: Range[]): number[] => [...new Set(placesOf(ranges).map((p) => p.s))]

export const wholeSurah = (s: number): Range => ({ from: { s, a: 1 }, to: { s, a: ayahCount(s) } })

/** For the link: «78.16-78.30,80.1-80.42». */
export const encodeRanges = (rs: Range[]): string => rs.map((r) => `${r.from.s}.${r.from.a}-${r.to.s}.${r.to.a}`).join(',')

export function decodeRanges(text: string): Range[] {
  const out: Range[] = []
  for (const part of text.split(',')) {
    const m = /^(\d+)\.(\d+)-(\d+)\.(\d+)$/.exec(part.trim())
    if (!m) continue
    const [fs, fa, ts, ta] = m.slice(1).map(Number)
    const ok = (s: number, a: number) => s >= 1 && s <= 114 && a >= 1 && a <= ayahCount(s)
    if (ok(fs, fa) && ok(ts, ta) && (fs < ts || (fs === ts && fa <= ta))) out.push({ from: { s: fs, a: fa }, to: { s: ts, a: ta } })
  }
  return out
}

export type WeakPlace = Place & { times: number; last: string }

/**
 * The ayahs the student got wrong in recitation, the most repeated first, then the most recent.
 * One mistake per ayah per lesson counts once, so a long ayah does not outweigh a repeated one.
 */
export function weakPlaces(sessions: Session[], studentId: string, max = 20): WeakPlace[] {
  const by = new Map<string, WeakPlace>()
  for (const x of sessions) {
    const ms = x.notes?.[studentId]?.mistakes
    if (!ms?.length) continue
    for (const k of new Set(ms.map((m) => `${m.s}:${m.a}`))) {
      const [s, a] = k.split(':').map(Number)
      const cur = by.get(k)
      if (cur) {
        cur.times++
        if (x.date > cur.last) cur.last = x.date
      } else by.set(k, { s, a, times: 1, last: x.date })
    }
  }
  return [...by.values()].sort((p, q) => q.times - p.times || q.last.localeCompare(p.last)).slice(0, max)
}
