import type { TajweedRule } from './tajweed'
import type { Session } from './attendance'
import { guessDirection, nextStart, type Position, type Range } from './quran'

export type Rating = 'excellent' | 'very_good' | 'good' | 'needs_review'
export type HomeworkStatus = 'done' | 'partial' | 'no'
export type MistakeType = 'hifz' | 'tajweed' | 'pronunciation'

/** A place in the Quran the student got wrong in this lesson; `w` = word index in the ayah (from the mushaf). */
export type Mistake = {
  s: number
  a: number
  w?: number
  type: MistakeType
  note?: string
  /** A tajweed rule to watch on this word («خد بالك، هنا غنة»); shown in that rule's colour. */
  rule?: TajweedRule
}

/** One game played in the lesson: answers judged right, right with help, and wrong. */
export type GameResult = {
  game: string
  title: string
  at: number
  ok: number
  help: number
  bad: number
  surahs: number[]
  /** Places to review (missed or helped), e.g. «النبأ ٥». */
  review: string[]
}

/** What the teacher writes about one student in one lesson. Every field is optional. */
export type LessonNote = {
  memorized?: Range
  reviewed?: Range
  rating?: Rating
  note?: string
  /** Homework given for the next lesson. */
  homework?: string
  /** How the previous homework went, checked in this lesson. */
  homeworkStatus?: HomeworkStatus
  mistakes?: Mistake[]
  /** Whole surahs that need reviewing again, not just certain words. */
  reviewSurahs?: number[]
  games?: GameResult[]
}

export const RATING_TEXT: Record<Rating, string> = {
  excellent: 'ممتاز',
  very_good: 'جيد جدًا',
  good: 'جيد',
  needs_review: 'يحتاج مراجعة',
}

export const MISTAKE_TEXT: Record<MistakeType, string> = { hifz: 'حفظ', tajweed: 'تجويد', pronunciation: 'نطق' }

/** Mistakes in mushaf order: by surah, then ayah, then word. */
export function sortMistakes(list: Mistake[]): Mistake[] {
  return [...list].sort((x, y) => x.s - y.s || x.a - y.a || (x.w ?? -1) - (y.w ?? -1))
}

export const HOMEWORK_TEXT: Record<HomeworkStatus, string> = { done: 'اتعمل', partial: 'جزء منه', no: 'ما اتعملش' }

/** This student's notes from lessons before `date`, oldest first. */
function earlierNotes(sessions: Session[], studentId: string, date: string): { date: string; note: LessonNote }[] {
  return sessions
    .filter((s) => s.date < date && s.notes?.[studentId])
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({ date: s.date, note: s.notes![studentId] }))
}

/** Where new memorisation should start in a lesson on `date`, from the student's history. */
export function suggestedStart(sessions: Session[], studentId: string, date: string): Position | undefined {
  const ranges = earlierNotes(sessions, studentId, date)
    .map((x) => x.note.memorized)
    .filter((r): r is Range => !!r)
  const last = ranges.at(-1)
  if (!last) return undefined
  return nextStart(last.to, guessDirection(ranges.map((r) => r.from)))
}

/** The latest homework given before `date`. */
export function previousHomework(sessions: Session[], studentId: string, date: string): { date: string; text: string } | undefined {
  const withHomework = earlierNotes(sessions, studentId, date).filter((x) => x.note.homework?.trim())
  const last = withHomework.at(-1)
  return last ? { date: last.date, text: last.note.homework!.trim() } : undefined
}

/** How many times each ayah was a mistake for this student, across all lessons. Key: "s:a". */
export function mistakeCounts(sessions: Session[], studentId: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sessions) {
    for (const x of s.notes?.[studentId]?.mistakes ?? []) {
      const k = `${x.s}:${x.a}`
      m.set(k, (m.get(k) ?? 0) + 1)
    }
  }
  return m
}

/**
 * How many lessons had a mistake on each word, for this student. Key: "s:a:w". Optionally skip one session.
 * Words the teacher cleared only count lessons after the day they were cleared.
 */
export function wordMistakeCounts(sessions: Session[], studentId: string, skipSessionId?: string, cleared: Record<string, string> = {}): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sessions) {
    if (s.id === skipSessionId) continue
    for (const x of s.notes?.[studentId]?.mistakes ?? []) {
      if (x.w === undefined) continue
      const k = `${x.s}:${x.a}:${x.w}`
      if (cleared[k] && s.date <= cleared[k]) continue
      m.set(k, (m.get(k) ?? 0) + 1)
    }
  }
  return m
}

/**
 * Toggle a word mistake in a lesson's list: the same word with the same type and rule removes it;
 * another type or rule replaces it (keeping its note).
 */
export function toggleWordMistake(list: Mistake[], m: Required<Pick<Mistake, 's' | 'a' | 'w' | 'type'>> & Pick<Mistake, 'rule'>): Mistake[] {
  const same = (x: Mistake) => x.s === m.s && x.a === m.a && x.w === m.w
  const existing = list.find(same)
  const rest = list.filter((x) => !same(x))
  if (existing && existing.type === m.type && (existing.rule ?? undefined) === (m.rule ?? undefined)) return rest
  const next: Mistake = { s: m.s, a: m.a, w: m.w, type: m.type, ...(m.rule ? { rule: m.rule } : {}), ...(existing?.note ? { note: existing.note } : {}) }
  return [...rest, next]
}

/** Ayahs with mistakes in two or more lessons, most frequent first. */
export function repeatedMistakes(sessions: Session[], studentId: string): { s: number; a: number; count: number }[] {
  return [...mistakeCounts(sessions, studentId)]
    .filter(([, n]) => n >= 2)
    .map(([k, count]) => {
      const [s, a] = k.split(':').map(Number)
      return { s, a, count }
    })
    .sort((x, y) => y.count - x.count || x.s - y.s || x.a - y.a)
}

/** One earlier lesson's mistakes for a student, for the log shown while reciting. */
export type MistakeLogEntry = { sessionId: string; date: string; mistakes: Mistake[]; reviewSurahs: number[] }

/**
 * Lessons with mistakes or whole surahs to review for this student, newest first.
 * With `surah`, only what is in that surah. `skipSessionId` leaves out the lesson being recorded.
 */
export function mistakeLog(sessions: Session[], studentId: string, opts: { surah?: number; skipSessionId?: string } = {}): MistakeLogEntry[] {
  const out: MistakeLogEntry[] = []
  for (const x of sessions) {
    if (x.id === opts.skipSessionId) continue
    const n = x.notes?.[studentId]
    if (!n) continue
    const mistakes = sortMistakes((n.mistakes ?? []).filter((m) => opts.surah === undefined || m.s === opts.surah))
    const reviewSurahs = (n.reviewSurahs ?? []).filter((s) => opts.surah === undefined || s === opts.surah)
    if (mistakes.length || reviewSurahs.length) out.push({ sessionId: x.id, date: x.date, mistakes, reviewSurahs })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** Mistakes in the student's last lesson before `date` that they attended, or undefined when there is none. */
export function previousMistakeCount(sessions: Session[], studentId: string, date: string): number | undefined {
  const last = sessions.filter((x) => x.date < date && x.attendance[studentId]?.status === 'p').sort((a, b) => b.date.localeCompare(a.date))[0]
  return last ? (last.notes?.[studentId]?.mistakes?.length ?? 0) : undefined
}
