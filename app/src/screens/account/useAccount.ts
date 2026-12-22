import { useMemo } from 'react'
import { useAcademies, useAllStudents, useGroups, usePayments, useProfile, useSessions } from '../../data/data'
import { allLedgers, BASE_CURRENCY, type LedgerInput, type PayerLedger } from '../../domain/ledger'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'

/** Everything the account needs, and each payer's ledger. */
export function useAccount(): { input: LedgerInput; ledgers: PayerLedger[]; loading: boolean; today: string; nowTime: string } {
  const { today, nowTime } = useClock()
  const a = useAcademies()
  const s = useAllStudents()
  const g = useGroups()
  const x = useSessions()
  const p = usePayments()
  const { profile, loading: l6 } = useProfile()
  const loading = a.loading || s.loading || g.loading || x.loading || p.loading || l6
  const input = useMemo<LedgerInput>(
    () => ({ students: s.items, academies: a.items, groups: g.items, sessions: x.items, payments: p.items, baseCurrency: BASE_CURRENCY, cyclesFrom: profile.cyclesFrom, today }),
    [s.items, a.items, g.items, x.items, p.items, profile.cyclesFrom, today],
  )
  const ledgers = useMemo(() => (loading ? [] : allLedgers(input)), [input, loading])
  return { input, ledgers, loading, today, nowTime }
}

export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']

/** «٢٥ نوفمبر» */
export function shortDate(d: string): string {
  return `${toArabicDigits(Number(d.slice(8, 10)))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`
}

/** «ديسمبر» */
export const monthWord = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1]

/** «٢٥٠ جنيه» with thousands. */
export function egp(n: number): string {
  return `${toArabicDigits(Math.round(n).toLocaleString('en-US').replace(/,/g, '٬'))} جنيه`
}

/** «حصة واحدة»، «حصتين»، «٥ حصص»، «١٢ حصة» */
export function lessonsWord(n: number): string {
  if (n === 1) return 'حصة واحدة'
  if (n === 2) return 'حصتين'
  return `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'حصص' : 'حصة'}`
}

/** «شهر»، «شهرين»، «٣ شهور» */
export function monthsWord(n: number): string {
  if (n === 1) return 'شهر'
  if (n === 2) return 'شهرين'
  return `${toArabicDigits(n)} ${n <= 10 ? 'شهور' : 'شهر'}`
}

/** The payer's message: each finished month not paid yet, and the total. */
export function statementText(l: PayerLedger): string {
  const lines = l.due.map((p) => `• ${p.name}: ${lessonsWord(p.n)} من ${shortDate(p.start)} لـ ${shortDate(p.end)}، ${egp(p.price - p.paid)}${p.paid > 0 ? ` (فاضل من ${egp(p.price)})` : ''}`)
  if (l.debtLeft > 0) lines.unshift(`• حساب قديم: ${egp(l.debtLeft)}`)
  return ['السلام عليكم ورحمة الله', 'كشف حساب الشهور اللي خلصت:', ...lines, `الإجمالي: ${egp(l.owed)}`, 'جزاكم الله خيرًا'].join('\n')
}
