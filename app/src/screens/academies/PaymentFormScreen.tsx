import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useAcademies, useData, useGroups, usePayments, useProfile, useSessions, useAllStudents } from '../../data/data'
import { DEFAULT_BASE_CURRENCY, lessonsAmount, payerBatch, payerKey, settle, unpaidLessons, type DuesInput, type Payment } from '../../domain/dues'
import { money } from '../../domain/statement'
import type { Student } from '../../domain/student'
import { useClock } from '../../lib/clock'
import { parseNumber, toArabicDigits } from '../../lib/format'
import { useGoBack } from '../../lib/navigation'
import { lessonsText, monthName } from './duesRows'

type Payer = { key: string; name: string; currency: string }

/** Route: /payments/new?payer=<key> — money received, and which lessons it pays for. */
export function PaymentFormScreen() {
  const { items: academies, loading } = useAcademies()
  const { items: students, loading: l2 } = useAllStudents()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const { items: payments, loading: l3 } = usePayments()
  const { profile } = useProfile()
  const { today } = useClock()
  if (loading || l2 || l3) return null

  const input: DuesInput = { students, academies, groups, sessions, baseCurrency: DEFAULT_BASE_CURRENCY, cyclesFrom: profile.cyclesFrom, today }
  const payers: Payer[] = [
    ...academies.filter((a) => !a.archived).map((a) => ({ key: a.id, name: a.name, currency: a.currency })),
    // A stopped academy may still send money for old lessons.
    ...academies.filter((a) => a.archived).map((a) => ({ key: a.id, name: `${a.name} (متوقفة)`, currency: a.currency })),
    ...students
      .filter((s) => !s.academyId && ((s.status !== 'left' && !s.deletedAt) || payerBatch(payerKey(s), input, payments).lessons > 0))
      .map((s) => ({ key: payerKey(s), name: `${s.name} (خصوصي)`, currency: DEFAULT_BASE_CURRENCY })),
  ]
  return <PaymentForm payers={payers} input={input} payments={payments} />
}

/** Per student: undefined = not in this payment, 0 = all paid, n = n lessons stay unpaid. */
type Left = Record<string, number | undefined>
type Choice = 'all' | 'some' | 'none'
type Way = 'month' | 'all' | 'detail'

