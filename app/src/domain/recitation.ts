/**
 * A reciter's voice for any ayah, from everyayah.com: one small mp3 per ayah, so a passage plays ayah by ayah
 * and the playing ayah can be shown. Nothing is downloaded ahead: each ayah streams when its turn comes.
 */
import { ayahCount } from './quran'
import type { Question } from './quiz'

export type Reciter = { id: string; name: string; hint: string }

export const RECITERS: Reciter[] = [
  {
    id: 'Husary_Muallim_128kbps',
    name: 'الحصري (المصحف المعلّم)',
    hint: 'بطيء وواضح، مناسب للأطفال والحفظ',
  },
  {
    id: 'Minshawy_Teacher_128kbps',
    name: 'المنشاوي (المصحف المعلّم)',
    hint: 'بطيء وواضح',
  },
  { id: 'Husary_128kbps', name: 'الحصري (مرتّل)', hint: '' },
  { id: 'Minshawy_Murattal_128kbps', name: 'المنشاوي (مرتّل)', hint: '' },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'عبد الباسط (مرتّل)', hint: '' },
  { id: 'Alafasy_128kbps', name: 'مشاري العفاسي', hint: '' },
  { id: 'Ayman_Sowaid_64kbps', name: 'أيمن سويد', hint: '' },
]
export const DEFAULT_RECITER = RECITERS[0].id

const pad = (n: number) => String(n).padStart(3, '0')
export const ayahAudioUrl = (reciter: string, s: number, a: number) => `https://everyayah.com/data/${reciter}/${pad(s)}${pad(a)}.mp3`

const KEY = 'noor-reciter'
/** Chosen once per device, like the look. */
export function savedReciter(): string {
  try {
    const id = localStorage.getItem(KEY)
    return id && RECITERS.some((r) => r.id === id) ? id : DEFAULT_RECITER
  } catch {
    return DEFAULT_RECITER
  }
}
export function saveReciter(id: string) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Private mode: the choice lasts this visit only.
  }
}

export type AyahRange = { s: number; from: number; to: number }

/** The ayahs a game question is about, to hear after answering: the asked one and the answer. */
export function questionAyahs(q: Pick<Question, 'type' | 's' | 'a'>): AyahRange | null {
  if (!q.a) return null
  const n = ayahCount(q.s)
  const clamp = (from: number, to: number) => ({
    s: q.s,
    from: Math.max(1, from),
    to: Math.min(n, to),
  })
  if (q.type === 'next') return clamp(q.a, q.a + 1)
  if (q.type === 'prev') return clamp(q.a - 1, q.a)
  if (q.type === 'four') return clamp(q.a, q.a + 4)
  return clamp(q.a, q.a)
}

/** التفسير الميسّر, by ayah, from the quran.com API (resource 16). */
export const muyassarUrl = (s: number, a: number) => `https://api.quran.com/api/v4/tafsirs/16/by_ayah/${s}:${a}`

/** The API's text can carry a little HTML: keep only the words. */
export const plainTafsir = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
