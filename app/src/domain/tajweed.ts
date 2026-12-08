/**
 * Attention marks for the student's own teaching mushaf: a word marked with a tajweed rule gets that
 * rule's colour («خد بالك، هنا غنة»), and the marks of a surah are gathered into what to focus on
 * when reviewing it.
 */
import type { Session } from './attendance'
import { sortMistakes, type Mistake } from './notes'

export type TajweedRule = 'ghunna' | 'idgham' | 'ikhfa' | 'iqlab' | 'qalqala' | 'madd' | 'tafkhim'

export const RULES: { id: TajweedRule; label: string; color: string }[] = [
  { id: 'ghunna', label: 'غنة', color: '#1f9d55' },
  { id: 'idgham', label: 'إدغام', color: '#2563eb' },
  { id: 'ikhfa', label: 'إخفاء', color: '#9333ea' },
  { id: 'iqlab', label: 'إقلاب', color: '#0891b2' },
  { id: 'qalqala', label: 'قلقلة', color: '#ea580c' },
  { id: 'madd', label: 'مد', color: '#db2777' },
  { id: 'tafkhim', label: 'تفخيم', color: '#92400e' },
]

export const RULE_TEXT = Object.fromEntries(RULES.map((r) => [r.id, r.label])) as Record<TajweedRule, string>
export const isRule = (x: unknown): x is TajweedRule => RULES.some((r) => r.id === x)

/** What to show under a mistake: the rule first («خد بالك: غنة»), then the teacher's note. */
export function noteText(m: Pick<Mistake, 'rule' | 'note'>): string | undefined {
  const note = m.note?.trim()
  const parts = [m.rule && isRule(m.rule) ? `خد بالك: ${RULE_TEXT[m.rule]}` : '', note ? `ملاحظة: ${note}` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : undefined
}

/**
 * The latest rule marked on each word for this student (key "s:a:w"), skipping one lesson if asked.
 * Words the teacher cleared keep only marks made after that day.
 */
export function wordRules(sessions: Session[], studentId: string, skipSessionId?: string, cleared: Record<string, string> = {}): Map<string, TajweedRule> {
  const out = new Map<string, { rule: TajweedRule; date: string }>()
  for (const s of sessions) {
    if (s.id === skipSessionId) continue
    for (const m of s.notes?.[studentId]?.mistakes ?? []) {
      if (m.w === undefined || !m.rule || !isRule(m.rule)) continue
      const k = `${m.s}:${m.a}:${m.w}`
      if (cleared[k] && s.date <= cleared[k]) continue
      const old = out.get(k)
      if (!old || old.date <= s.date) out.set(k, { rule: m.rule, date: s.date })
    }
  }
  return new Map([...out].map(([k, v]) => [k, v.rule]))
}

/** One rule's places in a surah, in mushaf order. */
export type RuleFocus = { rule: TajweedRule; places: { a: number; w: number }[] }

/** A surah's marked words grouped by rule, in the order of RULES; each word once. */
export function surahFocus(marks: Map<string, TajweedRule>, surah: number): RuleFocus[] {
  const by = new Map<TajweedRule, { a: number; w: number }[]>()
  for (const [k, rule] of marks) {
    const [s, a, w] = k.split(':').map(Number)
    if (s !== surah) continue
    by.set(rule, [...(by.get(rule) ?? []), { a, w }])
  }
  return RULES.filter((r) => by.has(r.id)).map((r) => ({ rule: r.id, places: by.get(r.id)!.sort((x, y) => x.a - y.a || x.w - y.w) }))
}

/** A lesson's rule marks by surah, for the message: «سورة النبأ: غنة (٢)، إدغام (١)». */
export function lessonRuleSummary(mistakes: Mistake[]): { s: number; rules: { rule: TajweedRule; count: number }[] }[] {
  const out: { s: number; rules: { rule: TajweedRule; count: number }[] }[] = []
  for (const m of sortMistakes(mistakes)) {
    if (!m.rule || !isRule(m.rule)) continue
    let row = out.find((x) => x.s === m.s)
    if (!row) out.push((row = { s: m.s, rules: [] }))
    const r = row.rules.find((x) => x.rule === m.rule)
    if (r) r.count++
    else row.rules.push({ rule: m.rule, count: 1 })
  }
  for (const row of out) row.rules.sort((x, y) => RULES.findIndex((r) => r.id === x.rule) - RULES.findIndex((r) => r.id === y.rule))
  return out
}
