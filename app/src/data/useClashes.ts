import { DEFAULT_WORK } from '../screens/schedule/scheduleSettings'
import { withJobDaysOff } from '../domain/commitment'
import { clashPairs, weekSchedule } from '../domain/freeTime'
import { groupTitle } from '../domain/schedule'
import { useClock } from '../lib/clock'
import { useAllStudents, useCommitments, useGroups, useProfile } from './data'

/** Two things at the same time in the weekly schedule; they stay in the notifications until fixed. */
export function useClashes(): { key: string; text: string }[] {
  const { today } = useClock()
  const { items: groups, loading } = useGroups()
  const { items: students } = useAllStudents()
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()
  if (loading) return []
  const plan = weekSchedule({
    groups,
    commitments: withJobDaysOff(commitments, profile.jobDaysOff ?? []),
    today,
    work: profile.workHours ?? DEFAULT_WORK,
    workDays: profile.workDays ?? {},
    minGap: profile.minFreeGap ?? 30,
  })
  return clashPairs(plan, (x) => (x.type === 'lesson' ? groupTitle(groups.find((g) => g.id === x.groupId) ?? { studentIds: [] }, students) : x.name))
}
