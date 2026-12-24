import { SURAHS } from './surahs'

/** Letters written more than one way (hamza on alif, taa marbuta, alif maqsura) and vowel marks, folded for search. */
export function foldArabic(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Without «سورة» and the leading «ال»: «سورة النبأ» → «نبا». */
const bare = (s: string) =>
  foldArabic(s)
    .replace(/^سوره\s+/, '')
    .replace(/^ال/, '')

/** Other names teachers and children use. */
const ALIASES: Record<number, string[]> = {
  9: ['براءه'],
  17: ['بني اسرائيل'],
  40: ['المؤمن'],
  41: ['حم السجده'],
  47: ['القتال'],
  58: ['قد سمع'],
  67: ['تبارك'],
  76: ['الدهر', 'هل اتي'],
  78: ['عم', 'عم يتساءلون'],
  83: ['المطففين', 'ويل للمطففين'],
  94: ['الانشراح', 'الم نشرح'],
  98: ['لم يكن'],
  111: ['المسد', 'تبت'],
  112: ['الاخلاص', 'قل هو الله احد'],
}

const NAMES = SURAHS.map(([name], i) => ({ n: i + 1, keys: [bare(name), ...(ALIASES[i + 1] ?? []).map(bare)] }))

/** The surahs that match what was typed (a name, part of one, another name, or a number), best first. */
export function searchSurahs(q: string): number[] {
  const t = bare(q)
  if (!t) return SURAHS.map((_, i) => i + 1)
  if (/^\d+$/.test(t)) {
    const n = Number(t)
    const exact = n >= 1 && n <= 114 ? [n] : []
    // Numbers starting with what was typed come after: «7» → 7, 70…79.
    return [...exact, ...NAMES.filter((x) => x.n !== n && String(x.n).startsWith(t)).map((x) => x.n)]
  }
  const score = (keys: string[]) => {
    if (keys.some((k) => k === t)) return 0
    if (keys.some((k) => k.startsWith(t))) return 1
    if (keys.some((k) => k.includes(t))) return 2
    return -1
  }
  return NAMES.map((x) => ({ n: x.n, s: score(x.keys) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.n - b.n)
    .map((x) => x.n)
}

const RECENT_KEY = 'noor-recent-surahs'

/** The surahs picked last on this device, newest first. */
export function recentSurahs(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n >= 1 && n <= 114) : []
  } catch {
    return []
  }
}

export function rememberSurah(n: number) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([n, ...recentSurahs().filter((x) => x !== n)].slice(0, 8)))
  } catch {
    // Storage blocked: nothing remembered.
  }
}
