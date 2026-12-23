import type { AttendanceStatus, Session, StudentAttendance } from './attendance'

/**
 * A change to a lesson after it was recorded (users/{uid}/lessonLog): who, which lesson, from what to what.
 * Kept so a number in the account that moved can be traced, and so a mistake can be put back.
 */
export type LessonChange = {
  id: string
  at: number
  sessionId: string
  groupId: string
  date: string
  time?: string
  studentId: string
  /** What it was; undefined = the student was not in it. */
  from?: StudentAttendance
  /** What it became; undefined = taken out (or the lesson's recording cleared). */
  to?: StudentAttendance
}
export type LessonChangeInput = Omit<LessonChange, 'id'>

const same = (a?: StudentAttendance, b?: StudentAttendance) => a?.status === b?.status && !!a?.billable === !!b?.billable

/** What changed in a recorded lesson's attendance; nothing for a lesson recorded the first time. */
export function attendanceChanges(before: Session | undefined, after: Pick<Session, 'attendance'> | undefined, at: number): LessonChangeInput[] {
  if (!before) return []
  const ids = new Set([...Object.keys(before.attendance ?? {}), ...Object.keys(after?.attendance ?? {})])
  const out: LessonChangeInput[] = []
  for (const studentId of ids) {
    const from = before.attendance?.[studentId]
    const to = after?.attendance?.[studentId]
    if (same(from, to)) continue
    out.push({
      at,
      sessionId: before.id,
      groupId: before.groupId,
      date: before.date,
      ...(before.time ? { time: before.time } : {}),
      studentId,
      ...(from ? { from: { status: from.status, billable: !!from.billable } } : {}),
      ...(to ? { to: { status: to.status, billable: !!to.billable } } : {}),
    })
  }
  return out
}

const WORD: Record<AttendanceStatus, string> = { p: 'حضر', a: 'غاب', e: 'اعتذر' }

/** «حضر، بتتحسب» */
export function attendanceWord(a?: StudentAttendance): string {
  if (!a) return 'مش متسجل'
  if (a.status === 'p') return a.billable ? WORD.p : 'حضر، مش بتتحسب'
  return a.billable ? `${WORD[a.status]}، بتتحسب` : WORD[a.status]
}

/** Does the change move money (a lesson counted or not counted any more)? */
export const movesMoney = (c: Pick<LessonChange, 'from' | 'to'>) => !!c.from?.billable !== !!c.to?.billable
