import type { MonthLessons } from '../domain/ratings'
import { toArabicDigits } from '../lib/format'

const PARTS = [
  { key: 'present', label: 'حضر', cls: 'lb-p' },
  { key: 'absent', label: 'غاب', cls: 'lb-a' },
  { key: 'excused', label: 'اعتذر', cls: 'lb-e' },
  { key: 'left', label: 'لسه', cls: 'lb-left' },
] as const

const pct = (n: number, of: number) => Math.round((n / of) * 100)

/** The month's lessons in one bar: attended, absent, excused and still to come, each with its share. */
export function LessonsBar({ l }: { l: MonthLessons }) {
  const shown = PARTS.filter((p) => l[p.key] > 0)
  return (
    <div className="lessons-bar">
      <p className="lessons-head">
        <b>{toArabicDigits(l.planned)} حصة</b> في الشهر، حضر منهم <b>{toArabicDigits(l.present)}</b>
      </p>
      <div className="lb-track" role="img" aria-label={shown.map((p) => `${p.label} ${toArabicDigits(l[p.key])}`).join('، ')}>
        {shown.map((p) => (
          <span key={p.key} className={p.cls} style={{ width: `${(l[p.key] / l.planned) * 100}%` }} />
        ))}
      </div>
      <ul className="lb-legend">
        {shown.map((p) => (
          <li key={p.key}>
            <span className={`lb-dot ${p.cls}`} aria-hidden="true" />
            {p.label} {toArabicDigits(l[p.key])} ({toArabicDigits(pct(l[p.key], l.planned))}٪)
          </li>
        ))}
      </ul>
    </div>
  )
}
