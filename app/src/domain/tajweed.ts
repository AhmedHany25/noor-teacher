/**
 * The student's own teaching mushaf. A mistake is a tap on the word; the note the teacher picks for
 * it («غنة بمقدار حركتين», «إدغام», …) gives the word its colour, and the noted words of a surah are
 * gathered into what to focus on when reviewing it. Ready notes come with colours; the teacher can add
 * their own, each with a colour.
 */
import type { Session } from './attendance'
import { mistakeWords, sortMistakes, type Mistake } from './notes'

/** A ready note and the colour it gives the word. */
export type NoteKind = { text: string; color: string }

/** The colour of a mistake with no ready note: the plain red mistake. */
export const MISTAKE_COLOR = '#d64541'

export const BUILTIN_NOTES: NoteKind[] = [
  { text: 'غنة بمقدار حركتين', color: '#1f9d55' },
  { text: 'مد بمقدار ٤ أو ٥ حركات', color: '#ec4899' },
  { text: 'مد بمقدار ٦ حركات', color: '#c026d3' },
  { text: 'إخفاء', color: '#9333ea' },
  { text: 'إدغام', color: '#2563eb' },
  { text: 'إظهار', color: '#b7791f' },
  { text: 'إقلاب', color: '#0891b2' },
  { text: 'قلقلة', color: '#ea580c' },
  { text: 'تفخيم', color: '#b45309' },
  { text: 'ترقيق', color: '#64748b' },
  { text: 'بالفتح', color: '#e11d48' },
  { text: 'بالضم', color: '#e11d48' },
  { text: 'بالكسر', color: '#e11d48' },
  { text: 'بالسكون', color: '#e11d48' },
  { text: 'بالشدة', color: '#e11d48' },
]

/** Colours offered for the teacher's own notes. */
export const NOTE_COLORS = ['#1f9d55', '#2563eb', '#9333ea', '#0891b2', '#ea580c', '#db2777', '#b45309', '#b7791f', '#64748b', '#e11d48']

/** The ready notes: the teacher's own first (they win over a built-in with the same words), then the built-ins. */
export function noteKinds(own: NoteKind[] | undefined): NoteKind[] {
  const mine = (own ?? []).filter((k) => k.text.trim())
  return [...mine, ...BUILTIN_NOTES.filter((b) => !mine.some((m) => m.text.trim() === b.text))]
}

/** Older marks made with a rule brush (a short while in December 2026) keep their colour and name. */
const LEGACY_RULES: Record<string, NoteKind> = {
  ghunna: { text: 'غنة', color: '#1f9d55' },
  idgham: { text: 'إدغام', color: '#2563eb' },
  ikhfa: { text: 'إخفاء', color: '#9333ea' },
  iqlab: { text: 'إقلاب', color: '#0891b2' },
  qalqala: { text: 'قلقلة', color: '#ea580c' },
  madd: { text: 'مد', color: '#db2777' },
  tafkhim: { text: 'تفخيم', color: '#b45309' },
}

/** The colour and the name of what to watch on a mistake, from its note when that is a ready note. */
export function markOf(m: Pick<Mistake, 'note' | 'rule'>, kinds: NoteKind[]): NoteKind | undefined {
  const note = m.note?.trim()
  const kind = note ? kinds.find((k) => k.text.trim() === note) : undefined
  if (kind) return kind
  return m.rule ? LEGACY_RULES[m.rule] : undefined
}

/** A mistake's note without labels: an old rule mark's name, then the teacher's note («غنة، مدها حركتين»). */
export function plainNote(m: Pick<Mistake, 'rule' | 'note'>): string | undefined {
  const rule = m.rule ? LEGACY_RULES[m.rule]?.text : undefined
  return [rule, m.note?.trim()].filter(Boolean).join('، ') || undefined
}

/** What to show under a mistake: an old rule mark («خد بالك: غنة»), then the teacher's note. */
export function noteText(m: Pick<Mistake, 'rule' | 'note'>): string | undefined {
  const note = m.note?.trim()
  const rule = m.rule ? LEGACY_RULES[m.rule] : undefined
  const parts = [rule ? `خد بالك: ${rule.text}` : '', note ? `ملاحظة: ${note}` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : undefined
}

/** A word's colour; joined words share one: the first carries `w2`, the others are `joined`. */
export type WordMark = NoteKind & { w2?: number; joined?: true }

/**
 * What to watch on each word for this student (key "s:a:w"): the latest lesson's ready note there,
 * skipping one lesson if asked. Words the teacher cleared keep only marks made after that day.
 */
export function wordMarks(sessions: Session[], studentId: string, kinds: NoteKind[], skipSessionId?: string, cleared: Record<string, string> = {}): Map<string, WordMark> {
  const out = new Map<string, { kind: WordMark; date: string }>()
  for (const s of sessions) {
    if (s.id === skipSessionId) continue
    for (const m of s.notes?.[studentId]?.mistakes ?? []) {
      if (m.w === undefined) continue
      const kind = markOf(m, kinds)
      if (!kind) continue
      const words = mistakeWords(m)
      for (const w of words) {
        const k = `${m.s}:${m.a}:${w}`
        if (cleared[k] && s.date <= cleared[k]) continue
        const old = out.get(k)
        const mark: WordMark = words.length === 1 ? kind : w === m.w ? { ...kind, w2: m.w2 } : { ...kind, joined: true }
        if (!old || old.date <= s.date) out.set(k, { kind: mark, date: s.date })
      }
    }
  }
  return new Map([...out].map(([k, v]) => [k, v.kind]))
}

/** One note's places in a surah, in mushaf order. */
export type NoteFocus = { kind: NoteKind; places: { a: number; w: number; w2?: number }[] }

/** A surah's marked words grouped by note, most places first; each word (or joined words) once. */
export function surahFocus(marks: Map<string, WordMark>, surah: number): NoteFocus[] {
  const by = new Map<string, NoteFocus>()
  for (const [k, kind] of marks) {
    const [s, a, w] = k.split(':').map(Number)
    if (s !== surah || kind.joined) continue
    const { w2, joined: _j, ...plain } = kind
    const row = by.get(kind.text) ?? { kind: plain, places: [] }
    row.places.push(w2 === undefined ? { a, w } : { a, w, w2 })
    by.set(kind.text, row)
  }
  return [...by.values()]
    .map((f) => ({ ...f, places: f.places.sort((x, y) => x.a - y.a || x.w - y.w) }))
    .sort((x, y) => y.places.length - x.places.length || x.places[0].a - y.places[0].a)
}

/** A lesson's ready notes by surah, for the message: «سورة النبأ: غنة بمقدار حركتين (٢)، إدغام (١)». */
export function lessonFocusSummary(mistakes: Mistake[], kinds: NoteKind[]): { s: number; notes: { text: string; count: number }[] }[] {
  const out: { s: number; notes: { text: string; count: number }[] }[] = []
  for (const m of sortMistakes(mistakes)) {
    const kind = markOf(m, kinds)
    if (!kind) continue
    let row = out.find((x) => x.s === m.s)
    if (!row) out.push((row = { s: m.s, notes: [] }))
    const n = row.notes.find((x) => x.text === kind.text)
    if (n) n.count++
    else row.notes.push({ text: kind.text, count: 1 })
  }
  for (const row of out) row.notes.sort((x, y) => y.count - x.count)
  return out
}
