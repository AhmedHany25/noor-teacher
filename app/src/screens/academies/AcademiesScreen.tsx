import '../../styles/dues.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { useAcademies, useData, useGroups, usePayments, useProfile, useSessions, useAllStudents } from '../../data/data'
import { rateText, sortAcademies } from '../../domain/academy'
import { DEFAULT_BASE_CURRENCY, monthDues, monthForecast, payerKey, payerBatch, type PayerDues } from '../../domain/dues'
import { addMonths, monthLabel } from '../../domain/schedule'
import { money } from '../../domain/statement'
import type { Student } from '../../domain/student'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { PayerItem } from './PayerCard'
import { lessonsText, perCurrency, type PayerRow } from './duesRows'

/** Route: /academies — what each payer owes this month, what's still owed overall, and the academies. */
export function AcademiesScreen() {
  const { today } = useClock()
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const { items: academies, loading } = useAcademies()
  const { items: students, loading: l2 } = useAllStudents()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const { items: payments } = usePayments()
  const thisMonth = today.slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [open, setOpen] = useState<string>()
  if (loading || l2) return null

  const input = { students, academies, groups, sessions, baseCurrency: DEFAULT_BASE_CURRENCY }
  // «استلمت»: money received in the month, minus what the reset button took out.
  const hidden = new Set(profile.receivedHidden ?? [])
  const inMonth = payments.filter((x) => x.date.startsWith(month))
  const counted = inMonth.filter((x) => !hidden.has(x.id))
  const dues = monthDues({ ...input, month })
  const batches = new Map<string, ReturnType<typeof payerBatch>>()
  for (const k of new Set([...academies.map((a) => a.id), ...students.map(payerKey)])) batches.set(k, payerBatch(k, input, payments))

  // On the current month, also show payers who still owe from earlier months.
  const leftovers: PayerDues[] =
    month === thisMonth
      ? [...batches.entries()]
          .filter(([k, b]) => (b.lessons > 0 || b.total > 0) && !dues.some((d) => d.key === k))
          .map(([k]) => payerShell(k, academies, students))
          .filter((p): p is PayerDues => !!p)
      : []
  const cards = [...dues, ...leftovers]

  const rows: PayerRow[] = cards.map((p) => ({
    p,
    month,
    students,
    batch: batches.get(p.key) ?? payerBatch(p.key, input, payments),
    payments: counted.filter((x) => x.payerKey === p.key),
  }))

  const totals = new Map<string, number>()
  for (const d of dues) totals.set(d.currency, (totals.get(d.currency) ?? 0) + d.total)
  const owed = perCurrency(rows.map((r) => ({ amount: r.batch.total, currency: r.p.currency })).filter((x) => x.amount > 0))
  const receivedThisMonth = perCurrency(counted)
  const resetCount = inMonth.length - counted.length
  const forecast = month === thisMonth ? monthForecast({ ...input, month, today }).filter((f) => f.expected > 0) : []

  const owingRows = rows.filter((r) => r.batch.total > 0).sort((a, b) => a.p.currency.localeCompare(b.p.currency) || b.batch.total - a.batch.total)
  const clearRows = rows.filter((r) => r.batch.total <= 0).sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar'))
  const unpaidLessons = owingRows.reduce((n, r) => n + r.batch.lessons, 0)
  const isNow = month === thisMonth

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
          {/* The one question: how much is still out there for me. */}
          <section className={`du-owed${owed.length ? '' : ' is-clear'}`} aria-label="ليك برة">
            <div className="du-owed-text">
              <h2>{owed.length ? 'ليك برة' : 'كله خالص'}</h2>
              {owed.length ? (
                <p>
                  عند {owingRows.length === 1 ? 'جهة واحدة' : owingRows.length === 2 ? 'جهتين' : `${toArabicDigits(owingRows.length)} جهات`}
                  {unpaidLessons > 0 && `، ${lessonsText(unpaidLessons)} لسه ماتدفعتش`}
                </p>
              ) : (
                <p>مفيش حد عليه فلوس ليك دلوقتي.</p>
              )}
            </div>
            {owed.length > 0 && (
              <ul className="du-owed-sum" aria-label="اللي لسه ماستلمتوش">
                {owed.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            <Link to="/payments/new" className="btn btn-primary du-record">
              استلمت مبلغ
            </Link>
          </section>

          <section className="du-month" aria-label="الشهر">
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
                <dt>{isNow ? 'اتعمل لحد دلوقتي' : 'اتعمل في الشهر'}</dt>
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
                  {receivedThisMonth.length ? receivedThisMonth.map((x) => <b key={x}>{x}</b>) : <b>٠</b>}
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
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => repos.profile.patch({ receivedHidden: [...hidden].filter((id) => !inMonth.some((x) => x.id === id)) })}
                    >
                      رجّع اللي اتصفّر ({toArabicDigits(resetCount)})
                    </button>
                  )}
                </dd>
              </div>
            </dl>
            {dues.length === 0 && <p className="du-note">مفيش حصص محسوبة في الشهر ده. المستحقات بتتحسب من الحضور.</p>}
          </section>

          {owingRows.length > 0 && (
            <section className="du-group" aria-label="عليهم فلوس">
              <h2 className="du-group-title">عليهم فلوس</h2>
              <ul className="du-payers">
                {owingRows.map((r) => (
                  <PayerItem key={r.p.key} row={r} open={open === r.p.key} onToggle={() => setOpen(open === r.p.key ? undefined : r.p.key)} />
                ))}
              </ul>
            </section>
          )}

          {clearRows.length > 0 && (
            <section className="du-group" aria-label="خالصين">
              <h2 className="du-group-title">
                خالصين <span>{toArabicDigits(clearRows.length)}</span>
              </h2>
              <ul className="du-payers">
                {clearRows.map((r) => (
                  <PayerItem key={r.p.key} row={r} open={open === r.p.key} onToggle={() => setOpen(open === r.p.key ? undefined : r.p.key)} />
                ))}
              </ul>
            </section>
          )}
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

/** A payer with nothing due this month (only an old balance). */
function payerShell(key: string, academies: { id: string; name: string; currency: string }[], students: Student[]): PayerDues | undefined {
  const a = academies.find((x) => x.id === key)
  if (a) return { key, name: a.name, kind: 'academy', currency: a.currency, lines: [], total: 0 }
  const s = students.find((x) => `student:${x.id}` === key)
  if (s) return { key, name: s.name, kind: 'private', currency: DEFAULT_BASE_CURRENCY, lines: [], total: 0 }
  return undefined
}
