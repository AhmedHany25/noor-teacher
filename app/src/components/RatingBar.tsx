import { addMonths, monthLabel } from '../domain/schedule'
import { toArabicDigits } from '../lib/format'

/** A straight bar filled to `pct`, with a label on one side and the percentage on the other. `by`: colour it by another percentage. */
/** `text` replaces the percentage on the end (points, for example). */
export function RatingBar({ pct, label, by = pct, text }: { pct: number; label: string; by?: number; text?: string }) {
  const tone = by >= 80 ? 'good' : by >= 50 ? 'mid' : 'low'
  return (
    <div className={`rating-bar is-${tone}`}>
      <div className="rating-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
        <div className="rating-fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
      <div className="rating-legend">
        <span>{label}</span>
        <b>{text ?? `${toArabicDigits(pct)}٪`}</b>
      </div>
    </div>
  )
}

/** Previous / next month buttons around the month's name; no going past `max`. */
export function MonthNav({ month, max, onChange }: { month: string; max: string; onChange: (m: string) => void }) {
  return (
    <div className="month-nav">
      <button type="button" className="icon-btn" aria-label="الشهر السابق" onClick={() => onChange(addMonths(month, -1))}>
        ›
      </button>
      <h2 className="month-title">{monthLabel(month)}</h2>
      <button type="button" className="icon-btn" aria-label="الشهر التالي" onClick={() => onChange(addMonths(month, 1))} disabled={month >= max}>
        ‹
      </button>
    </div>
  )
}