function PaymentForm({ payers, input, payments }: { payers: Payer[]; input: DuesInput; payments: Payment[] }) {
  const { repos, notify } = useData()
  const goBack = useGoBack('/academies')
  const [params] = useSearchParams()
  const { today } = useClock()

  const owing = (key: string) =>
    input.students
      .filter((s) => payerKey(s) === key)
      .map((s) => ({ s, items: unpaidLessons(s, input, payments) }))
      .filter((x) => x.items.length > 0)
      .sort((a, b) => a.s.name.localeCompare(b.s.name, 'ar'))

  const initial = payers.find((p) => p.key === params.get('payer')) ?? payers[0]
  const [key, setKey] = useState(initial?.key ?? '')
  // Everyone in the payment fully paid, unless the teacher says otherwise.
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [typed, setTyped] = useState<string>()
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const payer = payers.find((p) => p.key === key)
  const rows = payer ? owing(payer.key) : []
  const choiceOf = (id: string): Choice => choices[id] ?? 'all'
  // Students' months that still have unpaid lessons, oldest first: money is usually for a month.
  const cycleOf = (l: { cycle?: string; date: string }) => l.cycle ?? l.date.slice(0, 7)
  const months = [...new Set(rows.flatMap(({ items }) => items.map(cycleOf)))].sort()
  const firstWay = (k: string): Way => (owing(k).length ? 'month' : 'all')
  const [way, setWay] = useState<Way>(() => firstWay(initial?.key ?? ''))
  const [month, setMonth] = useState('')
  // The oldest month not paid yet.
  const paidMonth = month && months.includes(month) ? month : (months[0] ?? '')
  const left: Left = Object.fromEntries(
    rows.map(({ s, items }) => [
      s.id,
      way === 'all'
        ? 0
        : way === 'month'
          ? items.some((l) => cycleOf(l) <= paidMonth)
            ? items.filter((l) => cycleOf(l) > paidMonth).reduce((n, l) => n + l.lessons, 0)
            : undefined
          : choiceOf(s.id) === 'all'
            ? 0
            : choiceOf(s.id) === 'none'
              ? undefined
              : (counts[s.id] ?? 1),
    ]),
  )
  const counted = settle(
    input,
    payments,
    rows.map((r) => r.s),
    left,
  )
  const amount = typed ?? (counted.amount ? String(counted.amount) : '')

  function choose(k: string) {
    setKey(k)
    setWay(firstWay(k))
    setMonth('')
    setChoices({})
    setCounts({})
    setTyped(undefined)
  }

  function setChoice(s: Student, c: Choice) {
    setChoices({ ...choices, [s.id]: c })
    setTyped(undefined)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const value = parseNumber(amount)
    if (!payer) return setError('اختر الجهة.')
    if (!value || value <= 0) return setError('اكتب المبلغ اللي استلمته.')
    repos.payments.create({ payerKey: payer.key, amount: value, currency: payer.currency, date, settled: counted.settled, note: note.trim() || undefined })
    notify('تم تسجيل المبلغ')
    goBack()
  }

  if (payers.length === 0) {
    return (
      <section className="empty">
        <h2>مفيش جهات دفع لسه</h2>
        <p>
          أضف أكاديمية أو طالب خصوصي الأول. <Link to="/academies">ارجع للمستحقات</Link>
        </p>
      </section>
    )
  }

  return (
    <form className="form" onSubmit={save} noValidate>
      <PageHeader title="تسجيل مبلغ مستلم" />

      <Field id="payer" label="من">
        <select id="payer" value={key} onChange={(e) => choose(e.target.value)}>
          {payers.map((p) => (
            <option key={p.key} value={p.key}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>

      {rows.length > 0 && (
        <fieldset className="field">
          <legend className="field-label">المبلغ ده عن إيه؟</legend>
          <div className="segmented wrap">
            {(
              [
                ['month', 'حساب شهر'],
                ['all', 'كل اللي فات لحد النهارده'],
                ['detail', 'بالتفصيل لكل طالب'],
              ] as const
            ).map(([w, label]) => (
              <button
                key={w}
                type="button"
                className={way === w ? 'segment-btn is-on' : 'segment-btn'}
                aria-pressed={way === w}
                onClick={() => {
                  setWay(w)
                  setTyped(undefined)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {way === 'month' && (
            <label className="pay-left">
              <span>شهر</span>
              <select
                aria-label="الشهر اللي اتدفع"
                value={paidMonth}
                onChange={(e) => {
                  setMonth(e.target.value)
                  setTyped(undefined)
                }}
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthName(m, today)}
                  </option>
                ))}
              </select>
              <small>
                حصص شهر {monthName(paidMonth, today)}
                {months[0] < paidMonth ? ' واللي قبله' : ''} هتتعلّم إنها اتدفعت، واللي بعده يفضل.
              </small>
            </label>
          )}
          {way === 'all' && <small className="field-hint">كل الحصص اللي لسه ماتدفعتش لحد النهارده هتتعلّم إنها اتدفعت.</small>}
        </fieldset>
      )}

      {rows.length > 0 && way === 'detail' ? (
        <fieldset className="pay-who">
          <legend>اتحاسبت على إيه؟</legend>
          <ul className="pay-rows">
            {rows.map(({ s, items }) => {
              const total = items.reduce((n, l) => n + l.lessons, 0)
              const keep = left[s.id]
              const choice = choiceOf(s.id)
              return (
                <li key={s.id} className={`pay-row is-${choice}`} role="group" aria-label={s.name}>
                  <div className="pay-row-head">
                    <b>{s.name}</b>
                    <span>
                      {lessonsText(total)} لسه = {money(lessonsAmount(s, input.academies, items), payer!.currency)}
                    </span>
                  </div>
                  <div className="segmented wrap">
                    {(
                      [
                        ['all', 'اتدفعت كلها'],
                        ['some', 'باقي حصص'],
                        ['none', 'مادفعتش'],
                      ] as const
                    ).map(([c, label]) => (
                      <button key={c} type="button" className={choice === c ? 'segment-btn is-on' : 'segment-btn'} aria-pressed={choice === c} onClick={() => setChoice(s, c)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {choice === 'some' && (
                    <label className="pay-left">
                      <span>باقي كام حصة ماتحاسبتش؟</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={total}
                        value={keep}
                        onChange={(e) => {
                          setCounts({ ...counts, [s.id]: Math.max(0, Math.min(total, Math.floor(Number(e.target.value) || 0))) })
                          setTyped(undefined)
                        }}
                      />
                      <small>يعني اتحاسبت على {lessonsText(Math.max(0, total - (keep ?? 0)))}</small>
                    </label>
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>
      ) : rows.length === 0 ? (
        <p className="field-hint">مفيش حصص لسه ماتدفعتش، فالمبلغ هيتسجل تحت الحساب ويتخصم من اللي جاي.</p>
      ) : null}

      <div className="form-row">
        <Field
          id="amount"
          label="المبلغ"
          error={error || undefined}
          hint={
            payer
              ? typed !== undefined && counted.amount && parseNumber(typed) !== counted.amount
                ? `حساب الحصص: ${money(counted.amount, payer.currency)}`
                : `العملة: ${payer.currency}`
              : undefined
          }
        >
          <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <Field id="date" label="يوم الاستلام">
          <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <Field id="note" label="ملاحظة">
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختياري" />
      </Field>

      {rows.length > 0 && !Object.keys(counted.settled).length && (
        <p className="field-hint">مفيش حصص متعلّمة، فالمبلغ هيتسجل تحت الحساب. {toArabicDigits(rows.length)} طالب لسه عليهم حصص.</p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          حفظ
        </button>
        <button type="button" className="btn btn-quiet" onClick={goBack}>
          إلغاء
        </button>
      </div>
    </form>
  )
}
