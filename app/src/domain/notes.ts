import type { Session } from './attendance'
import { guessDirection, nextStart, rangeText, surahName, type Position, type Range } from './quran'

export type Rating = 'excellent' | 'very_good' | 'good' | 'needs_review'
export type HomeworkStatus = 'done' | 'partial' | 'no'
export type MistakeType = 'hifz' | 'tajweed' | 'pronunciation'

/** A place in the Quran the student got wrong in this lesson; `w` = word index in the ayah (from the mushaf). */
export type Mistake = {
  s: number
  a: number
  w?: number
  /** Last word of the phrase when one mistake covers words read together («ولقد تركناها»): `w` to `w2`, counted once. */
  w2?: number
  type: MistakeType
  note?: string
  /** Marked «repeated» by the teacher in the mushaf, whatever the rule says. */
  repeated?: boolean
  /** Older marks only: a tajweed rule picked with a colour brush. The colour now comes from the note. */
  rule?: string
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

/** Part of a surah, from one ayah to another. */
export type Passage = { s: number; from: number; to: number }

export type PartKey = 'memorize' | 'recite' | 'far'

/**
 * What a student has to prepare for a lesson: الجديد (new), الماضي القريب (recent review), الماضي البعيد (older review),
 * anything else in words. Each part may have several passages: the first in its own field, the others in `more`.
 */
export type Task = { memorize?: Range; recite?: Range; far?: Range; more?: Partial<Record<PartKey, Range[]>>; text?: string }

/** Every passage of one part of «المطلوب», in the order the teacher wrote them. */
export function partRanges(t: Pick<Task, PartKey | 'more'> | undefined, k: PartKey): Range[] {
  const first = t?.[k]
  return first ? [first, ...(t?.more?.[k] ?? [])] : []
}

/** The parts as the task stores them (the first passage of each in its own field), leaving out empty ones. */
export function taskParts(parts: Partial<Record<PartKey, Range[]>>): Pick<Task, PartKey | 'more'> {
  const out: Pick<Task, PartKey | 'more'> = {}
  const more: Partial<Record<PartKey, Range[]>> = {}
  for (const k of ['memorize', 'recite', 'far'] as const) {
    const list = parts[k] ?? []
    if (!list.length) continue
    out[k] = list[0]
    if (list.length > 1) more[k] = list.slice(1)
  }
  if (Object.keys(more).length) out.more = more
  return out
}

/** The three parts of «المطلوب», in order. */
export const TASK_PARTS = [
  ['memorize', 'الجديد'],
  ['recite', 'الماضي القريب'],
  ['far', 'الماضي البعيد'],
] as const

/** What the teacher writes about one student in one lesson. Every field is optional. */
export type LessonNote = {
  memorized?: Range
  reviewed?: Range
  rating?: Rating
  note?: string
  /** Homework given for the next lesson, in words. */
  homework?: string
  /** Homework given for the next lesson: what to memorise and what to recite. */
  next?: Pick<Task, PartKey | 'more'>
  /** How the previous homework went, checked in this lesson. */
  homeworkStatus?: HomeworkStatus
  mistakes?: Mistake[]
  /** Whole surahs that need reviewing again, not just certain words. */
  reviewSurahs?: number[]
  /** Parts of surahs that need reviewing again. */
  reviewPassages?: Passage[]
  /** What earlier lessons asked to review and was reviewed well in this one («54:9-12», «78» for a whole surah). */
  reviewDone?: string[]
  games?: GameResult[]
  /** The lesson's passage in the mushaf: it opens there and the rest is dimmed. */
  passage?: Passage
}

export const RATING_TEXT: Record<Rating, string> = {
  excellent: 'ممتاز',
  very_good: 'جيد جدًا',
  good: 'جيد',
  needs_review: 'يحتاج مراجعة',
}

export const MISTAKE_TEXT: Record<MistakeType, string> = { hifz: 'حفظ', tajweed: 'تجويد', pronunciation: 'نطق' }

/** The word indexes a mistake covers: none for a whole ayah, more than one for joined words. */
export function mistakeWords(m: Pick<Mistake, 'w' | 'w2'>): number[] {
  if (m.w === undefined) return []
  return Array.from({ length: Math.max(1, (m.w2 ?? m.w) - m.w + 1) }, (_, i) => m.w! + i)
}

/** Whether this mistake is on this word (alone or as part of joined words). */
export const coversWord = (m: Mistake, s: number, a: number, w: number) => m.s === s && m.a === a && m.w !== undefined && m.w <= w && w <= (m.w2 ?? m.w)

/** The words of a mistake as written in the mushaf, joined words together. */
export function phraseOf(m: Mistake, wordOf?: (s: number, a: number, w: number) => string | undefined): string | undefined {
  const words = mistakeWords(m)
    .map((w) => wordOf?.(m.s, m.a, w))
    .filter(Boolean)
  return words.length ? words.join(' ') : undefined
}

/**
 * Makes the words `from`..`to` of an ayah one mistake. Mistakes already on any of them are swallowed;
 * their note, colour and «repeated» mark are kept (the first one that has them).
 */
export function joinWords(list: Mistake[], at: { s: number; a: number; from: number; to: number }): Mistake[] {
  const inside = (m: Mistake) => m.s === at.s && m.a === at.a && m.w !== undefined && m.w <= at.to && (m.w2 ?? m.w) >= at.from
  const old = sortMistakes(list.filter(inside))
  const w = Math.min(at.from, ...old.map((m) => m.w!))
  const w2 = Math.max(at.to, ...old.map((m) => m.w2 ?? m.w!))
  const note = old.find((m) => m.note)?.note
  const rule = old.find((m) => m.rule)?.rule
  const joined: Mistake = {
    s: at.s,
    a: at.a,
    w,
    ...(w2 > w ? { w2 } : {}),
    type: old[0]?.type ?? 'hifz',
    ...(note ? { note } : {}),
    ...(rule ? { rule } : {}),
    ...(old.some((m) => m.repeated) ? { repeated: true } : {}),
  }
  return [...list.filter((m) => !inside(m)), joined]
}

/** Two separate mistakes on words next to each other, one of them on this word: maybe one mistake. */
export function neighbourMistake(list: Mistake[], s: number, a: number, w: number): { from: number; to: number } | undefined {
  const here = list.find((m) => coversWord(m, s, a, w))
  if (!here) return undefined
  const start = here.w!
  const end = here.w2 ?? start
  const before = list.find((m) => m !== here && coversWord(m, s, a, start - 1))
  if (before) return { from: before.w!, to: end }
  const after = list.find((m) => m !== here && coversWord(m, s, a, end + 1))
  return after ? { from: start, to: after.w2 ?? after.w! } : undefined
}

/** What needs reviewing beyond single places: «سورة النبأ كلها»، «سورة النبأ من آية ٥ لآية ١٠», in mushaf order. */
export function reviewParts(note: Pick<LessonNote, 'reviewSurahs' | 'reviewPassages'> | undefined): string[] {
  const parts = [
    ...(note?.reviewSurahs ?? []).map((s) => ({ s, from: 0, text: `سورة ${surahName(s)} كلها` })),
    ...(note?.reviewPassages ?? []).map((p) => ({ s: p.s, from: p.from, text: passageLabel(p) })),
  ]
  return parts.sort((x, y) => x.s - y.s || x.from - y.from).map((x) => x.text)
}

const ar = (n: number) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
export const passageLabel = (p: Passage) => `سورة ${surahName(p.s)} ${p.from === p.to ? `آية ${ar(p.from)}` : `من آية ${ar(p.from)} لآية ${ar(p.to)}`}`

/** Something an earlier lesson left to review: a whole surah (no passage) or part of one. */
export type ReviewItem = { key: string; s: number; passage?: Passage; text: string; since: string }

export const reviewKey = (x: number | Passage) => (typeof x === 'number' ? String(x) : `${x.s}:${x.from}-${x.to}`)

/** What lessons before `before` (a date) asked this student to review and no lesson has ticked off yet, in mushaf order. */
export function reviewDue(sessions: Session[], studentId: string, before: string): ReviewItem[] {
  const due = new Map<string, ReviewItem>()
  for (const { date, note } of earlierNotes(sessions, studentId, before)) {
    // Ticked off first: a lesson can also ask for the same part again.
    for (const k of note.reviewDone ?? []) due.delete(k)
    for (const s of note.reviewSurahs ?? []) due.set(reviewKey(s), { key: reviewKey(s), s, text: `سورة ${surahName(s)} كلها`, since: date })
    for (const p of note.reviewPassages ?? []) due.set(reviewKey(p), { key: reviewKey(p), s: p.s, passage: p, text: passageLabel(p), since: date })
  }
  return [...due.values()].sort((x, y) => x.s - y.s || (x.passage?.from ?? 0) - (y.passage?.from ?? 0))
}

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

/** The homework written in a lesson's note, for the next lesson. */
export function noteTask(note: Pick<LessonNote, 'homework' | 'next'> | undefined): Task {
  const text = note?.homework?.trim()
  return { ...note?.next, ...(text ? { text } : {}) }
}

export const hasTask = (t: Task | undefined): boolean => !!(t?.memorize || t?.recite || t?.far || t?.text)

/** «الجديد النبأ ٢١–٣٠، الماضي القريب النبأ ١–٢٠، الماضي البعيد عبس، التجويد» */
export const taskText = (t: Task): string =>
  [
    ...TASK_PARTS.map(([k, label]) => {
      const list = partRanges(t, k)
      return list.length > 0 && `${label} ${list.map(rangeText).join(' و')}`
    }),
    t.text,
  ]
    .filter(Boolean)
    .join('، ')

/**
 * What the student has to prepare for the lesson on `date`: the latest homework given in a lesson before it,
 * or what the teacher wrote by hand since (kept on the student, for the lesson of that day).
 */
export function taskFor(sessions: Session[], student: { id: string; task?: Task & { date: string } }, date: string): (Task & { date: string }) | undefined {
  const last = earlierNotes(sessions, student.id, date)
    .filter((x) => hasTask(noteTask(x.note)))
    .at(-1)
  const byHand = student.task && student.task.date <= date && !(last && last.date >= student.task.date) ? student.task : undefined
  if (byHand) return hasTask(byHand) ? byHand : undefined
  return last ? { ...noteTask(last.note), date: last.date } : undefined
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
      for (const w of mistakeWords(x)) {
        const k = `${x.s}:${x.a}:${w}`
        if (cleared[k] && s.date <= cleared[k]) continue
        m.set(k, (m.get(k) ?? 0) + 1)
      }
    }
  }
  return m
}

