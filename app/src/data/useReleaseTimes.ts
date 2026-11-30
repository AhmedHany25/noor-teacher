import { releaseTimes } from '../domain/studentExit'
import { useClock } from '../lib/clock'
import { useData, useGroups, useSessions } from './data'

/** Frees the weekly times of these students; returns how many groups changed. */
export function useReleaseTimes(): (ids: string[], emptyToo?: boolean) => number {
  const { repos } = useData()
  const { today } = useClock()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  return (ids, emptyToo) => {
    const changes = releaseTimes(groups, sessions, ids, today, emptyToo)
    for (const c of changes) repos.groups.patch(c.id, c.patch)
    return changes.length
  }
}
