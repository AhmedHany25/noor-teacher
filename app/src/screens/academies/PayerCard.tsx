import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { useAcademies, useAllStudents, useData, useGroups } from '../../data/data'
import { useClock } from '../../lib/clock'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { monthSize, type CycleLine, type PayerPart } from '../../domain/dues'
import { money, monthsCsv, monthsStatementText } from '../../domain/statement'
import { whatsappNumber } from '../../domain/student'
import { longDate, parseNumber, toArabicDigits } from '../../lib/format'
import { lessonsText, monthCount, monthName, monthState, type PayerRow } from './duesRows'

/** Each student's months: how far along, and what is still unpaid; an open month can be closed as it is. */
export function MonthLines({ part, all, payerKey, currency, label }: { part: PayerPart; all: CycleLine[]; payerKey: string; currency: string; label: string }) {
  const { today } = useClock()
  const [closing, setClosing] = useState<string>()
  const [moving, setMoving] = useState<string>()
  const thisMonth = today.slice(0, 7)
  if (!part.lines.length && !part.credit) return null
  return (
    <div className="du-months" role="group" aria-label={label}>
      <ul className="du-month-lines">
        {part.lines.map((l) => {
          const id = `${l.studentId}:${l.month}`
          const open = !l.complete && !l.cut
          return (
            <li key={id} className={open ? 'is-open' : 'is-done'}>
              <div className="du-ml">
                <span className="du-ml-who">
                  <b>{l.name}</b>
                  <small>
                    {monthName(l.month, today)}: {monthCount(l)} · {monthState(l)}
                  </small>
                </span>
                <b className="du-ml-amount">{l.lessons ? money(l.amount, currency) : 'اتدفع'}</b>
              </div>
              {closing !== id && moving !== id && (
                <div className="du-ml-actions">
                  {open && l.done > 0 && (
                    <button type="button" className="link-btn du-close" onClick={() => setClosing(id)}>
                      اقفله على كده
                    </button>
                  )}
                  {l.month < thisMonth && l.items.length > 0 && (
                    <button type="button" className="link-btn du-close" onClick={() => setMoving(id)}>
                      انقل حصص لشهر {monthName(thisMonth, today)}
                    </button>
                  )}
                </div>
              )}
              {closing === id && <CloseMonth line={l} all={all} payerKey={payerKey} currency={currency} onDone={() => setClosing(undefined)} />}
              {moving === id && <MoveLessons line={l} onDone={() => setMoving(undefined)} />}
            </li>
          )
        })}
      </ul>
      {part.credit > 0 && <p className="field-hint">مستلم تحت الحساب: {money(part.credit, currency)}، متخصوم من المتبقي.</p>}
    </div>
  )
}

/** «اقفله على كده»: the month ends at its last lesson; was its money received? */
function CloseMonth({ line, all, payerKey, currency, onDone }: { line: CycleLine; all: CycleLine[]; payerKey: string; currency: string; onDone: () => void }) {
  const { repos, notify } = useData()
  const { items: students } = useAllStudents()
  const { today } = useClock()
  // Paying this month pays the student's older months too.
  const owed = round(all.filter((x) => x.studentId === line.studentId && x.month <= line.month).reduce((n, x) => n + x.amount, 0))
  const [amount, setAmount] = useState(owed ? String(owed) : '')
  const name = monthName(line.month, today)
  const last = line.items.at(-1)!.key

  function close(paid: boolean) {
    const s = students.find((x) => x.id === line.studentId)
    repos.students.patch(line.studentId, { cycleCuts: [...(s?.cycleCuts ?? []), last] })
    const value = parseNumber(amount)
    if (paid && value && value > 0) repos.payments.create({ payerKey, amount: value, currency, date: today, settled: { [line.studentId]: last } })
    notify(paid && value ? `اتقفل شهر ${name} لـ${line.name} واتسجل ${money(value, currency)}` : `اتقفل شهر ${name} لـ${line.name}، وفلوسه لسه عليه`)
    onDone()
  }

  return (
    <div className="du-closing" role="group" aria-label={`قفل شهر ${name} لـ${line.name}`}>
      <p>
        شهر {name} لـ{line.name} هيتقفل على {lessonsText(line.done)}، والحصص الجاية تبدأ الشهر اللي بعده.
        {owed > 0 ? ' استلمت فلوسه؟' : ''}
      </p>
      {owed > 0 ? (
        <>
          <label className="du-closing-amount">
            <span>المبلغ</span>
            <input inputMode="decimal" aria-label="المبلغ اللي استلمته" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <div className="du-closing-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => close(true)}>
              أيوه، استلمت
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => close(false)}>
              لسه، خليها عليه
            </button>
            <button type="button" className="link-btn" onClick={onDone}>
              رجوع
            </button>
          </div>
        </>
      ) : (
        <div className="du-closing-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => close(false)}>
            اقفله
          </button>
          <button type="button" className="link-btn" onClick={onDone}>
            رجوع
          </button>
        </div>
      )}
    </div>
  )
}

