import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useData } from '../../data/data'
import { BASE_CURRENCY, coverage, finished } from '../../domain/ledger'
import { parseNumber, toArabicDigits } from '../../lib/format'
import { useGoBack } from '../../lib/navigation'
import { egp, lessonsWord, shortDate, useAccount } from './useAccount'

/** Route: /payments/new?payer= — money received. It pays the payer's oldest months first; the preview says which. */
export function ReceiveScreen() {
  const { ledgers, loading, today } = useAccount()
  const { repos, notify } = useData()
  const goBack = useGoBack('/academies')
  const [params] = useSearchParams()
  const payers = ledgers
    .filter((l) => l.owed > 0.5 || l.running.length > 0 || (l.academy ? !l.academy.archived : l.student?.status === 'active' && !l.student.deletedAt))
    .sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name, 'ar'))
  const [picked, setPicked] = useState(params.get('payer') ?? '')
  const key = picked || payers[0]?.key || ''
  const l = ledgers.find((x) => x.key === key)
  const [typed, setTyped] = useState<string>()
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  if (loading) return null

  if (payers.length === 0 || !l) {
    return (
      <section className="empty card">
        <h2>مفيش حد تستلم منه لسه</h2>
        <p>
          أضف أكاديمية أو طالب خصوصي الأول. <Link to="/academies">ارجع للحساب</Link>
        </p>
      </section>
    )
  }

  const text = typed ?? (l.owed > 0 ? String(Math.round(l.owed)) : '')
  const amount = parseNumber(text)
  const cov = amount && amount > 0 ? coverage(l, amount) : []

  function save(e: FormEvent) {
    e.preventDefault()
    if (!amount || amount <= 0) {
      setError('اكتب المبلغ اللي استلمته.')
      return
    }
    repos.payments.create({ payerKey: key, amount, currency: BASE_CURRENCY, date, ledger: true, ...(note.trim() ? { note: note.trim() } : {}) })
    notify(`اتسجل ${egp(amount)} من ${l!.name}`)
    goBack()
  }

  return (
    <form className="form" onSubmit={save} noValidate>
      <PageHeader title="استلمت مبلغ" />

      <Field id="payer" label="من">
        <select
          id="payer"
          value={key}
          onChange={(e) => {
            setPicked(e.target.value)
            setTyped(undefined)
          }}
        >
          {payers.map((p) => (
            <option key={p.key} value={p.key}>
              {p.name}
              {p.owed > 0.5 ? `، عليه ${egp(p.owed)}` : ''}
            </option>
          ))}
        </select>
      </Field>

      <Field id="amount" label="المبلغ بالجنيه" error={error} hint={l.owed > 0.5 ? `عليه ${egp(l.owed)} عن الشهور اللي خلصت.` : 'مفيش شهور خلصت عليه دلوقتي، فالمبلغ هيتحسب مقدّم.'}>
        <input
          id="amount"
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setTyped(e.target.value)
            setError(undefined)
          }}
        />
      </Field>

      {cov.length > 0 && (
        <section className="card ac-cover" aria-label="المبلغ هيغطي">
          <h2>هيغطي</h2>
          <ul>
            {cov.map((c, i) => (
              <li key={i}>
                <span>
                  {c.debt
                    ? 'حساب قديم قبل التطبيق'
                    : c.pkg
                      ? `${c.pkg.name}: ${finished(c.pkg) ? `${shortDate(c.pkg.start)} لـ ${shortDate(c.pkg.end)}` : `من ${shortDate(c.pkg.start)}، لسه ماشي`}، ${lessonsWord(c.pkg.n)}${finished(c.pkg) ? '' : ` من ${toArabicDigits(c.pkg.size)}`}`
                      : 'رصيد للي جاي'}
                  {c.pkg && c.take < (finished(c.pkg) ? c.pkg.price : c.pkg.full) - c.pkg.paid - 0.5 && <small>، جزء منه</small>}
                </span>
                <b>{egp(c.take)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Field id="date" label="يوم الاستلام">
        <input id="date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
      </Field>

      <Field id="note" label="ملاحظة (لو حابب)">
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          سجّل
        </button>
        <button type="button" className="btn btn-quiet" onClick={goBack}>
          إلغاء
        </button>
      </div>
    </form>
  )
}
