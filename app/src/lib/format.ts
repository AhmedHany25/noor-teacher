const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** Converts Western digits (0-9) to Arabic-Indic digits (٠-٩). */
export function toArabicDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)])
}

const dayName = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' })
const gregorian = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })
const hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function formatDayName(date: Date): string {
  return dayName.format(date)
}

export function formatGregorian(date: Date): string {
  return toArabicDigits(gregorian.format(date))
}

export function formatHijri(date: Date): string {
  return toArabicDigits(hijri.format(date))
}

/** Western digits from any digits the user typed (Arabic-Indic included); undefined if empty. */
export function parseNumber(v: string): number | undefined {
  const t = v
    .trim()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace('٫', '.')
  return t ? Number(t) : undefined
}

const longFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

function utcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** "2026-11-27" → "الجمعة، ٢٧ نوفمبر" (time zone safe). */
export function longDate(iso: string): string {
  return toArabicDigits(longFmt.format(utcDate(iso)))
}

/** Minutes until something, in friendly Arabic: «دلوقتي», «٤٥ دقيقة», «ساعة و١٠ دقائق», «٣ ساعات». */
export function untilText(minutes: number): string {
  if (minutes < 1) return 'دلوقتي'
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  const mins = (n: number) => `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'دقائق' : 'دقيقة'}`
  if (h === 0) return mins(m)
  const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${toArabicDigits(h)} ${h <= 10 ? 'ساعات' : 'ساعة'}`
  return m ? `${hours} و${mins(m)}` : hours
}

/** «دلوقتي», «من ٥ دقائق», «من ساعتين», «امبارح», or a date for older times. */
export function agoText(at: number, now: number): string {
  const min = Math.max(0, Math.round((now - at) / 60000))
  if (min < 1) return 'دلوقتي'
  if (min < 60) return `من ${toArabicDigits(min)} ${min >= 3 && min <= 10 ? 'دقائق' : 'دقيقة'}`
  const h = Math.round(min / 60)
  if (h < 24) return h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : `من ${toArabicDigits(h)} ${h <= 10 ? 'ساعات' : 'ساعة'}`
  if (h < 48) return 'امبارح'
  return toArabicDigits(new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(at)))
}

/** Minutes as spoken hours: «نص ساعة»، «ساعة وربع»، «ساعتين ونص»، «٣ ساعات و١٠ دقايق». */
export function hoursWords(minutes: number): string {
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  const r = m % 60
  const frac: Record<number, string> = { 15: 'ربع', 20: 'تلت', 30: 'نص' }
  if (!h) return frac[r] ? `${frac[r]} ساعة` : `${toArabicDigits(r)} دقيقة`
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : `${toArabicDigits(h)} ${h <= 10 ? 'ساعات' : 'ساعة'}`
  if (!r) return hs
  return `${hs} و${frac[r] ?? `${toArabicDigits(r)} دقيقة`}`
}
