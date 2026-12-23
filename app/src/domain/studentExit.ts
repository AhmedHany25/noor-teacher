import { sessionId, type Session } from './attendance'
import { addDays, type Group, type GroupException } from './schedule'
import type { Student } from './student'

/** No weekly lessons left after today. */
export const groupEnded = (g: Group, today: string): boolean => g.archived || (!!g.endDate && g.endDate <= today)

const holdsTime = (g: Group, today: string) => (g.trial ? !g.archived && (g.endDate ?? today) >= today : !groupEnded(g, today))

/** Students who stopped, were deleted, or no longer exist, but still hold a time in some group. */
export function stoppedHolders(groups: Group[], students: Student[], today: string): string[] {
  const active = new Set(students.filter((s) => s.status === 'active' && !s.deletedAt).map((s) => s.id))
  return [...new Set(groups.filter((g) => holdsTime(g, today)).flatMap((g) => g.studentIds))].filter((id) => !active.has(id))
}

/**
 * Group changes that free the times of these students. A shared group goes on without them; a group
 * left empty ends (with `emptyToo`, also groups that have no students at all; it is not archived, so its past lessons stay in the attendance pages).
 */
export function releaseTimes(groups: Group[], sessions: Session[], ids: string[], today: string, emptyToo = false): { id: string; patch: Partial<Group> }[] {
  return groups
    .filter((g) => holdsTime(g, today) && (g.studentIds.some((id) => ids.includes(id)) || (emptyToo && !g.studentIds.length)))
    .map((g) => {
      const rest = g.studentIds.filter((id) => !ids.includes(id))
      if (rest.length) return { id: g.id, patch: { studentIds: rest } }
      // Today's lesson stays only if it was already recorded.
      const last = sessions.some((s) => s.id === sessionId(g.id, today)) ? today : addDays(today, -1)
      const exceptions: Record<string, GroupException> = {}
      for (const [date, e] of Object.entries(g.exceptions)) {
        if (date > last) continue
        exceptions[date] = e.type === 'move' && e.toDate > last ? { type: 'cancel', by: 'student' } : e
      }
      return { id: g.id, patch: { endDate: last, exceptions } }
    })
}

/** Far in the future: a stop for a time not set, when the teacher keeps the student's time. */
export const OPEN_PAUSE = '9999-12-31'

/**
 * Group changes for a student who stops from today until `until` (the day back; OPEN_PAUSE for a time not set):
 * their own groups have no weekly lessons in between, and their times stay held. Shared groups go on.
 */
export function pauseTimes(groups: Group[], id: string, today: string, until: string): { id: string; patch: Partial<Group> }[] {
  const to = until === OPEN_PAUSE ? OPEN_PAUSE : addDays(until, -1)
  return groups.filter((g) => !groupEnded(g, today) && !g.trial && g.studentIds.length === 1 && g.studentIds[0] === id).map((g) => ({ id: g.id, patch: { pause: { from: today, to } } }))
}

/** Back before the stop's end: the pause ends yesterday (or is dropped if it had not started). */
export function resumeTimes(groups: Group[], id: string, today: string): { id: string; patch: Partial<Group> }[] {
  return groups
    .filter((g) => g.studentIds.includes(id) && g.pause && g.pause.to >= today)
    .map((g) => ({ id: g.id, patch: { pause: g.pause!.from < today ? { from: g.pause!.from, to: addDays(today, -1) } : undefined } }))
}

/** «واقف، راجع يوم ١٥ يناير» / «واقف من ٢٣ ديسمبر، لفترة غير محددة». */
export function pauseText(s: Pick<Student, 'status' | 'pausedAt' | 'pausedUntil'>, longDate: (d: string) => string): string {
  if (s.status === 'active') return ''
  if (s.pausedUntil) return `واقف، راجع يوم ${longDate(s.pausedUntil)}`
  return s.pausedAt ? `واقف من ${longDate(s.pausedAt)}، لفترة غير محددة` : 'واقف لفترة غير محددة'
}