const round = (x: number) => Math.round(x * 100) / 100

/**
 * Moves the last lessons of an old month to this month, whatever their dates: this month starts at the
 * first one picked, and the old month ends before it. Only a month's last lessons can move, so the
 * lessons after a picked one go with it.
 */
function MoveLessons({ line, onDone }: { line: CycleLine; onDone: () => void }) {
  const { repos, notify } = useData()
  const { items: students } = useAllStudents()
  const { today } = useClock()
  const thisMonth = today.slice(0, 7)
  const [from, setFrom] = useState(line.items.length - 1)
  const picked = line.items.slice(from)
  const count = picked.reduce((n, x) => n + x.lessons, 0)
  const target = monthName(thisMonth, today)

  function move() {
    const s = students.find((x) => x.id === line.studentId)
    const key = picked[0].key
    repos.students.patch(line.studentId, {
      cycleStarts: { ...(s?.cycleStarts ?? {}), [key]: thisMonth },
      // The old month now ends before these lessons, wherever it was closed by hand.
      cycleCuts: (s?.cycleCuts ?? []).filter((c) => c < key),
    })
    notify(`اتنقلت ${lessonsText(count)} لـ${line.name} لشهر ${target}`)
    onDone()
  }

  return (
    <div className="du-closing" role="group" aria-label={`نقل حصص ${line.name} لشهر ${target}`}>
      <p>اختار الحصص اللي تتحسب في شهر {target}. الحصص اللي بعدها بتتنقل معاها.</p>
      <ul className="du-move-list">
        {line.items.map((x, i) => (
          <li key={x.key}>
            <label>
              <input type="checkbox" checked={i >= from} onChange={(e) => setFrom(e.target.checked ? i : Math.min(i + 1, line.items.length - 1))} />
              <span>{x.key.endsWith('|opening') ? `${lessonsText(x.lessons)} قبل التطبيق` : longDate(x.date)}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="du-closing-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={move}>
          انقل {lessonsText(count)}
        </button>
        <button type="button" className="link-btn" onClick={onDone}>
          رجوع
        </button>
      </div>
    </div>
  )
}

/** How many lessons make each student's month: 4 weeks of their lessons, unless set by hand. */
function MonthSizes({ payerKey, students }: { payerKey: string; students: PayerRow['students'] }) {
  const { repos } = useData()
  const { items: groups } = useGroups()
  const { today } = useClock()
  const mine = students.filter((s) => (s.academyId ?? `student:${s.id}`) === payerKey && s.status === 'active' && !s.deletedAt)
  if (!mine.length) return null
  return (
    <ul className="du-sizes">
      {mine.map((s) => (
        <li key={s.id}>
          <span>{s.name}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            aria-label={`حصص الشهر لـ${s.name}`}
            placeholder={toArabicDigits(monthSize({ ...s, cycleLessons: undefined }, groups, today))}
            defaultValue={s.cycleLessons ?? ''}
            onBlur={(e) => {
              const n = Math.floor(Number(e.target.value))
              const next = n > 0 ? n : undefined
              if (next !== s.cycleLessons) repos.students.patch(s.id, { cycleLessons: next })
            }}
          />
        </li>
      ))}
    </ul>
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

/** One payer: a line with this month's amount and «استلمت»; tapping it opens everything else. */
export function PayerItem({ row, open, onToggle }: { row: PayerRow; open: boolean; onToggle: () => void }) {
  const { p, students, split, payments } = row
  const { now, old } = split
  const { repos, notify } = useData()
  const { today } = useClock()
  const id = useId()
  const lines = [...old.lines, ...now.lines]
  const named = (m: string) => monthName(m, today)
  const text = monthsStatementText(p.name, lines, round(now.total + old.total), now.credit + old.credit, p.currency, named)
  const guardian = p.kind === 'private' ? students.find((s) => `student:${s.id}` === p.key) : undefined
  const phone = guardian?.guardianPhone ? whatsappNumber(guardian.guardianPhone, guardian.timeZone, DEFAULT_TIME_ZONE) : null
  const waHref = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`
  const owes = now.total > 0 || old.total > 0
  const sub = p.kind === 'academy' ? `أكاديمية، ${toArabicDigits(students.filter((s) => s.academyId === p.key && s.status === 'active').length)} طالب` : 'خصوصي'
  const nowLessons = now.lines.reduce((n, l) => n + l.done, 0)

  function downloadCsv() {
    const blob = new Blob([monthsCsv(p.name, lines, p.currency, named)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `كشف ${p.name} ${today}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function removePayment(pid: string) {
    if (!window.confirm('حذف المبلغ المسجل؟')) return
    repos.payments.remove(pid)
    notify('تم حذف المبلغ')
  }

  return (
    <li className={`du-payer${owes ? ' is-owed' : ''}${open ? ' is-open' : ''}`}>
      <section aria-label={p.name}>
        <div className="du-line">
          <button type="button" className="du-who" aria-expanded={open} aria-controls={id} onClick={onToggle}>
            <Avatar name={p.name} size="sm" />
            <span className="du-name">
              <b>{p.name}</b>
              <small>{sub}</small>
            </span>
            <span className="du-amount">
              {now.total > 0 ? (
                <>
                  <b>{money(now.total, p.currency)}</b>
                  <small>{lessonsText(now.lessons)}</small>
                </>
              ) : nowLessons > 0 ? (
                <small className="du-paid">الشهر ده اتدفع ✓</small>
              ) : old.lines.length ? (
                <small>الشهر ده لسه مابدأش</small>
              ) : (
                <small className="du-paid">خالص ✓</small>
              )}
              {old.total > 0 ? (
                <small className="du-old-chip">قديم: {money(old.total, p.currency)}</small>
              ) : (
                old.lines.length > 0 && <small className="du-old-chip">شهر قديم لسه مخلصش</small>
              )}
            </span>
          </button>
          {owes && (
            <Link to={`/payments/new?payer=${encodeURIComponent(p.key)}`} className="btn btn-quiet du-take" aria-label={`تسجيل مبلغ من ${p.name}`}>
              استلمت
            </Link>
          )}
        </div>

        <div id={id} className="du-detail" hidden={!open}>
          {open && (
            <>
              <MonthLines part={now} all={lines} payerKey={p.key} currency={p.currency} label="حساب الشهر ده" />
              {!now.lines.length && !now.credit && <p className="du-note">مفيش حصص في حساب الشهر ده لسه.</p>}

              {old.lines.length > 0 && (
                <Link to="/academies/old" className="du-old-line">
                  <span>
                    حساب قديم: <b>{old.total > 0 ? money(old.total, p.currency) : 'لسه مخلصش'}</b>
                  </span>
                  <span>التفاصيل ‹</span>
                </Link>
              )}

              {payments.length > 0 && (
                <div className="du-block">
                  <h4>آخر مبالغ استلمتها</h4>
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
                {lines.length > 0 && (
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
                <summary>حصص الشهر لكل طالب</summary>
                <p className="field-hint">الشهر بيخلص لوحده لما الطالب ياخد العدد ده. فاضي = ٤ أسابيع من مواعيده.</p>
                <MonthSizes payerKey={p.key} students={students} />
              </details>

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
