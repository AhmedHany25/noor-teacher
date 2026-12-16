import type { CycleLine, PayerDues, PayerSplit, Payment } from '../../domain/dues'
import { monthLabel } from '../../domain/schedule'
import { money } from '../../domain/statement'
import type { Student } from '../../domain/student'
import { hoursWords, toArabicDigits } from '../../lib/format'

/** Everything the dues page shows about one payer. */
export type PayerRow = {
  p: PayerDues
  students: Student[]
  /** This month (each student's month named after it) and older months still open or unpaid. */
  split: PayerSplit
  /** The last money received from this payer, newest first. */
  payments: Payment[]
}

/** Sum amounts per currency: [«١٢٠ ريال», «٦٠٠ جنيه»]. */
export function perCurrency(items: { amount: number; currency: string }[]): string[] {
  const m = new Map<string, number>()
  for (const x of items) m.set(x.currency, (m.get(x.currency) ?? 0) + x.amount)
  return [...m].map(([c, a]) => money(a, c))
}

/** «حصة واحدة»، «حصتين»، «٥ حصص»، «١٢ حصة» */
export function lessonsText(n: number): string {
  if (n === 1) return 'حصة واحدة'
  if (n === 2) return 'حصتين'
  return `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'حصص' : 'حصة'}`
}

/** A private payer is one student: the detail of that student's line. */
export const soloLineOf = (p: PayerDues) => (p.kind === 'private' && p.lines.length === 1 ? p.lines[0] : undefined)

export function lineDetail(l: PayerDues['lines'][number]): string {
  if (l.mode === 'hour') return hoursWords(l.minutes)
  if (l.mode === 'month') return 'شهري'
  return lessonsText(l.lessons)
}

/** «نوفمبر ٢٠٢٦» → «نوفمبر»، with the year only when it is not this year's. */
export function monthName(month: string, today: string): string {
  const label = monthLabel(month)
  return month.slice(0, 4) === today.slice(0, 4) ? label.split(' ')[0] : label
}

/** «٦ من ٨ حصص», or just the lessons when the month has no fixed number. */
export function monthCount(l: Pick<CycleLine, 'done' | 'size'>): string {
  return l.size > 0 ? `${toArabicDigits(l.done)} من ${lessonsText(l.size)}` : lessonsText(l.done)
}

/** Where a student's month stands. */
export function monthState(l: Pick<CycleLine, 'done' | 'size' | 'complete' | 'cut'>): string {
  if (l.complete) return 'خلص'
  if (l.cut) return 'اتقفل'
  return l.size > 0 ? `فاضل ${lessonsText(l.size - l.done)}` : 'شغال'
}