/** Toggle a word mistake in a lesson's list: same word and type removes it (joined words together), another type replaces it. */
export function toggleWordMistake(list: Mistake[], m: Required<Pick<Mistake, 's' | 'a' | 'w' | 'type'>>): Mistake[] {
  const same = (x: Mistake) => coversWord(x, m.s, m.a, m.w)
  const existing = list.find(same)
  const rest = list.filter((x) => !same(x))
  return existing?.type === m.type ? rest : [...rest, m]
}

/**
 * When a mistake counts as «repeated»: the same word (or the same ayah) was wrong in at least `times`
 * earlier lessons. `on: false` turns the mark off. `text` is what is written beside it.
 */
export type RepeatRule = { on: boolean; by: 'word' | 'ayah'; times: number; text: string }
export const DEFAULT_REPEAT: RepeatRule = { on: true, by: 'ayah', times: 1, text: '⚠️⚠️ غلطة متكررة' }

/** The saved rule with the defaults filled in. */
export const repeatRule = (r?: Partial<RepeatRule>): RepeatRule => ({ ...DEFAULT_REPEAT, ...r, text: r?.text?.trim() || DEFAULT_REPEAT.text })

/**
 * Whether each of today's mistakes is repeated: counted in lessons before `date` only. By word, a mistake
 * marked on a whole ayah (no word) is compared by ayah.
 */
