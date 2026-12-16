import '../../styles/dues.css'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { PageHeader } from '../../components/PageHeader'
import { useData } from '../../data/data'
import { money } from '../../domain/statement'
import { useClock } from '../../lib/clock'
import { longDate } from '../../lib/format'
import { useGoBack } from '../../lib/navigation'
import { lessonsText, perCurrency } from './duesRows'
import { usePayerRows } from './payersData'

/** Route: /academies/old — months the teacher closed before being paid, still waiting for their money. */
export function OldDuesScreen() {
  const { today } = useClock()
  const { repos, notify } = useData()
  useGoBack('/academies')
  const { rows, loading } = usePayerRows(today.slice(0, 7))
  if (loading) return null
  const owing = rows.filter((r) => r.split.old.total > 0 || r.split.old.lessons > 0)
  const total = perCurrency(owing.filter((r) => r.split.old.total > 0).map((r) => ({ amount: r.split.old.total, currency: r.p.currency })))

  function backToThisMonth(key: string, name: string) {
    if (!window.confirm(`حصص ${name} القديمة هترجع تتحسب مع الشهر ده. موافق؟`)) return
    if (key.startsWith('student:')) repos.students.patch(key.slice(8), { monthFrom: undefined })
    else repos.academies.patch(key, { monthFrom: undefined })
    notify('رجعت مع حساب الشهر ده')
  }

  return (
    <>
      <PageHeader title="من شهور قبل كده" subtitle="شهور قفلتها ولسه مستني فلوسها. لما تسجل إنك استلمتها بتختفي من هنا." />
      {owing.length === 0 ? (
        <section className="empty card">
          <h2>مفيش حاجة قديمة</h2>
          <p>
            كل الشهور اللي فاتت خالصة. <Link to="/academies">ارجع للمستحقات</Link>
          </p>
        </section>
      ) : (
        <>
          <p className="du-old-total">
            الإجمالي: <b>{total.join(' + ')}</b>
          </p>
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
                          <small>{o.start ? `من ${longDate(o.start)}` : ''}</small>
                        </span>
                        <span className="du-amount">
                          <b>{money(o.total, r.p.currency)}</b>
                          <small>{lessonsText(o.lessons)}</small>
                        </span>
                      </div>
                      <Link to={`/payments/new?payer=${encodeURIComponent(r.p.key)}`} className="btn btn-quiet du-take" aria-label={`تسجيل مبلغ من ${r.p.name}`}>
                        استلمت
                      </Link>
                    </div>
                    <div className="du-detail">
                      {o.lines.length > 1 && (
                        <ul className="du-lines">
                          {o.lines.map((l) => (
                            <li key={l.studentId}>
                              <span>{l.name}</span>
                              <small>{lessonsText(l.lessons)}</small>
                              <b>{money(l.amount, r.p.currency)}</b>
                            </li>
                          ))}
                        </ul>
                      )}
                      {o.credit > 0 && <p className="field-hint">مستلم تحت الحساب: {money(o.credit, r.p.currency)}، متخصوم.</p>}
                      <button type="button" className="link-btn du-undo" onClick={() => backToThisMonth(r.p.key, r.p.name)}>
                        رجّعها مع حساب الشهر ده
                      </button>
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
