import type { PayerDues, PayerSplit, Payment } from '../../domain/dues'
import { money } from '../../domain/statement'
import type { Repos } from '../../data/repos'
import type { Student } from '../../domain/student'
import { hoursWords, toArabicDigits } from '../../lib/format'

/** Everything the dues page shows about one payer. */
export type PayerRow = {
  p: PayerDues
  students: Student[]
  /** This month (since the payer's month started) and older months still unpaid. */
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

/** Starts a new month for a payer: its lessons so far wait for their money as an old month. */
export function startNewMonth(repos: Repos, key: string, mark: string) {
  if (key.startsWith('student:')) repos.students.patch(key.slice(8), { monthFrom: mark })
  else repos.academies.patch(key, { monthFrom: mark })
}
