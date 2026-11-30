import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { useData } from '../../data/data'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import type { PayerBatch } from '../../domain/dues'
import { monthLabel } from '../../domain/schedule'
import { money, statementCsv, statementText } from '../../domain/statement'
import { whatsappNumber } from '../../domain/student'
import { longDate, toArabicDigits } from '../../lib/format'
import { kindText, lessonsText, lineDetail, soloLineOf, type PayerRow } from './duesRows'

/** The batch's lessons: dots filling up to the payer's count, or just the number when there is none. */
function CycleDots({ count, target }: { count: number; target?: number }) {
  if (!target) return <span className="cycle-text">{lessonsText(count)}</span>
  const done = count >= target
  return (
    <span className="cycle">
      <span className="cycle-dots" aria-hidden="true">
        {Array.from({ length: target }, (_, i) => (
          <span key={i} className={i < count ? 'cd is-on' : 'cd'} />
        ))}
      </span>
      <span className="cycle-text">
        {toArabicDigits(count)} من {toArabicDigits(target)}
      </span>
      {done && <span className="tag tag-done">اكتملت الدفعة</span>}
    </span>
  )
}

/** Lessons and money since the last payment that closed a batch. */
function BatchBox({ batch, currency, solo }: { batch: PayerBatch; currency: string; solo: boolean }) {
  if (!batch.lessons) return null
  return (
    <div className="payer-batch" role="group" aria-label="الدفعة الحالية">
      <p className="batch-head">
        <b>الدفعة الحالية</b>
        {batch.start && <span> من {longDate(batch.start)}</span>}: {lessonsText(batch.lessons)} = {money(batch.total, currency)}
      </p>
      {(batch.lines.length > 1 || batch.lines.some((l) => l.target)) && (
        <ul className="batch-lines">
          {batch.lines.map((l) => (
            <li key={l.studentId}>
              {!solo && <span className="bl-name">{l.name}</span>}
              <CycleDots count={l.lessons} target={l.target} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Everything about one payer, with what can be done. */
export function PayerCard({ p, month, balance, students, batch, payments }: PayerRow) {
  const { repos, notify } = useData()
  const text = statementText(p, monthLabel(month))
  const guardian = p.kind === 'private' ? students.find((s) => `student:${s.id}` === p.key) : undefined
  const phone = guardian?.guardianPhone ? whatsappNumber(guardian.guardianPhone, guardian.timeZone, DEFAULT_TIME_ZONE) : null
  const waHref = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`
  // A private payer is one student: show their detail in the header instead of repeating the name.
  const soloLine = soloLineOf(p)
  const outstanding = Math.max(0, balance.outstanding)
  const paidShare = balance.earned > 0 ? Math.min(1, balance.received / balance.earned) : 0

  function downloadCsv() {
    const blob = new Blob([statementCsv(p, month)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `كشف ${p.name} ${month}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function removePayment(id: string) {
    if (!window.confirm('حذف المبلغ المسجل؟')) return
    repos.payments.remove(id)
    notify('تم حذف المبلغ')
  }

  return (
    <section className="payer" aria-label={p.name}>
      <header className="payer-head">
        <Avatar name={p.name} />
        <div className="payer-id">
          <h3 className="payer-name">{p.name}</h3>
          <span className="payer-kind">{kindText(p)}</span>
        </div>
        <strong className="payer-total">{money(p.total, p.currency)}</strong>
      </header>

      {soloLine ? null : p.lines.length > 0 ? (
        <ul className="payer-lines">
          {p.lines.map((l) => (
            <li key={l.studentId}>
              <Avatar name={l.name} size="sm" />
              <span className="pl-body">
                <span className="pl-name">{l.name}</span>
                <span className="pl-detail">{lineDetail(l)}</span>
              </span>
              <span className="pl-amount">{money(l.amount, p.currency)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="payer-note">لا حصص محسوبة هذا الشهر.</p>
      )}

      <BatchBox batch={batch} currency={p.currency} solo={p.kind === 'private'} />

      <div className="payer-balance-box">
        <div className="paid-bar" aria-hidden="true">
          <span style={{ width: `${Math.round(paidShare * 100)}%` }} />
        </div>
        <p className={outstanding > 0 ? 'payer-balance is-owed' : 'payer-balance'}>
          المتبقي ليك: {money(outstanding, p.currency)}
        </p>
      </div>

      {payments.length > 0 && (
        <ul className="payer-payments" aria-label={`مبالغ مستلمة من ${p.name}`}>
          {payments.map((x) => (
            <li key={x.id}>
              <span>
                استلمت {money(x.amount, x.currency)} يوم {longDate(x.date)}
              </span>
              <button type="button" className="link-btn" onClick={() => removePayment(x.id)}>
                حذف
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="payer-actions">
        <Link to={`/payments/new?payer=${encodeURIComponent(p.key)}`} className="btn btn-primary">
          تسجيل مبلغ مستلم
        </Link>
        {p.lines.length > 0 && (
          <>
            <a href={waHref} target="_blank" rel="noreferrer" className="btn btn-quiet btn-wa" aria-label="إرسال الكشف واتساب">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3z"
                />
              </svg>
              الكشف
            </a>
            <button type="button" className="btn btn-quiet" onClick={downloadCsv} aria-label="تحميل Excel">
              Excel
            </button>
          </>
        )}
      </div>
    </section>
  )
}
