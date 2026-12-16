import { useId } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { useAcademies, useData } from '../../data/data'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import type { PayerBatch } from '../../domain/dues'
import { monthLabel } from '../../domain/schedule'
import { money, statementCsv, statementText, unpaidStatementText } from '../../domain/statement'
import { whatsappNumber } from '../../domain/student'
import { longDate, toArabicDigits } from '../../lib/format'
import { lessonsText, lineDetail, soloLineOf, type PayerRow } from './duesRows'

/** Each student's lessons not paid for yet. */
function UnpaidBox({ batch, currency, solo }: { batch: PayerBatch; currency: string; solo: boolean }) {
  if (!batch.lessons && !batch.credit) return null
  return (
    <div className="payer-batch" role="group" aria-label="لسه ماتدفعش">
      <p className="batch-head">
        <b>لسه ماتدفعش</b>: {lessonsText(batch.lessons)}
        {batch.lessons > 0 && solo && batch.start && <span> من {longDate(batch.start)}</span>}
      </p>
      {!solo && batch.lines.length > 0 && (
        <ul className="batch-lines">
          {batch.lines.map((l) => (
            <li key={l.studentId}>
              <span className="bl-name">{l.name}</span>
              <span className="cycle-text">
                {lessonsText(l.lessons)} = {money(l.amount, currency)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {batch.credit > 0 && <p className="field-hint">مستلم تحت الحساب: {money(batch.credit, currency)}، متخصوم من المتبقي.</p>}
    </div>
  )
}

/**
 * «الحساب بادئ من»: a day from which this payer's account starts clean, for all its students;
 * every lesson before it counts as paid. Empty = from the last money recorded.
 */
function TrackFrom({ payerKey, students }: { payerKey: string; students: PayerRow['students'] }) {
  const { repos, notify } = useData()
  const { items: academies } = useAcademies()
  const studentId = payerKey.startsWith('student:') ? payerKey.slice(8) : undefined
  const manual = studentId ? students.find((s) => s.id === studentId)?.trackFrom : academies.find((a) => a.id === payerKey)?.trackFrom
  function set(date: string | undefined) {
    if (studentId) repos.students.patch(studentId, { trackFrom: date })
    else repos.academies.patch(payerKey, { trackFrom: date })
    notify(date ? `الحساب بقى يبدأ من ${longDate(date)}، وكل اللي قبله اتعتبر مدفوع` : 'الحساب رجع يبدأ من آخر مبلغ مستلم')
  }
  return (
    <div className="track-from">
      <label>
        <span>الحساب بادئ من</span>
        <input type="date" aria-label="بداية الحساب" value={manual ?? ''} onChange={(e) => set(e.target.value || undefined)} />
      </label>
      {manual ? (
        <button type="button" className="link-btn" onClick={() => set(undefined)}>
          شيل البداية
        </button>
      ) : (
        <small>من آخر مبلغ مستلم. حدد يوم لو عايز تبدأ على نظيف.</small>
      )}
    </div>
  )
}

/** One payer: a line with what they owe and «استلمت»; tapping it opens everything else. */
export function PayerItem({ row, open, onToggle }: { row: PayerRow; open: boolean; onToggle: () => void }) {
  const { p, month, students, batch, payments } = row
  const { repos, notify } = useData()
  const id = useId()
  const text = batch.lessons ? unpaidStatementText(p.name, batch, p.currency) : statementText(p, monthLabel(month))
  const guardian = p.kind === 'private' ? students.find((s) => `student:${s.id}` === p.key) : undefined
  const phone = guardian?.guardianPhone ? whatsappNumber(guardian.guardianPhone, guardian.timeZone, DEFAULT_TIME_ZONE) : null
  const waHref = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`
  const owed = batch.total
  const solo = soloLineOf(p)
  const lessons = p.lines.reduce((n, l) => n + l.lessons, 0)
  const sub = p.kind === 'academy' ? `أكاديمية، ${toArabicDigits(students.filter((s) => s.academyId === p.key && s.status === 'active').length)} طالب` : 'خصوصي'

  function downloadCsv() {
    const blob = new Blob([statementCsv(p, month)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `كشف ${p.name} ${month}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function removePayment(pid: string) {
    if (!window.confirm('حذف المبلغ المسجل؟')) return
    repos.payments.remove(pid)
    notify('تم حذف المبلغ')
  }

  return (
    <li className={`du-payer${owed > 0 ? ' is-owed' : ''}${open ? ' is-open' : ''}`}>
      <section aria-label={p.name}>
        <div className="du-line">
          <button type="button" className="du-who" aria-expanded={open} aria-controls={id} onClick={onToggle}>
            <Avatar name={p.name} size="sm" />
            <span className="du-name">
              <b>{p.name}</b>
              <small>{sub}</small>
            </span>
            <span className="du-amount">
              {owed > 0 ? (
                <>
                  <b>{money(owed, p.currency)}</b>
                  {batch.lessons > 0 && <small>{lessonsText(batch.lessons)}</small>}
                </>
              ) : (
                <small className="du-paid">خالص ✓</small>
              )}
            </span>
          </button>
          {owed > 0 && (
            <Link to={`/payments/new?payer=${encodeURIComponent(p.key)}`} className="btn btn-quiet du-take" aria-label={`تسجيل مبلغ من ${p.name}`}>
              استلمت
            </Link>
          )}
        </div>

        <div id={id} className="du-detail" hidden={!open}>
          {open && (
            <>
              <UnpaidBox batch={batch} currency={p.currency} solo={p.kind === 'private'} />

              {p.lines.length > 0 && (
                <div className="du-block">
                  <h4>
                    {monthLabel(month)}: {money(p.total, p.currency)}
                    {!solo && ` (${lessonsText(lessons)})`}
                  </h4>
                  <ul className="du-lines">
                    {(solo ? [] : p.lines).map((l) => (
                      <li key={l.studentId}>
                        <span>{l.name}</span>
                        <small>{lineDetail(l)}</small>
                        <b>{money(l.amount, p.currency)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {payments.length > 0 && (
                <div className="du-block">
                  <h4>استلمت في {monthLabel(month)}</h4>
                  <ul className="du-lines" aria-label={`مبالغ مستلمة من ${p.name}`}>
                    {payments.map((x) => (
                      <li key={x.id}>
                        <span>{longDate(x.date)}</span>
                        <b>{money(x.amount, x.currency)}</b>
                        <button type="button" className="link-btn" onClick={() => removePayment(x.id)}>
                          حذف
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="du-actions">
                <Link to={`/payments/new?payer=${encodeURIComponent(p.key)}`} className="btn btn-primary">
                  تسجيل مبلغ مستلم
                </Link>
                {(p.lines.length > 0 || batch.lessons > 0) && (
                  <>
                    <a href={waHref} target="_blank" rel="noreferrer" className="btn btn-quiet btn-sm btn-wa" aria-label="إرسال الكشف واتساب">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3z"
                        />
                      </svg>
                      الكشف
                    </a>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={downloadCsv} aria-label="تحميل Excel">
                      Excel
                    </button>
                  </>
                )}
              </div>

              <details className="du-start-from">
                <summary>بداية الحساب</summary>
                <TrackFrom payerKey={p.key} students={students} />
              </details>
            </>
          )}
        </div>
      </section>
    </li>
  )
}
