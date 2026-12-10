import type { Session } from '../domain/attendance'
import type { CommitmentOccurrence } from '../domain/commitment'
import { time12, type Group, type Occurrence } from '../domain/schedule'
import { hoursWords, toArabicDigits } from '../lib/format'

const count = (n: number, one: string, two: string, many: string) => (n === 1 ? one : n === 2 ? two : `${toArabicDigits(n)} ${many}`)

/**
 * The day at a glance: one short sentence of what today holds, then what is done so far as ticks that
 * fill in by themselves (attendance, notes, parent messages, commitments, nothing left from earlier days).
 */
export function TodayDigest({
  lessons,
  sessions,
  groups,
  commitments,
  nowTime,
  missed,
}: {
  lessons: Occurrence[]
  sessions: Session[]
  groups: Group[]
  commitments: CommitmentOccurrence[]
  nowTime: string
  missed: number
}) {
  const active = lessons.filter((o) => !o.cancelledBy)
  if (!active.length && !commitments.length) return null
  const sessionOf = (o: Occurrence) => sessions.find((s) => s.id === `${o.groupId}_${o.date}`)
  const idsOf = (o: Occurrence) => groups.find((g) => g.id === o.groupId)?.studentIds ?? []
  const recorded = active.filter((o) => {
    const s = sessionOf(o)
    return !!s && idsOf(o).every((id) => s.attendance[id])
  })
  // Students who attended today, each with their lesson.
  const attended = active.flatMap((o) => {
    const s = sessionOf(o)
    return s
      ? idsOf(o)
          .filter((id) => s.attendance[id]?.status === 'p')
          .map((id) => ({ s, id }))
      : []
  })
  const noted = attended.filter(({ s, id }) => {
    const n = s.notes?.[id]
    return !!n && (!!n.rating || !!n.mistakes?.length || !!n.memorized || !!n.reviewed || !!n.note)
  })
  const sent = attended.filter(({ s, id }) => s.sent?.[id])
  const minutes = active.reduce((n, o) => n + o.durationMin, 0)
  const left = active.filter((o) => o.time > nowTime).length
  const doneCommitments = commitments.filter((c) => c.to <= nowTime).length

  const checks = [
    active.length > 0 && { label: `سجّلت حضور الحصص (${toArabicDigits(recorded.length)} من ${toArabicDigits(active.length)})`, ok: recorded.length === active.length },
    attended.length > 0 && { label: `كتبت ملاحظات الحصص (${toArabicDigits(noted.length)} من ${toArabicDigits(attended.length)})`, ok: noted.length === attended.length },
    attended.length > 0 && { label: `بعتّ رسايل أولياء الأمور (${toArabicDigits(sent.length)} من ${toArabicDigits(attended.length)})`, ok: sent.length === attended.length },
    commitments.length > 0 && { label: `التزاماتك (${toArabicDigits(doneCommitments)} من ${toArabicDigits(commitments.length)})`, ok: doneCommitments === commitments.length },
    { label: missed ? `${count(missed, 'حصة', 'حصتين', 'حصص')} من أيام فاتت لسه من غير تسجيل` : 'مفيش حصص قديمة من غير تسجيل', ok: !missed },
  ].filter((c): c is { label: string; ok: boolean } => !!c)
  const done = checks.filter((c) => c.ok).length
  const all = done === checks.length

  const first = active[0]
  const last = active[active.length - 1]
  return (
    <section className="card today-digest" aria-label="يومك باختصار">
      <p className="digest-line">
        {active.length ? (
          <>
            النهارده <b>{count(active.length, 'حصة واحدة', 'حصتين', 'حصص')}</b> ({hoursWords(minutes)})
            {active.length > 1 ? ` من ${time12(first.time)} لـ ${time12(last.time)}` : ` الساعة ${time12(first.time)}`}
            {left ? `، فاضل ${count(left, 'حصة', 'حصتين', 'حصص')}` : '، وخلصوا'}
          </>
        ) : (
          'مفيش حصص النهارده'
        )}
        {commitments.length > 0 && <> · {count(commitments.length, 'التزام واحد', 'التزامين', 'التزامات')}</>}
      </p>
      <div className="digest-progress" aria-hidden="true">
        <span style={{ width: `${(done / checks.length) * 100}%` }} />
      </div>
      <ul className="digest-checks" aria-label={`اللي خلص النهارده: ${toArabicDigits(done)} من ${toArabicDigits(checks.length)}`}>
        {checks.map((c) => (
          <li key={c.label} className={c.ok ? 'is-done' : ''}>
            <span className="digest-box" aria-label={c.ok ? 'خلص' : 'لسه'}>
              {c.ok ? '✓' : ''}
            </span>
            {c.label}
          </li>
        ))}
      </ul>
      {all && <p className="digest-all">🎉 عاش! خلصت كل حاجة النهارده</p>}
    </section>
  )
}
