/**
 * Meanings of an ayah, read online from the open Quran-Data-JSON dataset (one file per surah, cached):
 * the hard words of each ayah (الميسّر في غريب القرآن, King Fahd Complex; where it is silent, السراج في بيان غريب القرآن),
 * and two tafsirs: المختصر في التفسير (short, plain: for children) and التفسير الميسّر.
 */
const BASE = 'https://raw.githubusercontent.com/meibassam/Quran-Data-JSON/main'

export type TafsirId = 'mukhtasar' | 'muyassar'
export const TAFSIRS: Record<TafsirId, { label: string; hint: string; folder: string; book: string }> = {
  mukhtasar: { label: 'المختصر', hint: 'أقصر وأسهل، مناسب للأطفال', folder: 'tafsir', book: 'ar-tafsir-al-mukhtasar' },
  muyassar: { label: 'الميسّر', hint: 'أوضح وأكمل', folder: 'tafsir', book: 'ar-tafsir-muyassar' },
}
const GHARIB = ['al-muyassar-fi-al-gharib', 'quranpedia-tafsir-2013']

export const surahFileUrl = (folder: string, book: string, s: number) => `${BASE}/${folder}/ar/${book}/${String(s).padStart(3, '0')}.json`

const cache = new Map<string, Promise<Record<string, string>>>()
/** Ayah number → text, for one surah of one book. */
function surahBook(folder: string, book: string, s: number): Promise<Record<string, string>> {
  const url = surahFileUrl(folder, book, s)
  let p = cache.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { ayahs?: Record<string, string> }) => j.ayahs ?? {})
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p
}

export async function tafsirOf(id: TafsirId, s: number, a: number): Promise<string> {
  const t = TAFSIRS[id]
  return clean((await surahBook(t.folder, t.book, s))[String(a)] ?? '')
}

export type WordMeaning = { a: number; word: string; meaning: string }

const clean = (t: string) => t.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

/** «﴿ثَجَّاجࣰا﴾: منصَبًّا بِكَثْرِةٍ.» blocks → words and meanings. */
export function parseMeanings(text: string, a: number): WordMeaning[] {
  const out: WordMeaning[] = []
  for (const block of text.split(/\n\s*\n/)) {
    const m = block.match(/^\s*([\s\S]+?)\s*:\s*([\s\S]+)$/)
    if (!m) continue
    const word = m[1]
      .replace(/[﴿﴾]/g, '')
      .replace(/\u2060/g, '')
      .replace(/\s+(?=[\u0670\u064B-\u065F])/g, '')
      .trim()
    const meaning = clean(m[2]).replace(/[.،]$/, '')
    if (word && meaning && word.length <= 40) out.push({ a, word, meaning })
  }
  return out
}

/** The hard words of ayahs from–to, with their meanings. */
export async function wordMeanings(s: number, from: number, to: number): Promise<WordMeaning[]> {
  const main = await surahBook('gharib', GHARIB[0], s)
  const missing = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((a) => !main[String(a)]?.trim())
  const extra = missing.length ? await surahBook('gharib', GHARIB[1], s).catch(() => ({}) as Record<string, string>) : {}
  const out: WordMeaning[] = []
  for (let a = from; a <= to; a++) out.push(...parseMeanings(main[String(a)] || extra[String(a)] || '', a))
  return out
}
