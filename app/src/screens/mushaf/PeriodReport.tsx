import { useMemo, useState } from 'react'
import type { Session } from '../../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { mistakeReport, reportMessage } from '../../domain/mistakeReport'
import { mistakesWord } from '../../domain/ratings'
import { addDays } from '../../domain/schedule'
import { whatsappNumber, type Student } from '../../domain/student'
import type { NoteKind } from '../../domain/tajweed'
import { longDate, toArabicDigits } from '../../lib/format'

/** One message to the parent about the mistakes between two days: how many, what keeps coming back, what was fixed. */
export function PeriodReport({
  student,
  sessions,
  kinds,
  today,
  wordOf,
  initial,
}: {
  student: Student
  sessions: Session[]
  kinds: NoteKind[]
  today: string
  wordOf: (s: number, a: number, w: number) => string | undefined
  /** The days to start with (the log's period); the last week when not given. */
  initial?: { from: string; to: string }
}) {
  const presets = [
    { label: 'آخر أسبوع', from: addDays(today, -6) },
    { label: 'آخر ٣٠ يوم', from: addDays(today, -29) },
    { label: 'الشهر ده', from: `${today.slice(0, 7)}-01` },
  ]
  const [range, setRange] = useState(initial ?? { from: presets[0].from, to: today })
  // The text follows the days until the teacher edits it.
  const [custom, setCustom] = useState<string | null>(null)
  const pick = (r: { from: string; to: string }) => {
    setRange(r)
    setCustom(null)
  }
  const ok = !!range.from && !!range.to && range.from <= range.to
  const report = useMemo(() => mistakeReport(sessions, student, range.from, range.to, kinds), [sessions, student, range, kinds])
  const text = custom ?? reportMessage({ name: student.name, fromText: longDate(range.from || today), toText: longDate(range.to || today), report, wordOf })
  const phone = student.guardianPhone ? whatsappNumber(student.guardianPhone, student.timeZone, DEFAULT_TIME_ZONE) : null

  return (
    <section className="card period-report" aria-label="تقرير فترة">
      <h2>تقرير فترة لولي الأمر</h2>
      <div className="period-presets" role="group" aria-label="فترات جاهزة">
        {presets.map((p) => (
          <button key={p.label} type="button" aria-pressed={range.from === p.from && range.to === today} onClick={() => pick({ from: p.from, to: today })}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="period-days">
        <label>
          <span>من يوم</span>
          <input type="date" aria-label="من يوم" value={range.from} max={today} onChange={(e) => pick({ ...range, from: e.target.value })} />
        </label>
        <label>
          <span>ليوم</span>
          <input type="date" aria-label="ليوم" value={range.to} max={today} onChange={(e) => pick({ ...range, to: e.target.value })} />
        </label>
      </div>
      {!ok ? (
        <p className="field-error">اختار يومين، والأول قبل التاني.</p>
      ) : (
        <>
          <p>
            الحصص: <b>{toArabicDigits(report.lessons)}</b>، {mistakesWord(report.mistakes)}
          </p>
          <textarea aria-label="نص التقرير" className="message-text" rows={10} value={text} onChange={(e) => setCustom(e.target.value)} />
          {!phone && <p className="field-hint">مفيش رقم واتساب لولي الأمر. هتختار المحادثة بنفسك، أو ضيف الرقم من بيانات الطالب.</p>}
          <div className="log-day-actions">
            <a className="btn btn-primary" href={`https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
              إرسال على واتساب
            </a>
            <button type="button" className="btn btn-quiet" onClick={() => void navigator.clipboard?.writeText(text)}>
              نسخ
            </button>
          </div>
        </>
      )}
    </section>
  )
}
