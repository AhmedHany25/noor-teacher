import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useData } from '../../data/data'
import { useMissedLessons } from '../../data/useMissed'
import type { Academy } from '../../domain/academy'
import { billableKeyed } from '../../domain/dues'
import { BASE_CURRENCY, finished, openingOf, payerLedger, startOf, type LedgerInput, type PayerLedger } from '../../domain/ledger'
import type { Student } from '../../domain/student'
import { parseNumber, toArabicDigits } from '../../lib/format'
import { egp, lessonsWord, shortDate, useAccount } from './useAccount'

type Draft = {
  fx: string
  opening: 'none' | 'credit' | 'debt'
  openingAmount: string
  students: Record<string, { start: string; paid: string }>
}

/**
 * Route: /academies/review — check the account once. For each payer: where each student's current unpaid
 * month starts, money paid toward it, money from before the app, and the academy's currency in جنيه. The
 * figures are proposed from the old records; what is saved here is what the account counts from.
 */
export function ReviewScreen() {
  const { input, ledgers, loading } = useAccount()
  const missed = useMissedLessons().missed.length
  if (loading) return null
  const list = ledgers.filter((l) => l.packages.length > 0 || l.history.length > 0 || l.needsFx || !l.reviewed)
  const left = list.filter((l) => !l.reviewed)
  return (
    <>
      <PageHeader title="راجع الحساب" />
      <section className="card ac-intro">
        <p>
          الحساب بقى بشهور الطلاب: كل شهر عدد حصص، وبيتحسب لما يخلص، والفلوس بتغطي الأقدم الأول. الأرقام دي اتحسبت من اللي كنت مسجله. راجع كل جهة مرة واحدة،
          ولو حاجة مش مظبوطة عدّلها.
        </p>
        {missed > 0 && (
          <Link to="/attendance?status=none&preset=month" className="ac-warn">
            الأول: {lessonsWord(missed)} فاتت ومتسجلتش. الحصة اللي مش متسجلة مش بتتحسب.
          </Link>
        )}
        <p className="ac-note">{left.length ? `فاضل ${toArabicDigits(left.length)} من ${toArabicDigits(list.length)}.` : 'راجعت كل الجهات.'}</p>
      </section>
      {list.map((l) => (
        <PayerReview key={l.key} l={l} input={input} />
      ))}
    </>
  )
}

