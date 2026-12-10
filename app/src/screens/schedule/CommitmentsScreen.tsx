import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useCommitments } from '../../data/data'
import { COMMITMENT_KINDS, type Commitment } from '../../domain/commitment'
import { WEEKDAY_NAMES, WEEK_ORDER, time12 } from '../../domain/schedule'
import { useClock } from '../../lib/clock'
import { hoursWords, longDate, toArabicDigits } from '../../lib/format'

/** «الاثنين ٥:٠٠–٦:٠٠ م، الأربعاء …» or the date of a one-off commitment. */
function whenText(c: Commitment): string {
  if (c.once) return `${longDate(c.once.date)}، ${time12(c.once.from)} – ${time12(c.once.to)}`
  return [...c.slots]
    .sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday))
    .map((s) => `${WEEKDAY_NAMES[s.weekday]} ${time12(s.from)} – ${time12(s.to)}`)
    .join('، ')
}

/** Route: /commitments — «التزاماتي»: the teacher's own commitments (sheikh, work, study…), like the lessons list. */
export function CommitmentsScreen() {
  const { today } = useClock()
  const { items: commitments, loading } = useCommitments()
  const active = commitments.filter((c) => !c.archived && (!c.once || c.once.date >= today) && (!c.endDate || c.endDate >= today))
  const past = commitments.length - active.length
  const minutes = active.filter((c) => !c.once).reduce((n, c) => n + c.slots.reduce((m, x) => m + mins(x.to) - mins(x.from), 0), 0)
  return (
    <>
      <PageHeader
        title="التزاماتي"
        subtitle={active.length ? `${toArabicDigits(active.length)} التزام · ${hoursWords(minutes)} في الأسبوع` : 'تسميع على شيخ، شغل، دراسة…'}
        action={
          <Link to="/commitments/new" className="btn btn-gold">
            + التزام
          </Link>
        }
      />
      {loading ? null : (
        <section className="lesson-section card" aria-label="التزاماتي">
          <div className="message-head">
            <h2 className="lesson-section-title">كل التزاماتك</h2>
            <Link to="/commitments/new" className="btn btn-quiet">
              + إضافة
            </Link>
          </div>
          {active.length === 0 ? (
            <p className="field-hint">ضيف التزاماتك (تسميع على شيخ، شغل، دراسة…) عشان الجدول والوقت الفاضي يبقوا مظبوطين، ويوصلك تذكير بيها.</p>
          ) : (
            <ul className="commit-list">
              {active.map((c) => (
                <li key={c.id}>
                  <Link to={`/commitments/${c.id}`} className={`commit-row ck-${c.kind}`}>
                    <span className="commit-icon" aria-hidden="true">
                      {COMMITMENT_KINDS[c.kind].icon}
                    </span>
                    <span className="commit-main">
                      <b>{c.name}</b>
                      <span>{whenText(c)}</span>
                      <small>
                        {COMMITMENT_KINDS[c.kind].label}
                        {c.remindMinutes ? ` · تذكير قبلها بـ ${toArabicDigits(c.remindMinutes)} دقيقة` : ''}
                        {c.place ? ` · ${c.place}` : ''}
                      </small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {past > 0 && <p className="field-hint">{toArabicDigits(past)} التزام خلص أو اتأرشف.</p>}
        </section>
      )}
      <Link to="/schedule" className="form-link">
        شوفها مع الحلقات والوقت الفاضي في جدولي ←
      </Link>
    </>
  )
}

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
