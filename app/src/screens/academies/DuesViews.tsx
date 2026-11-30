import { Fragment, useId, useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { money } from '../../domain/statement'
import { toArabicDigits } from '../../lib/format'
import { PayerCard } from './PayerCard'
import { STAGES, batchText, kindText, owedBy, perCurrency, receivedFrom, stageOf, type PayerRow } from './duesRows'

const payPath = (r: PayerRow) => `/payments/new?payer=${encodeURIComponent(r.p.key)}`

/** One payer opens at a time. */
function useOpen() {
  const [open, setOpen] = useState<string>()
  return { isOpen: (r: PayerRow) => open === r.p.key, toggle: (r: PayerRow) => setOpen(open === r.p.key ? undefined : r.p.key) }
}

/** One line per payer, opening to the full card: made for the phone. */
export function DuesList({ rows }: { rows: PayerRow[] }) {
  const { isOpen, toggle } = useOpen()
  const id = useId()
  return (
    <ul className="dv-list" aria-label="الجهات">
      {rows.map((r, i) => {
        const owed = owedBy(r)
        const batch = batchText(r)
        return (
          <li key={r.p.key} className={`dv-item st-${stageOf(r)}`}>
            <button type="button" className="dv-line" aria-expanded={isOpen(r)} aria-controls={`${id}-${i}`} onClick={() => toggle(r)}>
              <Avatar name={r.p.name} size="sm" />
              <span className="dv-who">
                <b>{r.p.name}</b>
                <small>
                  {kindText(r.p)}
                  {r.p.total > 0 && ` · الشهر: ${money(r.p.total, r.p.currency)}`}
                </small>
                {batch && <small>الدفعة: {batch}</small>}
              </span>
              <span className="dv-owed">
                <b>{owed ? money(owed, r.p.currency) : '✓'}</b>
                <small>{owed ? 'المتبقي' : 'خالص'}</small>
              </span>
            </button>
            <div id={`${id}-${i}`} className="dv-open" hidden={!isOpen(r)}>
              {isOpen(r) && <PayerCard {...r} />}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

type Column = 'name' | 'lessons' | 'total' | 'received' | 'owed' | 'batch'
const COLUMNS: { id: Column; label: string }[] = [
  { id: 'name', label: 'الجهة' },
  { id: 'lessons', label: 'الحصص' },
  { id: 'total', label: 'مستحق الشهر' },
  { id: 'received', label: 'استلمت الشهر ده' },
  { id: 'owed', label: 'المتبقي ليك' },
  { id: 'batch', label: 'الدفعة الحالية' },
]
const lessonsOf = (r: PayerRow) => r.p.lines.reduce((n, l) => n + l.lessons, 0)
const VALUE: Record<Exclude<Column, 'name'>, (r: PayerRow) => number> = {
  lessons: lessonsOf,
  total: (r) => r.p.total,
  received: receivedFrom,
  owed: owedBy,
  batch: (r) => r.batch.lessons,
}
const MONEY: Column[] = ['total', 'received', 'owed']

/** All the numbers side by side, sortable: made for the computer. */
export function DuesTable({ rows }: { rows: PayerRow[] }) {
  const { isOpen, toggle } = useOpen()
  const [sort, setSort] = useState<{ by: Column; down: boolean }>()
  const sorted = [...rows]
  if (sort) {
    const dir = sort.down ? -1 : 1
    const { by } = sort
    sorted.sort((a, b) => {
      if (by === 'name') return dir * a.p.name.localeCompare(b.p.name, 'ar')
      // Amounts of different currencies cannot be compared: each currency stays together.
      const currency = MONEY.includes(by) ? a.p.currency.localeCompare(b.p.currency, 'ar') : 0
      return currency || dir * (VALUE[by](a) - VALUE[by](b))
    })
  }
  const sum = (value: (r: PayerRow) => number) =>
    perCurrency(rows.filter((r) => value(r)).map((r) => ({ amount: value(r), currency: r.p.currency }))).map((x) => <span key={x}>{x}</span>)
  const amount = (n: number, r: PayerRow) => (n ? money(n, r.p.currency) : '–')

  return (
    <div className="dv-scroll" tabIndex={0} role="region" aria-label="جدول المستحقات">
      <table className="dv-table">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.id} scope="col" aria-sort={sort?.by === c.id ? (sort.down ? 'descending' : 'ascending') : undefined}>
                <button type="button" onClick={() => setSort({ by: c.id, down: sort?.by === c.id ? !sort.down : c.id !== 'name' })}>
                  {c.label}
                  <span aria-hidden="true">{sort?.by === c.id ? (sort.down ? ' ▾' : ' ▴') : ''}</span>
                </button>
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">تسجيل</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const owed = owedBy(r)
            return (
              <Fragment key={r.p.key}>
                <tr className={`st-${stageOf(r)}`}>
                  <th scope="row">
                    <button type="button" className="dv-name" aria-expanded={isOpen(r)} onClick={() => toggle(r)}>
                      <b>{r.p.name}</b>
                      <small>{r.p.kind === 'academy' ? `أكاديمية · ${toArabicDigits(r.p.lines.length)} طالب` : 'خصوصي'}</small>
                    </button>
                  </th>
                  <td>{toArabicDigits(lessonsOf(r))}</td>
                  <td>{amount(r.p.total, r)}</td>
                  <td>{amount(receivedFrom(r), r)}</td>
                  <td className={owed ? 'is-owed' : undefined}>{owed ? money(owed, r.p.currency) : 'خالص ✓'}</td>
                  <td>{batchText(r) || '–'}</td>
                  <td>
                    <Link to={payPath(r)} className="btn btn-quiet" aria-label={`تسجيل مبلغ من ${r.p.name}`}>
                      استلمت
                    </Link>
                  </td>
                </tr>
                {isOpen(r) && (
                  <tr className="dv-detail">
                    <td colSpan={COLUMNS.length + 1}>
                      <div className="dv-open">
                        <PayerCard {...r} />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">الإجمالي</th>
            <td>{toArabicDigits(rows.reduce((n, r) => n + lessonsOf(r), 0))}</td>
            <td className="dv-sum">{sum(VALUE.total)}</td>
            <td className="dv-sum">{sum(receivedFrom)}</td>
            <td className="dv-sum">{sum(owedBy)}</td>
            <td />
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Payers by what to do next: columns on the computer, sections on the phone. */
export function DuesBoard({ rows }: { rows: PayerRow[] }) {
  const { isOpen, toggle } = useOpen()
  return (
    <div className="dv-board">
      {STAGES.map((s) => {
        const list = rows.filter((r) => stageOf(r) === s.id)
        const total = perCurrency(list.filter(owedBy).map((r) => ({ amount: owedBy(r), currency: r.p.currency })))
        return (
          <section key={s.id} className={`dv-stage st-${s.id}`} aria-label={s.title}>
            <h3>
              {s.title} <span>({toArabicDigits(list.length)})</span>
            </h3>
            {total.length > 0 && <p className="dv-stage-total">{total.join(' · ')}</p>}
            {list.length === 0 && <p className="field-hint">مفيش حد هنا.</p>}
            {list.map((r) => (
              <article key={r.p.key} className="dv-tile">
                <div className="dv-tile-head">
                  <b>{r.p.name}</b>
                  {owedBy(r) > 0 && <strong>{money(owedBy(r), r.p.currency)}</strong>}
                </div>
                <small>
                  {kindText(r.p)}
                  {batchText(r) && ` · الدفعة: ${batchText(r)}`}
                </small>
                <div className="dv-tile-actions">
                  {owedBy(r) > 0 && (
                    <Link to={payPath(r)} className="btn btn-quiet" aria-label={`تسجيل مبلغ من ${r.p.name}`}>
                      استلمت
                    </Link>
                  )}
                  <button type="button" className="link-btn" aria-expanded={isOpen(r)} aria-label={`تفاصيل ${r.p.name}`} onClick={() => toggle(r)}>
                    {isOpen(r) ? 'إخفاء التفاصيل' : 'التفاصيل والكشف'}
                  </button>
                </div>
                {isOpen(r) && (
                  <div className="dv-open">
                    <PayerCard {...r} />
                  </div>
                )}
              </article>
            ))}
          </section>
        )
      })}
    </div>
  )
}
