import type { CSSProperties } from 'react'
import { ayahWords, type QuranText } from '../../domain/mushaf'
import { surahName } from '../../domain/quran'
import { surahFocus, type WordMark } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

/** The student's noted words in this surah, gathered by note: what to focus on when reviewing it. */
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
  marks: Map<string, WordMark>
  onGo: (a: number) => void
}) {
  const focus = surahFocus(marks, surah)
  if (!focus.length) return null
  const word = (a: number, w: number, w2 = w) =>
    quran
      ? ayahWords(quran, surah, a)
          .slice(w, w2 + 1)
          .map((x) => x.text)
          .join(' ')
      : undefined
  return (
    <section className="card rule-focus" aria-label={`تنبيهات ${name} في سورة ${surahName(surah)}`}>
      <h2 className="lesson-section-title">لما تراجع سورة {surahName(surah)} ركّز على</h2>
      <ul>
        {focus.map((f) => (
          <li key={f.kind.text} style={{ '--rule': f.kind.color } as CSSProperties}>
            <span className="rule-chip">
              {f.kind.text} ({toArabicDigits(f.places.length)})
            </span>
            <span className="rule-places">
              {f.places.map((p) => (
                <button key={`${p.a}:${p.w}`} type="button" className="rule-place" onClick={() => onGo(p.a)}>
                  {word(p.a, p.w, p.w2) ?? `آية ${toArabicDigits(p.a)}`}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
