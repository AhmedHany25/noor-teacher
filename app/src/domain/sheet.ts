import type { Session } from './attendance'
import { billableKeyed } from './dues'
import { addDays, inLesson, occurrencesOn, type Group, type Occurrence } from './schedule'
import type { Student } from './student'

/**
 * The teacher's own sheet (users/{uid}/sheet/{studentId_date}): the lessons each student took, marked by hand,
 * apart from the lessons recorded in the app. The account still counts the recorded lessons; the sheet is
 * the teacher's check on them, and where the two differ the app shows it to be put right.
 */
export type SheetEntry = { id: string; studentId: string; date: string; count: number; at: number }
export type SheetEntryInput = Omit<SheetEntry, 'id'>

export const sheetEntryId = (studentId: string, date: string) => `${studentId}_${date}`

/** The first day on the sheet: the comparison starts there. */
export const sheetStart = (entries: Pick<SheetEntry, 'date'>[]) => entries.reduce<string | undefined>((m, e) => (!m || e.date < m ? e.date : m), undefined)

/** Every day of the month, «2026-12-01» … */
export function monthDays(month: string): string[] {
  const out: string[] = []
  for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) out.push(d)
  return out
}

/** Counted lessons of each student on each day of the month, from the recorded lessons. */
export function countedByDay(students: Student[], sessions: Session[], groups: Group[], month: string): Map<string, Map<string, number>> {
  const inMonth = sessions.filter((s) => s.date.startsWith(month))
  const out = new Map<string, Map<string, number>>()
  for (const s of students) {
    const days = new Map<string, number>()
    for (const l of billableKeyed(s, inMonth, groups)) if (!l.key.endsWith('|opening')) days.set(l.date, (days.get(l.date) ?? 0) + l.lessons)
    out.set(s.id, days)
  }
  return out
}

export type SheetConflict = {
  studentId: string
  date: string
  /** On the sheet. */
  sheet: number
  /** Recorded and counted in the app. */
  lessons: number
  /** The student's lesson on the schedule that day (to record it, or open it). */
  occ?: Occurrence
  /** That lesson is recorded already (but not counted). */
  recorded: boolean
}

/**
 * Where the sheet and the recorded lessons differ, newest first: from the first day marked on the sheet
 * (days before the teacher started it are not compared) up to `until`.
 */
export function sheetConflicts(input: {
  students: Student[]
  sessions: Session[]
  groups: Group[]
  entries: SheetEntry[]
  month: string
  until: string
}): SheetConflict[] {
  const { students, sessions, groups, entries, month, until } = input
  const from = sheetStart(entries)
  if (!from) return []
  const counted = countedByDay(students, sessions, groups, month)
  const ids = new Set(sessions.map((s) => s.id))
  const out: SheetConflict[] = []
  for (const s of students) {
    const mine = entries.filter((e) => e.studentId === s.id && e.date.startsWith(month))
    const days = new Set([...mine.map((e) => e.date), ...(counted.get(s.id)?.keys() ?? [])])
    for (const date of [...days].sort()) {
      if (date > until || date < from) continue
      const sheet = mine.find((e) => e.date === date)?.count ?? 0
      const lessons = counted.get(s.id)?.get(date) ?? 0
      if (sheet === lessons) continue
      const occ = occurrencesOn(groups, date).find((o) => !o.cancelledBy && inLesson(groups, o, s.id))
      out.push({ studentId: s.id, date, sheet, lessons, ...(occ ? { occ } : {}), recorded: !!occ && ids.has(`${occ.groupId}_${date}`) })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId))
}

/** Days the student has a lesson on the schedule (a hint while filling the sheet). */
export function scheduledDays(studentId: string, groups: Group[], month: string): Set<string> {
  const out = new Set<string>()
  for (const d of monthDays(month)) if (occurrencesOn(groups, d).some((o) => !o.cancelledBy && inLesson(groups, o, studentId))) out.add(d)
  return out
}
