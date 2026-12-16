import { Link } from 'react-router'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { lessonsText, monthName } from './duesRows'
import { usePayerRows } from './payersData'

/** On Today: students whose month is done (or closed by hand) and its money not received yet. */
export function FinishedMonthsCard() {
  const { today } = useClock()
  const { rows, loading } = usePayerRows(today.slice(0, 7))
  if (loading) return null
  const done = rows.flatMap((r) => [...r.split.old.lines, ...r.split.now.lines].filter((l) => (l.complete || l.cut) && l.lessons > 0).map((l) => ({ ...l, payer: r.p })))
  if (!done.length) return null
  return (
    <section className="card du-finished" aria-label="شهور خلصت">
      <h2>شهور خلصت ولسه فلوسها ماوصلتش</h2>
      <ul>
        {done.map((l) => (
          <li key={`${l.studentId}:${l.month}`}>
            <span>
              <b>{l.name}</b> خلص شهر {monthName(l.month, today)}
              {l.payer.kind === 'academy' && <small> ({l.payer.name})</small>}
              <small> · {lessonsText(l.lessons)}</small>
            </span>
            <b>{money(l.amount, l.payer.currency)}</b>
            <Link to={`/payments/new?payer=${encodeURIComponent(l.payer.key)}`} className="btn btn-quiet btn-sm" aria-label={`تسجيل مبلغ من ${l.payer.name}`}>
              استلمت
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/academies" className="link-btn">
        المستحقات والكشف
      </Link>
    </section>
  )
}