function PayerReview({ l, input }: { l: PayerLedger; input: LedgerInput }) {
  const { repos, notify } = useData()
  const [open, setOpen] = useState(!l.reviewed)
  const opening = openingOf(l.key, input).amount
  const [d, setD] = useState<Draft>(() => ({
    fx: l.academy?.fx ? String(l.academy.fx) : '',
    opening: opening > 0 ? 'credit' : opening < 0 ? 'debt' : 'none',
    openingAmount: opening ? String(Math.abs(Math.round(opening))) : '',
    students: Object.fromEntries(
      l.students.map((s) => {
        const st = startOf(s, input)
        return [s.id, { start: st.key ?? '', paid: st.paid ? String(Math.round(st.paid)) : '' }]
      }),
    ),
  }))
  const foreign = !!l.academy && !!l.academy.currency && l.academy.currency !== BASE_CURRENCY

  const fx = parseNumber(d.fx)
  const openAmt = d.opening === 'none' ? 0 : (parseNumber(d.openingAmount) ?? 0) * (d.opening === 'debt' ? -1 : 1)
  const students: Student[] = input.students.map((s) => {
    const x = d.students[s.id]
    return x ? { ...s, ledgerStart: x.start, ledgerPaid: parseNumber(x.paid) ?? 0, ...(l.kind === 'private' ? { ledgerOpening: openAmt } : {}) } : s
  })
  const academies: Academy[] = input.academies.map((a) => (a.id === l.key ? { ...a, ledgerOpening: openAmt, ...(fx ? { fx } : {}) } : a))
  const live = payerLedger(l.key, { ...input, students, academies })!

  function save() {
    if (foreign && !fx) {
      notify(`اكتب الـ١ ${l.academy!.currency} بكام جنيه`)
      return
    }
    for (const s of l.students) {
      const x = d.students[s.id]
      repos.students.patch(s.id, { ledgerStart: x.start, ledgerPaid: parseNumber(x.paid) ?? 0 })
    }
    if (l.academy) repos.academies.patch(l.key, { ledgerOpening: openAmt, ledgerReviewed: true, ...(fx ? { fx } : {}) })
    else if (l.student) repos.students.patch(l.student.id, { ledgerOpening: openAmt, ledgerReviewed: true })
    notify(`اتحفظ حساب ${l.name}`)
    setOpen(false)
  }

  const setStudent = (id: string, k: 'start' | 'paid', v: string) => setD({ ...d, students: { ...d.students, [id]: { ...d.students[id], [k]: v } } })

  return (
    <section className={`card ac-rev${l.reviewed ? ' is-done' : ''}`} aria-label={l.name}>
      <button type="button" className="ac-fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          {l.name} {l.reviewed && <span className="tag ac-tag-ok">اتراجع</span>}
        </span>
        <small>{live.owed > 0.5 ? `عليه ${egp(live.owed)}` : 'خالص'}</small>
      </button>
      {open && (
        <div className="ac-rev-body">
          {foreign && (
            <label className="ac-field">
              <span>
                الأكاديمية دي بالـ{l.academy!.currency}. الـ١ {l.academy!.currency} بكام جنيه؟
              </span>
              <input inputMode="decimal" value={d.fx} onChange={(e) => setD({ ...d, fx: e.target.value })} aria-label={`سعر الـ${l.academy!.currency} بالجنيه`} />
            </label>
          )}

          {l.students.map((s) => {
            const lessons = billableKeyed(s, input.sessions, input.groups)
            const x = d.students[s.id]
            const recent = lessons.slice(-40)
            const opts = [{ key: '', label: 'من أول حصة اتسجلت' }, ...recent.map((y) => ({ key: y.key, label: `من ${shortDate(y.date)}${y.lessons > 1 ? ` (${lessonsWord(y.lessons)} قبل التطبيق)` : ''}` }))]
            const last = lessons.at(-1)
            if (last) opts.push({ key: `${last.key}~`, label: 'كله اتحاسب لحد آخر حصة' })
            if (!opts.some((o) => o.key === x.start)) opts.splice(1, 0, { key: x.start, label: x.start ? `من ${shortDate(x.start.slice(0, 10))}` : 'من أول حصة' })
            const mine = live.packages.filter((p) => p.studentId === s.id)
            return (
              <div key={s.id} className="ac-rev-student">
                <b>{s.name}</b>
                <label className="ac-field">
                  <span>أول حصة في شهره اللي لسه ماتحاسبش عليه</span>
                  <select value={x.start} onChange={(e) => setStudent(s.id, 'start', e.target.value)}>
                    {opts.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ac-field">
                  <span>دفع منه قبل كده (جنيه)</span>
                  <input inputMode="decimal" value={x.paid} placeholder="٠" onChange={(e) => setStudent(s.id, 'paid', e.target.value)} />
                </label>
                <ul className="ac-sub">
                  {mine.length === 0 && <li>مفيش حصص بعد البداية دي.</li>}
                  {mine.map((p) => (
                    <li key={p.id}>
                      <span>
                        {finished(p) ? `${shortDate(p.start)} لـ ${shortDate(p.end)}` : `من ${shortDate(p.start)}، لسه ماشي`}، {p.size > 0 && !finished(p) ? `${toArabicDigits(p.n)} من ${toArabicDigits(p.size)}` : lessonsWord(p.n)}
                      </span>
                      <span>{finished(p) ? (p.paid >= p.price - 0.5 ? 'اتدفع' : `لسه ${egp(p.price - p.paid)}`) : p.paid > 0 ? `مقدّم ${egp(p.paid)}` : 'ماشي'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}

          <fieldset className="ac-field">
            <legend>فلوس من قبل كده مش داخلة في الشهور دي</legend>
            <div className="segmented">
              {(
                [
                  ['none', 'مفيش'],
                  ['credit', 'ليهم رصيد عندي'],
                  ['debt', 'عليهم فلوس'],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" aria-pressed={d.opening === k} className={`segment-btn${d.opening === k ? ' is-on' : ''}`} onClick={() => setD({ ...d, opening: k })}>
                  {t}
                </button>
              ))}
            </div>
            {d.opening !== 'none' && <input inputMode="decimal" aria-label="المبلغ بالجنيه" value={d.openingAmount} onChange={(e) => setD({ ...d, openingAmount: e.target.value })} />}
          </fieldset>

          <p className="ac-result">
            {live.owed > 0.5 ? `كده عليه ${egp(live.owed)} عن ${lessonsWord(live.due.reduce((n, p) => n + p.n, 0))}` : 'كده خالص'}
            {live.credit > 0.5 && `، وليه رصيد ${egp(live.credit)}`}.
          </p>
          <button type="button" className="btn btn-primary" onClick={save}>
            مظبوط، احفظ
          </button>
        </div>
      )}
    </section>
  )
}
