import '../../styles/dues.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { usePayments } from '../../data/data'
import { rateText, sortAcademies } from '../../domain/academy'
import { monthPlan, pastMonths } from '../../domain/dues'
import { monthLabel } from '../../domain/schedule'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'
import { PayerItem } from './PayerCard'
import { lessonsText, monthName, perCurrency, type PayerRow } from './duesRows'
import { usePayerRows } from './payersData'
import { useMissedLessons } from '../../data/useMissed'

/**
 * Route: /academies — this month's account: each student's month is a number of lessons (4 weeks of their
 * lessons), named after the month it began in. What is done, what to expect after cancelled lessons, and
 * what is not received yet; older months still open or unpaid wait in a corner. Then each payer.
 */
export function AcademiesScreen() {
  const { today } = useClock()
  const thisMonth = today.slice(0, 7)
  const { rows, input, loading } = usePayerRows(thisMonth)
  const missed = useMissedLessons().missed.length
  const [open, setOpen] = useState<string>()
  if (loading) return null
  const { academies, students } = input
  const plan = monthPlan({ ...input, month: thisMonth, today })

  const now = perCurrency(rows.filter((r) => r.split.now.total > 0).map((r) => ({ amount: r.split.now.total, currency: r.p.currency })))
  const old = perCurrency(rows.filter((r) => r.split.old.total > 0).map((r) => ({ amount: r.split.old.total, currency: r.p.currency })))
  const oldOpen = rows.reduce((n, r) => n + r.split.old.lines.filter((l) => !l.complete && !l.cut).length, 0)
  const owes = (r: PayerRow) => r.split.now.total > 0 || r.split.old.total > 0 || r.split.old.lines.length > 0
  const owingRows = rows.filter(owes).sort((a, b) => a.p.currency.localeCompare(b.p.currency) || b.split.now.total + b.split.old.total - (a.split.now.total + a.split.old.total))
  const clearRows = rows.filter((r) => !owes(r)).sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar'))
  const item = (r: PayerRow) => <PayerItem key={r.p.key} row={r} open={open === r.p.key} onToggle={() => setOpen(open === r.p.key ? undefined : r.p.key)} />
  const cancelled = plan.cancelled.student + plan.cancelled.teacher
  return (
    <>
      <PageHeader title="المستحقات" />

      {students.length === 0 && academies.length === 0 ? (
        <section className="empty card">
          <h2>أضف الأكاديميات اللي بتشتغل معاها</h2>
          <p>لكل أكاديمية عملتها وسعرها. الطلاب اللي مش تبع أكاديمية بيتحسبوا «خصوصي».</p>
        </section>
      ) : (
        <>
          <section className="du-owed" aria-label="حساب الشهر ده">
            <div className="du-owed-text">
              <h2>حساب شهر {monthName(thisMonth, today)}</h2>
              <p>
                اتعمل {toArabicDigits(plan.done)} من {lessonsText(plan.size)}
                {cancelled > 0 && ` · اتلغى ${lessonsText(cancelled)}`}
              </p>
              {missed > 0 && (
                <Link to="/attendance?status=none&preset=month" className="tag tag-warn du-missed">
                  {missed === 1 ? 'حصة فاتت ومتسجلتش' : `${lessonsText(missed)} فاتت ومتسجلتش`}، سجّلها علشان تتحسب
                </Link>
              )}
            </div>
            {plan.money.length > 0 && (
              <ul className="du-plan" aria-label="المتوقع للشهر">
                {plan.money.map((m) => (
                  <li key={m.currency}>
                    <p className="du-plan-head">
                      <b>{money(m.done, m.currency)}</b>
                      <span>من {money(m.expected, m.currency)} متوقع</span>
                    </p>
                    <span className="du-bar" aria-hidden="true">
                      <span style={{ width: `${m.expected ? Math.round(Math.min(1, m.done / m.expected) * 100) : 0}%` }} />
                    </span>
                    {m.full > m.expected && (
                      <small className="du-short">
                        لو مفيش عجز: {money(m.full, m.currency)} (العجز {money(m.full - m.expected, m.currency)})
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="du-unpaid" aria-label="اللي لسه ماستلمتوش">
              {now.length ? (
                <>
                  لسه ماستلمتوش: <b>{now.join(' + ')}</b>
                </>
              ) : (
                'مفيش فلوس لسه ماستلمتهاش من الشهر ده.'
              )}
            </p>
            <div className="du-owed-actions">
              <Link to="/payments/new" className="btn btn-primary du-record">
                استلمت مبلغ
              </Link>
            </div>
            {(old.length > 0 || oldOpen > 0) && (
              <Link to="/academies/old" className="du-old-corner" aria-label={`حساب قديم: ${old.length ? old.join(' و ') : 'لسه مخلصش'}`}>
                <span>حساب قديم</span>
                <b>{old.length ? old.join(' + ') : `${toArabicDigits(oldOpen)} لسه مخلصوش`}</b>
                <span aria-hidden="true">‹</span>
              </Link>
            )}
          </section>

          {owingRows.length > 0 && (
            <section className="du-group" aria-label="عليهم فلوس">
              <h2 className="du-group-title">عليهم فلوس</h2>
              <ul className="du-payers">{owingRows.map(item)}</ul>
            </section>
          )}

          {clearRows.length > 0 && (
            <section className="du-group" aria-label="خالصين">
              <h2 className="du-group-title">
                خالصين <span>{toArabicDigits(clearRows.length)}</span>
              </h2>
              <ul className="du-payers">{clearRows.map(item)}</ul>
            </section>
          )}

          <PastMonths />
        </>
      )}

      <details className="more manage" open={academies.length === 0}>
        <summary>إدارة الأكاديميات</summary>
        <div className="more-body">
          <Link to="/academies/new" className="btn btn-quiet manage-add">
            إضافة أكاديمية
          </Link>
          {academies.length > 0 && (
            <ul className="rows" aria-label="الأكاديميات">
              {sortAcademies(academies).map((a) => (
                <li key={a.id} className={a.archived ? 'row is-muted' : 'row'}>
                  <Avatar name={a.name} size="sm" />
                  <Link to={`/academies/${a.id}`} className="row-main">
                    <span className="row-title">{a.name}</span>
                    <span className="row-meta">
                      <span>{rateText(a)}</span>
                      <span>{toArabicDigits(students.filter((s) => s.academyId === a.id && s.status === 'active').length)} طالب</span>
                      {a.archived && <span>متوقفة</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </>
  )
}

/** The students' months before this one, for looking back: lessons, what they came to, and what is paid. */
function PastMonths() {
  const { today } = useClock()
  const { items: payments } = usePayments()
  const { input } = usePayerRows(today.slice(0, 7))
  const months = pastMonths(input, payments, today.slice(0, 7))
  if (!months.length) return null
  return (
    <details className="more du-calendar">
      <summary>شهور فاتت</summary>
      <ul className="du-past" aria-label="شهور فاتت">
        {months.map((m) => (
          <li key={m.month}>
            <b>{monthLabel(m.month)}</b>
            <small>{lessonsText(m.lessons)}</small>
            {m.money.map((x) => (
              <span key={x.currency} className="du-past-money">
                اتعمل {money(x.earned, x.currency)} · اتدفع {money(x.paid, x.currency)}
                {x.paid < x.earned && <em> · فاضل {money(x.earned - x.paid, x.currency)}</em>}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}
