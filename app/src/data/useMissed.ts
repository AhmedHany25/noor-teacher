import { useMemo } from 'react'
import { unrecordedLessons } from '../domain/attendance'
import type { Occurrence } from '../domain/schedule'
import { useClock } from '../lib/clock'
import { useGroups, useAllStudents, useSessions } from './data'

export const MISSED_DAYS = 60

/** Past lessons with no attendance, from where each student's account starts (lessons before it are settled). */
export function useMissedLessons(): { missed: Occurrence[]; loading: boolean } {
  const { today, nowTime } = useClock()
  const g = useGroups()
  const s = useAllStudents()
  const x = useSessions()
  const loading = g.loading || s.loading || x.loading
  const missed = useMemo(() => {
    if (loading) return []
    // A lesson before every student's «ابدأ حسابه» day is not asked about (until started, all are).
    const starts = new Map(s.items.map((st) => [st.id, st.ledgerFresh || undefined]))
    const since = (groupId: string) => {
      const group = g.items.find((y) => y.id === groupId)
      if (!group) return undefined
      const dates = group.studentIds.map((id) => starts.get(id))
      if (!dates.length || dates.some((d) => !d)) return undefined
      return (dates as string[]).sort()[0]
    }
    return unrecordedLessons(g.items, x.items, today, nowTime, MISSED_DAYS, since)
  }, [loading, s.items, g.items, x.items, today, nowTime])
  return { missed, loading }
}
