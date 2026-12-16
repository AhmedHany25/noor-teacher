import { useAcademies, useAllStudents, useGroups, usePayments, useProfile, useSessions } from '../../data/data'
import { useClock } from '../../lib/clock'
import { DEFAULT_BASE_CURRENCY, monthDues, payerKey, payerSplit, type DuesInput, type PayerDues } from '../../domain/dues'
import type { Student } from '../../domain/student'
import type { PayerRow } from './duesRows'

/** Every payer worth showing: the active ones, and any other that still owes money or has a month open. */
export function usePayerRows(month: string): { rows: PayerRow[]; input: DuesInput; loading: boolean } {
  const { items: academies, loading } = useAcademies()
  const { items: students, loading: l2 } = useAllStudents()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const { items: payments, loading: l3 } = usePayments()
  const { profile } = useProfile()
  const { today } = useClock()
  const input: DuesInput = { students, academies, groups, sessions, baseCurrency: DEFAULT_BASE_CURRENCY, cyclesFrom: profile.cyclesFrom, today }
  if (loading || l2 || l3) return { rows: [], input, loading: true }
  const dues = monthDues({ ...input, month })
  const keys = new Set([...academies.map((a) => a.id), ...students.filter((s) => !s.academyId).map(payerKey)])
  const rows: PayerRow[] = []
  for (const key of keys) {
    const split = payerSplit(key, input, payments, today.slice(0, 7))
    const owes = split.now.total > 0 || split.old.total > 0 || split.old.lines.length > 0
    const academy = academies.find((a) => a.id === key)
    const student = students.find((s) => `student:${s.id}` === key)
    const active = academy ? !academy.archived : !!student && student.status !== 'left' && !student.deletedAt
    if (!owes && !active) continue
    const p = dues.find((d) => d.key === key) ?? shell(key, academies, students)
    if (!p) continue
    rows.push({
      p,
      students,
      split,
      payments: payments
        .filter((x) => x.payerKey === key)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3),
    })
  }
  return { rows, input, loading: false }
}

/** A payer with nothing due in the calendar month. */
function shell(key: string, academies: { id: string; name: string; currency: string }[], students: Student[]): PayerDues | undefined {
  const a = academies.find((x) => x.id === key)
  if (a) return { key, name: a.name, kind: 'academy', currency: a.currency, lines: [], total: 0 }
  const s = students.find((x) => `student:${x.id}` === key)
  if (s) return { key, name: s.name, kind: 'private', currency: DEFAULT_BASE_CURRENCY, lines: [], total: 0 }
  return undefined
}
