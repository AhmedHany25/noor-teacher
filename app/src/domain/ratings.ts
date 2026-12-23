/**
 * Monthly ratings of each student: attendance (from recorded attendance) and level (each lesson scored
 * from the teacher's rating and the mistakes marked in the mushaf, averaged like a school grade),
 * ranked across students, and each student's level month by month and overall.
 */
import type { Session } from './attendance'
import { addDays, inLesson, occurrencesOn, type Group } from './schedule'
import type { LessonNote, Rating } from './notes'
import { toArabicDigits } from '../lib/format'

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

/** Each lesson's rating as a score, like a mark at school. */
export const RATING_SCORE: Record<Rating, number> = { excellent: 100, very_good: 85, good: 70, needs_review: 50 }

/** How many points one mistake takes off the lesson's mistakes score. */
export const POINTS_PER_MISTAKE = 10

/**
 * One attended lesson's score out of 100: half from the rating the teacher gave, half from the
 * mistakes (100 with none, POINTS_PER_MISTAKE less for each); from the mistakes alone when not rated.
 */
export function lessonScore(note: Pick<LessonNote, 'rating' | 'mistakes'> | undefined): number {
  const fromMistakes = Math.max(0, 100 - (note?.mistakes?.length ?? 0) * POINTS_PER_MISTAKE)
  const rating = note?.rating ? RATING_SCORE[note.rating] : undefined
  return rating === undefined ? fromMistakes : Math.round((rating + fromMistakes) / 2)
}

/** The grade for an average, as at school. */
export function gradeOf(pct: number): string {
  return pct >= 90 ? 'ممتاز' : pct >= 80 ? 'جيد جدًا' : pct >= 65 ? 'جيد' : pct >= 50 ? 'مقبول' : 'ضعيف'
}

/** The average score of the student's attended lessons that `pick` keeps; undefined with none. */
function average(sessions: Session[], studentId: string, pick: (s: Session) => boolean): LevelRating | undefined {
  let lessons = 0
  let mistakes = 0
  let total = 0
  for (const s of sessions) {
    if (s.attendance[studentId]?.status !== 'p' || !pick(s)) continue
    const note = s.notes?.[studentId]
    lessons++
    mistakes += note?.mistakes?.length ?? 0
    total += lessonScore(note)
  }
  return lessons ? { lessons, mistakes, pct: Math.round(total / lessons) } : undefined
}

/** The student's level in a month: the average of that month's lessons. */
export function levelRating(sessions: Session[], studentId: string, month: string): LevelRating | undefined {
  return average(sessions, studentId, (s) => inMonth(s, month))
}

/** The cumulative level, like a grade point average: every lesson from the first one to the end of `until`. */
export function cumulativeLevel(sessions: Session[], studentId: string, until: string): LevelRating | undefined {
  return average(sessions, studentId, (s) => s.date.slice(0, 7) <= until)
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

/**
 * Ranks rows from the highest value down, and on the same value by `then` (more lessons first, so 4 of 4
 * comes before 1 of 1); rows equal in both keep a shared place (1, 2, 2, 4) and are ordered by name.
 */
export function rank<T extends { name: string; value: number; then?: number }>(rows: T[]): (T & { place: number })[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value || (b.then ?? 0) - (a.then ?? 0) || a.name.localeCompare(b.name, 'ar'))
  let place = 0
  return sorted.map((r, i) => {
    const p = sorted[i - 1]
    if (i === 0 || r.value !== p.value || (r.then ?? 0) !== (p.then ?? 0)) place = i + 1
    return { ...r, place }
  })
}

/** «حصة واحدة», «حصتين», «٣ حصص», «١١ حصة». */
export const lessonsWord = (n: number) => (n === 1 ? 'حصة واحدة' : n === 2 ? 'حصتين' : `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'حصص' : 'حصة'}`)
/** «وحصة زيادة», «وحصتين زيادة», «و٣ حصص زيادة». */
export const extraWord = (n: number) => (n === 1 ? 'وحصة زيادة' : n === 2 ? 'وحصتين زيادة' : `و${toArabicDigits(n)} ${n <= 10 ? 'حصص' : 'حصة'} زيادة`)
/** «مفيش غلطات», «غلطة واحدة», «غلطتين», «٣ غلطات», «١١ غلطة». */
export const mistakesWord = (n: number) => (n === 0 ? 'مفيش غلطات' : n === 1 ? 'غلطة واحدة' : n === 2 ? 'غلطتين' : `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'غلطات' : 'غلطة'}`)

/**
 * The student's lessons in a month: how many make the month (`planned`) and what became of them.
 * `extra`: attended beyond the package (a ninth lesson in a long month), not part of `present`.
 */
export type MonthLessons = { planned: number; present: number; absent: number; excused: number; left: number; extra: number }

/**
 * The month is the student's package, `size` lessons (see monthSize in dues), however long the calendar month is.
 * An excused lesson is still owed, so it does not use up the package. With no package (`size` 0), it is the
 * lessons on the student's schedule in the month (not cancelled by the teacher) and how each went:
 * attended, absent, excused (or cancelled by the student), or still to come / not recorded yet.
 */
export function monthLessons(groups: Group[], sessions: Session[], studentId: string, month: string, size = 0): MonthLessons | undefined {
  const mine = groups.filter((g) => g.studentIds.includes(studentId) || Object.values(g.swaps ?? {}).some((w) => w.to === studentId))
  const seen = new Set<string>()
  const out: MonthLessons = { planned: 0, present: 0, absent: 0, excused: 0, left: 0, extra: 0 }
  for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) {
    for (const o of occurrencesOn(mine, d)) {
      if (o.cancelledBy === 'teacher' || !inLesson(mine, o, studentId)) continue
      const id = `${o.groupId}_${o.date}`
      if (seen.has(id)) continue
      seen.add(id)
      out.planned++
      const a = sessions.find((s) => s.id === id)?.attendance[studentId]
      if (o.cancelledBy === 'student' || a?.status === 'e') out.excused++
      else if (a?.status === 'p') out.present++
      else if (a?.status === 'a') out.absent++
      else out.left++
    }
  }
  // Lessons recorded outside the schedule (an old group, a makeup) still count.
  for (const s of sessions) {
    const a = s.attendance[studentId]
    if (!a || !s.date.startsWith(month) || seen.has(s.id)) continue
    out.planned++
    out[a.status === 'p' ? 'present' : a.status === 'a' ? 'absent' : 'excused']++
  }
  if (!out.planned) return undefined
  if (!size) return out
  const extra = Math.min(out.present, Math.max(0, out.present + out.absent - size))
  const present = out.present - extra
  return { ...out, planned: size, present, extra, left: Math.max(0, size - present - out.absent) }
}