export function repeatChecker(sessions: Session[], studentId: string, date: string, rule: RepeatRule): (m: Pick<Mistake, 's' | 'a' | 'w' | 'w2' | 'repeated'>) => boolean {
  // The teacher's own mark always counts.
  if (!rule.on) return (m) => !!m.repeated
  const ayahs = new Map<string, number>()
  const words = new Map<string, number>()
  for (const s of sessions) {
    if (s.date >= date) continue
    const seenA = new Set<string>()
    const seenW = new Set<string>()
    for (const x of s.notes?.[studentId]?.mistakes ?? []) {
      seenA.add(`${x.s}:${x.a}`)
      for (const w of mistakeWords(x)) seenW.add(`${x.s}:${x.a}:${w}`)
    }
    // Each lesson counts once, however many marks it had on the ayah.
    for (const k of seenA) ayahs.set(k, (ayahs.get(k) ?? 0) + 1)
    for (const k of seenW) words.set(k, (words.get(k) ?? 0) + 1)
  }
  const need = Math.max(1, rule.times)
  return (m) =>
    !!m.repeated ||
    (rule.by === 'word' && m.w !== undefined ? Math.max(...mistakeWords(m).map((w) => words.get(`${m.s}:${m.a}:${w}`) ?? 0)) : (ayahs.get(`${m.s}:${m.a}`) ?? 0)) >= need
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
export type MistakeLogEntry = { sessionId: string; date: string; mistakes: Mistake[]; reviewSurahs: number[]; reviewPassages: Passage[] }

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
    const reviewPassages = (n.reviewPassages ?? []).filter((p) => opts.surah === undefined || p.s === opts.surah)
    if (mistakes.length || reviewSurahs.length || reviewPassages.length) out.push({ sessionId: x.id, date: x.date, mistakes, reviewSurahs, reviewPassages })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** Mistakes in the student's last lesson before `date` that they attended, or undefined when there is none. */
export function previousMistakeCount(sessions: Session[], studentId: string, date: string): number | undefined {
  const last = sessions.filter((x) => x.date < date && x.attendance[studentId]?.status === 'p').sort((a, b) => b.date.localeCompare(a.date))[0]
  return last ? (last.notes?.[studentId]?.mistakes?.length ?? 0) : undefined
}

/**
 * Students who came to their latest lesson (from `since` to `until`) and were given no «المطلوب» for the next one:
 * nothing in that lesson's note and nothing written by hand since. Latest first.
 */
export function missingTasks<S extends { id: string; status: string; task?: Task & { date: string } }>(
  sessions: Session[],
  students: S[],
  since: string,
  until: string,
): { student: S; session: Session }[] {
  const out: { student: S; session: Session }[] = []
  for (const st of students) {
    if (st.status !== 'active') continue
    const last = sessions
      .filter((x) => x.date >= since && x.date <= until && x.attendance[st.id]?.status === 'p')
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))[0]
    if (!last) continue
    if (hasTask(noteTask(last.notes?.[st.id]))) continue
    if (st.task && st.task.date > last.date && hasTask(st.task)) continue
    out.push({ student: st, session: last })
  }
  return out.sort((a, b) => b.session.date.localeCompare(a.session.date) || a.student.id.localeCompare(b.student.id))
}

/** One passage to recite in a lesson, in order: الجديد first, then الماضي القريب, then الماضي البعيد. */
export type ReciteStep = { k: PartKey; label: string; range: Range; text: string }

/** What was asked for this lesson, passage by passage, in the order it is recited. */
export function recitePlan(t: Pick<Task, PartKey | 'more'> | undefined): ReciteStep[] {
  return TASK_PARTS.flatMap(([k, label]) => partRanges(t, k).map((range) => ({ k, label, range, text: rangeText(range) })))
}

/** The mushaf's address for a passage: its first ayah, and its last when it is in one surah. */
export function passageQuery(r: Range): Record<string, string> {
  return { s: String(r.from.s), a: String(r.from.a), ...(r.to.s === r.from.s ? { to: String(r.to.a) } : {}) }
}
