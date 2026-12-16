import '../../styles/dues.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { useData, usePayments, useProfile } from '../../data/data'
import { rateText, sortAcademies } from '../../domain/academy'
import { monthDues, monthForecast, monthMark } from '../../domain/dues'
import { addMonths, monthLabel } from '../../domain/schedule'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { PayerItem } from './PayerCard'
import { lessonsText, perCurrency, startNewMonth, type PayerRow } from './duesRows'
import { usePayerRows } from './payersData'

/**
 * Route: /academies — this month's account (each payer's month runs from its last payment, or from a new
 * month started by hand, until it pays), older months still unpaid in a corner, then each payer.
 */
export function AcademiesScreen() {
  const { today, nowTime } = useClock()
  const { repos, notify } = useData()
  const thisMonth = today.slice(0, 7)
  const { rows, input, loading } = usePayerRows(thisMonth)
  const [open, setOpen] = useState<string>()
  if (loading) return null
  const { academies, students } = input

  const now = perCurrency(rows.filter((r) => r.split.now.total > 0).map((r) => ({ amount: r.split.now.total, currency: r.p.currency })))
  const old = perCurrency(rows.filter((r) => r.split.old.total > 0).map((r) => ({ amount: r.split.old.total, currency: r.p.currency })))
  const nowLessons = rows.reduce((n, r) => n + r.split.now.lessons, 0)
  const running = rows.filter((r) => r.split.now.lessons > 0)
  const owes = (r: PayerRow) => r.split.now.total > 0 || r.split.old.total > 0
  const owingRows = rows.filter(owes).sort((a, b) => a.p.currency.localeCompare(b.p.currency) || b.split.now.total + b.split.old.total - (a.split.now.total + a.split.old.total))
  const clearRows = rows.filter((r) => !owes(r)).sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar'))
  const item = (r: PayerRow) => <PayerItem key={r.p.key} row={r} open={open === r.p.key} onToggle={() => setOpen(open === r.p.key ? undefined : r.p.key)} />

  function newMonthForAll() {
    if (!window.confirm(`حساب الشهر ده لكل الجهات (${lessonsText(nowLessons)}) هيتقفل ويستنى فلوسه في «من شهور قبل كده»، وكل جهة تبدأ شهر جديد من دلوقتي. موافق؟`)) return
    for (const r of running) startNewMonth(repos, r.p.key, monthMark(today, nowTime))
    notify('بدأ شهر جديد لكل الجهات')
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
          {/* The one question: what this month's lessons have come to, still not received. */}
          <section className={`du-owed${now.length ? '' : ' is-clear'}`} aria-label="حساب الشهر ده">
            <div className="du-owed-text">
              <h2>{now.length ? 'حساب الشهر ده' : 'الشهر ده خالص'}</h2>
              <p>{now.length ? `${lessonsText(nowLessons)} لسه ماتدفعتش، من أول شهر كل جهة` : 'مفيش حصص لسه ماتدفعتش في الشهر ده.'}</p>
            </div>
            {now.length > 0 && (
              <ul className="du-owed-sum" aria-label="اللي لسه ماستلمتوش">
                {now.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            <div className="du-owed-actions">
              <Link to="/payments/new" className="btn btn-primary du-record">
                استلمت مبلغ
              </Link>
              {running.length > 1 && (
                <button type="button" className="link-btn" onClick={newMonthForAll}>
                  ابدأ شهر جديد للكل
                </button>
              )}
            </div>
            {old.length > 0 && (
              <Link to="/academies/old" className="du-old-corner" aria-label={`من شهور قبل كده: ${old.join(' و ')}`}>
                <span>من شهور قبل كده</span>
                <b>{old.join(' + ')}</b>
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
              <p className="field-hint">لو عايز تبدأ على نظيف: كل الحسابات تبدأ من أول الشهر، وأي حصة قبله تتعتبر مدفوعة.</p>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  const start = `${thisMonth}-01`
                  if (!window.confirm(`كل الحسابات هتبدأ من ${longDate(start)}، وأي حصة قبله هتتعتبر مدفوعة. موافق؟`)) return
                  for (const a of academies.filter((x) => !x.archived)) repos.academies.patch(a.id, { trackFrom: start })
                  for (const s of students.filter((x) => !x.academyId && !x.deletedAt)) repos.students.patch(s.id, { trackFrom: start })
                  notify(`كل الحسابات بقت تبدأ من ${longDate(start)}`)
                }}
              >
                ابدأ كل الحسابات من أول {monthLabel(thisMonth)}
              </button>
            </div>
          )}
        </div>
      </details>
    </>
  )
}

/** The calendar months, for looking back: lessons done, expected and money received in each. */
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
  const forecast = month === thisMonth ? monthForecast({ ...input, month, today }).filter((f) => f.expected > 0) : []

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
          {forecast.length > 0 && (
            <div role="group" aria-label="المتوقع للشهر">
              <dt>المتوقع للشهر كله</dt>
              <dd>
                {forecast.map((f) => (
                  <span key={f.currency} className="du-forecast">
                    <b>{money(f.expected, f.currency)}</b>
                    <span className="du-bar" aria-hidden="true">
                      <span style={{ width: `${Math.round(Math.min(1, f.earned / f.expected) * 100)}%` }} />
                    </span>
                  </span>
                ))}
              </dd>
            </div>
          )}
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
