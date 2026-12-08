/**
 * Monthly ratings of each student: attendance (from recorded attendance) and level (from the mistakes
 * marked in the mushaf), ranked across students, and each student's level month by month.
 */
import type { Session } from './attendance'

export type AttendanceRating = { present: number; recorded: number; pct: number }
export type LevelRating = { lessons: number; mistakes: number; pct: number }

const inMonth = (s: Session, month: string) => s.date.startsWith(month)

/** Lessons recorded for the student in the month (attended, absent or excused) and how many they attended. */
export function attendanceRating(sessions: Session[], studentId: string, month: string): AttendanceRating | undefined {
  let present = 0
  let recorded = 0
  for (const s of sessions) {
    const a = s.attendance[studentId]
    if (!a || !inMonth(s, month)) continue
    recorded++
    if (a.status === 'p') present++
  }
  return recorded ? { present, recorded, pct: Math.round((present / recorded) * 100) } : undefined
}

/** How many level points one mistake per lesson takes off. Temporary until the way of measuring is agreed. */
export const POINTS_PER_MISTAKE = 10

/**
 * The level for a number of mistakes over some attended lessons: 100% with no mistakes, and
 * POINTS_PER_MISTAKE less for each mistake per lesson on average, never below 0.
 * The one place to change when the way of measuring the level is decided.
 */
export function levelPct(mistakes: number, lessons: number): number {
  if (!lessons) return 0
  return Math.max(0, Math.round(100 - (mistakes / lessons) * POINTS_PER_MISTAKE))
}

/** The student's level in a month, from the lessons they attended; undefined when they attended none. */
export function levelRating(sessions: Session[], studentId: string, month: string): LevelRating | undefined {
  let lessons = 0
  let mistakes = 0
  for (const s of sessions) {
    if (s.attendance[studentId]?.status !== 'p' || !inMonth(s, month)) continue
    lessons++
    mistakes += s.notes?.[studentId]?.mistakes?.length ?? 0
  }
  return lessons ? { lessons, mistakes, pct: levelPct(mistakes, lessons) } : undefined
}

/** Months ("YYYY-MM") with attended lessons for the student, oldest first. */
function attendedMonths(sessions: Session[], studentId: string): string[] {
  const set = new Set<string>()
  for (const s of sessions) if (s.attendance[studentId]?.status === 'p') set.add(s.date.slice(0, 7))
  return [...set].sort()
}

/** The student's level month by month, from the first month they attended up to `until`. */
export function levelHistory(sessions: Session[], studentId: string, until: string): { month: string; level: LevelRating }[] {
  return attendedMonths(sessions, studentId)
    .filter((m) => m <= until)
    .map((month) => ({ month, level: levelRating(sessions, studentId, month)! }))
}

/** Where the student started and where they are now: the first and the latest month with lessons. */
export function progressOf(
  sessions: Session[],
  studentId: string,
  until: string,
): { first: { month: string; pct: number }; last: { month: string; pct: number }; change: number } | undefined {
  const h = levelHistory(sessions, studentId, until)
  if (!h.length) return undefined
  const first = { month: h[0].month, pct: h[0].level.pct }
  const last = { month: h[h.length - 1].month, pct: h[h.length - 1].level.pct }
  return { first, last, change: last.pct - first.pct }
}

/** Ranks rows from the highest value down; ties keep a shared place (1, 2, 2, 4) and are ordered by name. */
export function rank<T extends { name: string; value: number }>(rows: T[]): (T & { place: number })[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'ar'))
  let place = 0
  return sorted.map((r, i) => {
    if (i === 0 || r.value !== sorted[i - 1].value) place = i + 1
    return { ...r, place }
  })
}
