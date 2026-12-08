import type { CSSProperties } from 'react'
import { ayahWords, type QuranText } from '../../domain/mushaf'
import { surahName } from '../../domain/quran'
import { RULES, surahFocus, type TajweedRule } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

/** The student's rule marks in this surah, gathered by rule: what to focus on when reviewing it. */
export function RuleFocusBox({
  quran,
  name,
  surah,
  marks,
  onGo,
}: {
  quran: QuranText | null | undefined
  name: string
  surah: number
  marks: Map<string, TajweedRule>
  onGo: (a: number) => void
}) {
  const focus = surahFocus(marks, surah)
  if (!focus.length) return null
  const word = (a: number, w: number) => (quran ? ayahWords(quran, surah, a)[w]?.text : undefined)
  return (
    <section className="card rule-focus" aria-label={`تنبيهات ${name} في سورة ${surahName(surah)}`}>
      <h2 className="lesson-section-title">لما تراجع سورة {surahName(surah)} ركّز على</h2>
      <ul>
        {focus.map((f) => {
          const r = RULES.find((x) => x.id === f.rule)!
          return (
            <li key={f.rule} style={{ '--rule': r.color } as CSSProperties}>
              <span className="rule-chip">
                {r.label} ({toArabicDigits(f.places.length)})
              </span>
              <span className="rule-places">
                {f.places.map((p) => (
                  <button key={`${p.a}:${p.w}`} type="button" className="rule-place" onClick={() => onGo(p.a)}>
                    {word(p.a, p.w) ?? `آية ${toArabicDigits(p.a)}`}
                  </button>
                ))}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
