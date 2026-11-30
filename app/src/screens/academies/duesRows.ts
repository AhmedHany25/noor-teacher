import type { PayerBatch, PayerDues, Payment } from '../../domain/dues'
import { money } from '../../domain/statement'
import type { Student } from '../../domain/student'
import { toArabicDigits } from '../../lib/format'

export type Balance = { earned: number; received: number; outstanding: number }

/** Everything the dues page shows about one payer. */
export type PayerRow = {
  p: PayerDues
  month: string
  balance: Balance
  students: Student[]
  batch: PayerBatch
  /** Received in the month shown. */
  payments: Payment[]
}

export type DuesView = 'cards' | 'list' | 'table' | 'board'

export const DUES_VIEWS: { id: DuesView; label: string; icon: string; hint: string }[] = [
  { id: 'cards', label: 'البطاقات', icon: '▤', hint: 'التصميم الأساسي: بطاقة بكل التفاصيل.' },
  { id: 'list', label: 'قايمة', icon: '☰', hint: 'أنسب للموبايل: سطر لكل جهة. دوس عليه تشوف التفاصيل.' },
  { id: 'table', label: 'جدول', icon: '▦', hint: 'أنسب للكمبيوتر: كل الأرقام جنب بعض. دوس على عنوان العمود ترتّب بيه، وعلى الاسم تشوف التفاصيل.' },
  { id: 'board', label: 'متابعة', icon: '◫', hint: 'مين تطلب منه دلوقتي، ومين عليه فلوس، ومين خالص.' },
]

export const owedBy = (r: PayerRow) => Math.max(0, r.balance.outstanding)
export const receivedFrom = (r: PayerRow) => r.payments.reduce((n, x) => n + x.amount, 0)
/** How many students of the payer finished their batch. */
export const finishedBatches = (r: PayerRow) => r.batch.lines.filter((l) => l.target && l.lessons >= l.target).length

export type Stage = 'ready' | 'owes' | 'clear'
export const STAGES: { id: Stage; title: string }[] = [
  { id: 'ready', title: 'اكتملت الدفعة: اطلب منهم' },
  { id: 'owes', title: 'عليهم فلوس' },
  { id: 'clear', title: 'خالصين' },
]
export const stageOf = (r: PayerRow): Stage => (!owedBy(r) ? 'clear' : finishedBatches(r) ? 'ready' : 'owes')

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
  if (l.mode === 'hour') return `${toArabicDigits(Math.round((l.minutes / 60) * 100) / 100)} ساعة`
  if (l.mode === 'month') return 'شهري'
  return lessonsText(l.lessons)
}

export function kindText(p: PayerDues): string {
  const solo = soloLineOf(p)
  return p.kind === 'academy' ? 'أكاديمية' : solo ? `خصوصي، ${lineDetail(solo)}` : 'خصوصي'
}

export function batchText(r: PayerRow): string {
  const { lines, lessons } = r.batch
  if (!lessons) return ''
  const done = finishedBatches(r)
  if (lines.length === 1 && lines[0].target) return `${toArabicDigits(lessons)} من ${toArabicDigits(lines[0].target)}${done ? ' ✓' : ''}`
  return `${lessonsText(lessons)}${done ? ` · اكتملت لـ ${toArabicDigits(done)}` : ''}`
}
