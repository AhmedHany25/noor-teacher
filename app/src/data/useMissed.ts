import { useMemo } from 'react'
import { unrecordedLessons } from '../domain/attendance'
import { BASE_CURRENCY, startOf, type LedgerInput } from '../domain/ledger'
import type { Occurrence } from '../domain/schedule'
import { useClock } from '../lib/clock'
import { useAcademies, useGroups, usePayments, useAllStudents, useProfile, useSessions } from './data'

export const MISSED_DAYS = 60

/** Past lessons with no attendance, from where each student's account starts (lessons before it are settled). */
export function useMissedLessons(): { missed: Occurrence[]; loading: boolean } {
  const { today, nowTime } = useClock()
  const g = useGroups()
  const s = useAllStudents()
  const a = useAcademies()
  const x = useSessions()
  const p = usePayments()
  const { profile, loading: l6 } = useProfile()
  const loading = g.loading || s.loading || a.loading || x.loading || p.loading || l6
  const missed = useMemo(() => {
    if (loading) return []
    const input: LedgerInput = { students: s.items, academies: a.items, groups: g.items, sessions: x.items, payments: p.items, baseCurrency: BASE_CURRENCY, cyclesFrom: profile.cyclesFrom, today }
    const starts = new Map(s.items.map((st) => [st.id, startOf(st, input).key?.slice(0, 10)]))
    const since = (groupId: string) => {
      const group = g.items.find((y) => y.id === groupId)
      if (!group) return undefined
      const dates = group.studentIds.map((id) => starts.get(id))
      if (!dates.length || dates.some((d) => !d)) return undefined
      return (dates as string[]).sort()[0]
    }
    return unrecordedLessons(g.items, x.items, today, nowTime, MISSED_DAYS, since)
  }, [loading, s.items, a.items, g.items, x.items, p.items, profile.cyclesFrom, today, nowTime])
  return { missed, loading }
}
