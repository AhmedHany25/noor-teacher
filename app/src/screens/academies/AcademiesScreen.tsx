import '../../styles/dues.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { useData, usePayments, useProfile } from '../../data/data'
import { rateText, sortAcademies } from '../../domain/academy'
import { monthDues, monthPlan } from '../../domain/dues'
import { addMonths, monthLabel } from '../../domain/schedule'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { PayerItem } from './PayerCard'
import { lessonsText, monthName, perCurrency, type PayerRow } from './duesRows'
import { usePayerRows } from './payersData'

/**
 * Route: /academies — this month's account: each student's month is a number of lessons (4 weeks of their
 * lessons), named after the month it began in. What is done, what to expect after cancelled lessons, and
 * what is not received yet; older months still open or unpaid wait in a corner. Then each payer.
 */
export function AcademiesScreen() {
  const { today } = useClock()
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const thisMonth = today.slice(0, 7)
  const { rows, input, loading } = usePayerRows(thisMonth)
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
  // Data from before months were counted in lessons: offer starting them fresh from this month.
  const offerStart = profile.cyclesFrom === undefined && input.sessions.some((x) => x.date < `${thisMonth}-01`)

  function startFresh() {
    repos.profile.patch({ cyclesFrom: `${thisMonth}-01` })
    notify(`حساب الشهور بقى يبدأ من أول ${monthLabel(thisMonth)}`)
  }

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
          {offerStart && (
            <section className="du-setup card" aria-label="ابدأ حساب الشهور">
              <p>
                <b>ابدأ حساب الشهور من أول {monthLabel(thisMonth)}</b>
                شهر كل طالب بيبدأ من أول حصة له في {monthName(thisMonth, today)} ويخلص لما ياخد حصص شهره. اللي قبل كده مش هيتحسب.
              </p>
              <div className="du-setup-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={startFresh}>
                  ابدأ من أول {monthName(thisMonth, today)}
                </button>
                <button type="button" className="link-btn" onClick={() => repos.profile.patch({ cyclesFrom: '' })}>
                  لأ، احسب كل اللي فات
                </button>
              </div>
            </section>
          )}

          <section className="du-owed" aria-label="حساب الشهر ده">
            <div className="du-owed-text">
              <h2>حساب شهر {monthName(thisMonth, today)}</h2>
              <p>
                اتعمل {toArabicDigits(plan.done)} من {lessonsText(plan.size)}
                {cancelled > 0 && ` · اتلغى ${lessonsText(cancelled)}`}
              </p>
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

          <CalendarMonths />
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
          {(academies.length > 0 || students.length > 0) && (
            <div className="du-start">
              <p className="field-hint">
                {profile.cyclesFrom ? `حساب الشهور بادئ من ${longDate(profile.cyclesFrom)}.` : 'حساب الشهور بادئ من أول حصة.'} لو عايز تبدأ على نظيف: شهر كل طالب يبدأ من أول حصة له
                في الشهر ده، واللي قبله مايتحسبش.
              </p>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  if (!window.confirm(`حساب الشهور هيبدأ من أول ${monthLabel(thisMonth)}، واللي قبله مش هيتحسب. موافق؟`)) return
                  startFresh()
                }}
              >
                ابدأ حساب الشهور من أول {monthLabel(thisMonth)}
              </button>
            </div>
          )}
        </div>
      </details>
    </>
  )
}

/** The calendar months, for looking back: lessons done and money received in each. */
function CalendarMonths() {
  const { today } = useClock()
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const { items: payments } = usePayments()
  const thisMonth = today.slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const { input } = usePayerRows(month)
  const hidden = new Set(profile.receivedHidden ?? [])
  const inMonth = payments.filter((x) => x.date.startsWith(month))
  const counted = inMonth.filter((x) => !hidden.has(x.id))
  const dues = monthDues({ ...input, month })
  const totals = new Map<string, number>()
  for (const d of dues) totals.set(d.currency, (totals.get(d.currency) ?? 0) + d.total)
  const received = perCurrency(counted)
  const resetCount = inMonth.length - counted.length

  return (
    <details className="more du-calendar">
      <summary>حسب شهور السنة</summary>
      <div className="du-month">
        <div className="month-nav">
          <button type="button" className="icon-btn" aria-label="الشهر السابق" onClick={() => setMonth(addMonths(month, -1))}>
            ›
          </button>
          <h2 className="month-title">{monthLabel(month)}</h2>
          <button type="button" className="icon-btn" aria-label="الشهر التالي" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= thisMonth}>
            ‹
          </button>
        </div>
        <dl className="du-stats">
          <div>
            <dt>حصص اتعملت</dt>
            <dd>
              {totals.size ? (
                <ul className="du-amounts" aria-label="إجمالي الشهر">
                  {[...totals].map(([cur, total]) => (
                    <li key={cur}>{money(total, cur)}</li>
                  ))}
                </ul>
              ) : (
                '٠'
              )}
            </dd>
          </div>
          <div className="du-received">
            <dt>استلمت في {monthLabel(month)}</dt>
            <dd>
              {received.length ? received.map((x) => <b key={x}>{x}</b>) : <b>٠</b>}
              {counted.length > 0 && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    repos.profile.patch({ receivedHidden: [...hidden, ...counted.map((x) => x.id)] })
                    notify('اتصفّر «استلمت»، واللي هتستلمه بعد كده بس اللي هيتحسب')
                  }}
                >
                  صفّر
                </button>
              )}
              {resetCount > 0 && (
                <button type="button" className="link-btn" onClick={() => repos.profile.patch({ receivedHidden: [...hidden].filter((id) => !inMonth.some((x) => x.id === id)) })}>
                  رجّع اللي اتصفّر ({toArabicDigits(resetCount)})
                </button>
              )}
            </dd>
          </div>
        </dl>
        {dues.length === 0 && <p className="du-note">مفيش حصص محسوبة في الشهر ده.</p>}
      </div>
    </details>
  )
}
