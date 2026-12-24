import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useData } from '../../data/data'
import type { PayerLedger } from '../../domain/ledger'
import type { Student } from '../../domain/student'
import { toArabicDigits } from '../../lib/format'
import { egp, lessonsWord, shortDate, useAccount } from './useAccount'

/**
 * Route: /academies/start — «ابدأ الحساب». At the start of a student's new month the teacher starts their account:
 * from that day the account counts their lessons, and all before it is settled (nothing owed, nothing paid).
 * Once every student of an academy is started, its account is at zero from the first of those days.
 */
export function StartScreen() {
  const { ledgers, loading, today } = useAccount()
  const [params] = useSearchParams()
  const only = params.get('student')
  if (loading) return null
  const live = (s: Student) => !s.deletedAt && s.status !== 'left'
  const payers = ledgers
    .map((l) => ({ l, students: l.students.filter((s) => live(s) && (!only || s.id === only)) }))
    .filter((x) => x.students.length > 0)
    .sort((a, b) => Number(a.l.kind === 'private') - Number(b.l.kind === 'private') || a.l.name.localeCompare(b.l.name, 'ar'))
  const started = payers.flatMap((x) => x.students).filter((s) => s.ledgerFresh).length
  const all = payers.flatMap((x) => x.students).length

  return (
    <>
      <PageHeader title="ابدأ الحساب" />
      <section className="card st-intro">
        <p>
          الحساب واقف على صفر. لما شهر الطالب الجديد يبدأ، دوس «ابدأ»، ومن اليوم ده بس الحساب بيعدّ حصصه. كل ما حصص شهره تكمل، شهره
          بيتقفل ويبدأ اللي بعده، بعيد عن الشهور الميلادية. واللي قبل اليوم ده مش داخل في الحساب، لا فلوس عليه ولا فلوس اتدفعت.
        </p>
        <p className="muted">
          بدأت {toArabicDigits(started)} من {toArabicDigits(all)}. لو الطالب بدأ شهره قبل النهارده، غيّر التاريخ قبل ما تدوس.
        </p>
      </section>
      {payers.map(({ l, students }) => (
        <PayerBlock key={l.key} l={l} students={students} today={today} />
      ))}
      {only && (
        <Link to="/academies/start" className="btn">
          كل الطلاب
        </Link>
      )}
    </>
  )
}

function PayerBlock({ l, students, today }: { l: PayerLedger; students: Student[]; today: string }) {
  return (
    <section className="card st-payer" aria-label={l.name}>
      <h2>
        {l.kind === 'academy' ? l.name : 'خصوصي'}
        {l.fresh && <span className="tag ac-tag-ok">بادئ من {shortDate(l.fresh)}</span>}
      </h2>
      <ul className="st-list">
        {students.map((s) => (
          <StudentRow key={s.id} s={s} l={l} today={today} />
        ))}
      </ul>
    </section>
  )
}

function StudentRow({ s, l, today }: { s: Student; l: PayerLedger; today: string }) {
  const { repos, notify } = useData()
  const [day, setDay] = useState(today)
  const mine = l.packages.filter((p) => p.studentId === s.id)
  const n = mine.reduce((a, p) => a + p.n, 0)
  const owed = mine.filter((p) => p.complete || p.cut).reduce((a, p) => a + Math.max(0, p.price - p.paid), 0)

  if (s.ledgerFresh)
    return (
      <li className="st-row is-on">
        <span>
          <b>{s.name}</b>
          <small>
            بدأ من {shortDate(s.ledgerFresh)}: {n ? `اتحسب له ${lessonsWord(n)}` : 'لسه مفيش حصص'}
            {owed > 0.5 ? `، عليه ${egp(owed)}` : ''}
          </small>
        </span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (!window.confirm(`تلغي بداية حساب ${s.name}؟ هيرجع واقف على صفر لحد ما تبدأه تاني.`)) return
            repos.students.patch(s.id, { ledgerFresh: '' })
            notify(`اتلغت بداية حساب ${s.name}`)
          }}
        >
          إلغاء
        </button>
      </li>
    )

  return (
    <li className="st-row">
      <span>
        <b>{s.name}</b>
        <input type="date" aria-label={`يوم بداية حساب ${s.name}`} value={day} max={today} onChange={(e) => setDay(e.target.value || today)} />
      </span>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => {
          repos.students.patch(s.id, { ledgerFresh: day })
          notify(`حساب ${s.name} بدأ من ${day === today ? 'النهارده' : shortDate(day)}`)
        }}
      >
        ابدأ
      </button>
    </li>
  )
}
