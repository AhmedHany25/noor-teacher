import { MADINAH_PAGES } from './madinahPages'
import { JUZ_STARTS } from './mushafPages'
import { SURAHS } from './surahs'
import { toArabicDigits } from '../lib/format'

/** Where «روح لـ» takes the reader, or why it can't. */
export type GoTo = { s: number; a: number } | { error: string }

const toLatin = (t: string) => t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
/** Surah names compared without «ال», marks, hamza forms or taa marbuta, so «نبا» finds «النبأ». */
const plain = (t: string) =>
  t
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/^سوره\s+/, '')
    .replace(/^ال/, '')
    .trim()

/**
 * Reads what the teacher typed in «روح لـ»: a surah with an optional ayah («النبأ ١٦», «سورة الملك»),
 * a Madinah page («صفحة ٥٨٢», «ص ٥٨٢» or just «٥٨٢») or a juz («جزء ٣٠»).
 */
export function parseGoTo(input: string): GoTo | undefined {
  const q = toLatin(input).trim().replace(/\s+/g, ' ')
  if (!q) return undefined
  let m = q.match(/^(?:صفحة|صفحه|ص)\s*(\d+)$/) ?? q.match(/^(\d+)$/)
  if (m) {
    const p = Number(m[1])
    if (p < 1 || p > 604) return { error: `الصفحات من ١ لـ ${toArabicDigits(604)}` }
    const [s, a] = MADINAH_PAGES[p - 1]
    return { s, a }
  }
  m = q.match(/^(?:ال)?جزء\s*(\d+)$/)
  if (m) {
    const j = Number(m[1])
    if (j < 1 || j > 30) return { error: 'الأجزاء من ١ لـ ٣٠' }
    const [s, a] = JUZ_STARTS[j - 1]
    return { s, a }
  }
  m = q.match(/^(.+?)\s*(\d+)?$/)
  const name = plain(m?.[1] ?? '')
  if (!name) return { error: 'اكتب اسم السورة، أو «صفحة ٥٨٢»، أو «جزء ٣٠»' }
  const names = SURAHS.map(([n]) => plain(n))
  let i = names.indexOf(name)
  if (i < 0) i = names.findIndex((n) => n.startsWith(name))
  if (i < 0) return { error: `مش لاقي «${m![1]}». جرّب اسم السورة، أو «صفحة ٥٨٢»، أو «جزء ٣٠»` }
  const count = SURAHS[i][1]
  const a = m?.[2] ? Math.min(count, Math.max(1, Number(m[2]))) : 1
  return { s: i + 1, a }
}
