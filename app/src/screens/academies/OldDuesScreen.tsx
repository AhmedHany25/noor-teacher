import '../../styles/dues.css'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { useGoBack } from '../../lib/navigation'
import { MonthLines } from './PayerCard'
import { perCurrency } from './duesRows'
import { usePayerRows } from './payersData'

/** Route: /academies/old — students' months from before this one: still running, or finished and not paid yet. */
export function OldDuesScreen() {
  const { today } = useClock()
  useGoBack('/academies')
  const { rows, loading } = usePayerRows(today.slice(0, 7))
  if (loading) return null
  const owing = rows.filter((r) => r.split.old.lines.length > 0)
  const total = perCurrency(owing.filter((r) => r.split.old.total > 0).map((r) => ({ amount: r.split.old.total, currency: r.p.currency })))

  return (
    <>
      <PageHeader title="حساب قديم" subtitle="شهور من قبل الشهر ده: لسه مخلصتش، أو خلصت ولسه فلوسها ماوصلتش. لما تخلص وتتدفع بتختفي من هنا." />
      {owing.length === 0 ? (
        <section className="empty card">
          <h2>مفيش حساب قديم</h2>
          <p>
            كل الشهور اللي فاتت خلصت واتدفعت. <Link to="/academies">ارجع للمستحقات</Link>
          </p>
        </section>
      ) : (
        <>
          {total.length > 0 && (
            <p className="du-old-total">
              الإجمالي: <b>{total.join(' + ')}</b>
            </p>
          )}
          <ul className="du-payers du-old-list">
            {owing.map((r) => {
              const o = r.split.old
              return (
                <li key={r.p.key} className="du-payer is-owed">
                  <section aria-label={r.p.name} className="du-old-item">
                    <div className="du-line">
                      <div className="du-who">
                        <Avatar name={r.p.name} size="sm" />
                        <span className="du-name">
                          <b>{r.p.name}</b>
                        </span>
                        <span className="du-amount">{o.total > 0 ? <b>{money(o.total, r.p.currency)}</b> : <small>اتدفع</small>}</span>
                      </div>
                      {o.total > 0 && (
                        <Link to={`/payments/new?payer=${encodeURIComponent(r.p.key)}`} className="btn btn-quiet du-take" aria-label={`تسجيل مبلغ من ${r.p.name}`}>
                          استلمت
                        </Link>
                      )}
                    </div>
                    <div className="du-detail">
                      <MonthLines part={o} all={[...o.lines, ...r.split.now.lines]} payerKey={r.p.key} currency={r.p.currency} label="شهور قديمة" />
                    </div>
                  </section>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
