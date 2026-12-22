import { useMemo, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { MushafTabs } from './MushafTabs'
import { ParentMessage } from '../../components/ParentMessage'
import { useProfile, useSessions, useStudents } from '../../data/data'
import { STATUS_TEXT, type Session } from '../../domain/attendance'
import { ayahWords } from '../../domain/mushaf'
import { mistakeCounts, mistakeLog, phraseOf, reviewParts, wordMistakeCounts, type Mistake, type MistakeLogEntry } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import type { Student } from '../../domain/student'
import { markOf, noteKinds, noteText, wordMarks } from '../../domain/tajweed'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import { mistakesWord } from '../../domain/ratings'
import { PeriodReport } from './PeriodReport'
import { FontSize, Pages, SIZES, useMushafPrefs } from './MushafPages'

/** What a lesson left behind, in one line: «٣ غلطات، ومطلوب مراجعة». */
function summary(e: Pick<MistakeLogEntry, 'mistakes' | 'reviewSurahs' | 'reviewPassages'>): string {
  const review = e.reviewSurahs.length + e.reviewPassages.length > 0
  return mistakesWord(e.mistakes.length) + (review ? '، وفيه مراجعة' : '')
}

/**
 * Route: /mistakes?student=ID&date=2026-12-12
 * The students' mistakes log. A student and a day: that day's mistakes on their mushaf, listed beside it,
 * ready to send to the parent. A day alone: every student who had a lesson then. A student alone: all days.
 */
export function MistakesScreen() {
  const [params, setParams] = useSearchParams()
  const { today } = useClock()
  const { items: students, loading } = useStudents()
  const { items: sessions, loading: l2 } = useSessions()
  if (loading || l2) return null

  const student = students.find((x) => x.id === params.get('student'))
  const attended = sessions.filter((x) => x.date <= today && Object.keys(x.attendance).length > 0)
  const lastDay = attended.reduce((d, x) => (x.date > d ? x.date : d), '')
  // Without a student there is always a day: the last one with lessons.
  const date = params.get('date') || (student ? '' : lastDay || today)

  function go(next: { student?: string; date?: string }) {
    const q = new URLSearchParams()
    const s = next.student ?? student?.id
    const d = next.date ?? params.get('date') ?? ''
    if (s) q.set('student', s)
    if (d) q.set('date', d)
    setParams(q)
  }

  const choices = students.filter((x) => x.status === 'active' || x.id === student?.id).sort((a, b) => a.name.localeCompare(b.name, 'ar'))

  return (
    <div className="mistakes-screen">
      <PageHeader title="سجل الأخطاء" />
      <MushafTabs current="log" studentId={student?.id} />
      <div className="mushaf-bar log-bar">
        <label>
          <span>الطالب</span>
          <select aria-label="الطالب" value={student?.id ?? ''} onChange={(e) => go({ student: e.target.value })}>
            <option value="">كل الطلاب</option>
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>اليوم</span>
          <input type="date" aria-label="اليوم" value={date} max={today} onChange={(e) => go({ date: e.target.value })} />
        </label>
      </div>

      {student ? (
        <StudentLog key={student.id} student={student} sessions={sessions} date={date} today={today} onDate={(d) => go({ date: d })} />
      ) : (
        <DayList students={students} sessions={attended.filter((x) => x.date === date)} date={date} onPick={(id) => go({ student: id, date })} />
      )}
    </div>
  )
}

/** Every student who had a lesson that day, most mistakes first. */
function DayList({ students, sessions, date, onPick }: { students: Student[]; sessions: Session[]; date: string; onPick: (id: string) => void }) {
  const rows = students
    .flatMap((st) => {
      const mine = sessions.filter((x) => x.attendance[st.id])
      if (!mine.length) return []
      const present = mine.some((x) => x.attendance[st.id].status === 'p')
      const notes = mistakeLog(mine, st.id)
      return [
        {
          st,
          present,
          status: mine[0].attendance[st.id].status,
          count: notes.reduce((n, e) => n + e.mistakes.length, 0),
          review: notes.flatMap(reviewParts),
          sent: mine.some((x) => x.sent?.[st.id]),
        },
      ]
    })
    .sort((a, b) => Number(b.present) - Number(a.present) || b.count - a.count || a.st.name.localeCompare(b.st.name, 'ar'))

  return (
    <section className="day-list" aria-label={`أخطاء ${longDate(date)}`}>
      <h2>{longDate(date)}</h2>
      {rows.length === 0 ? (
        <p className="log-empty">مفيش حصص متسجلة في اليوم ده. اختار يوم تاني من فوق.</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={r.st.id}>
              <button type="button" onClick={() => onPick(r.st.id)}>
                <b>{r.st.name}</b>
                <span className="day-review">{r.present ? (r.review.length ? `مراجعة: ${r.review.join('، ')}` : '') : STATUS_TEXT[r.status]}</span>
                {r.sent && <span className="tag tag-sent">اتبعت ✓</span>}
                {r.present && <span className={r.count ? 'day-count' : 'day-count is-clean'}>{mistakesWord(r.count)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** One student: the days with mistakes, the mushaf with the chosen day's mistakes (or all of them), and the list beside it. */
function StudentLog({ student, sessions, date, today, onDate }: { student: Student; sessions: Session[]; date: string; today: string; onDate: (d: string) => void }) {
  const { quran, failed } = useQuran()
  const { profile } = useProfile()
  const { prefs, setPrefs } = useMushafPrefs()
  const kinds = useMemo(() => noteKinds(profile.noteKinds), [profile.noteKinds])
  const log = useMemo(() => mistakeLog(sessions, student.id), [sessions, student.id])
  const days = useMemo(() => {
    const out: { date: string; count: number }[] = []
    for (const e of log) {
      const last = out.at(-1)
      if (last?.date === e.date) last.count += e.mistakes.length
      else out.push({ date: e.date, count: e.mistakes.length })
    }
    return out
  }, [log])
  const [place, setPlace] = useState<{ on: string; s: number; a: number; last?: boolean; turned?: boolean }>()
  const [sending, setSending] = useState('')

  const entries = date ? log.filter((e) => e.date === date) : log
  const lessons = date ? sessions.filter((x) => x.date === date && x.attendance[student.id]) : []

  // Opens on the first mistake (or passage to review) of what is chosen, until the teacher moves.
  const first = entries[0]
  const start =
    first?.mistakes[0] ??
    (first?.reviewPassages[0] ? { s: first.reviewPassages[0].s, a: first.reviewPassages[0].from } : first?.reviewSurahs[0] ? { s: first.reviewSurahs[0], a: 1 } : undefined)
  const at = place?.on === date ? place : { s: start?.s ?? prefs.s, a: start?.a ?? 1, last: false, turned: false }
  const goTo = (s: number, a: number, last = false) => setPlace({ on: date, s, a, last })

  const shown = useMemo(() => {
    const mine = date ? sessions.filter((x) => x.date === date) : sessions
    return {
      mistakes: date ? mine.flatMap((x) => x.notes?.[student.id]?.mistakes ?? []) : [],
      words: date ? new Map<string, number>() : wordMistakeCounts(mine, student.id),
      marks: date ? new Map() : wordMarks(mine, student.id, kinds),
      ayahs: mistakeCounts(mine, student.id),
    }
  }, [sessions, date, student.id, kinds])

  const wordOf = (s: number, a: number, w: number) => (quran ? ayahWords(quran, s, a)[w]?.text : undefined)

  return (
    <>
      <div className="day-chips" role="group" aria-label="أيام فيها أخطاء">
        <button type="button" aria-pressed={!date} onClick={() => onDate('')}>
          كل الأيام
        </button>
        {days.map((d) => (
          <button key={d.date} type="button" aria-pressed={date === d.date} onClick={() => onDate(d.date)}>
            {longDate(d.date)}
            {d.count > 0 && <b>{toArabicDigits(d.count)}</b>}
          </button>
        ))}
      </div>

      <div className="mushaf-desk has-side">
        <div className="mushaf-main">
          {failed ? (
            <section className="empty card">
              <p>تعذّر تحميل المصحف. اتأكد من النت وافتح الصفحة تاني.</p>
            </section>
          ) : !quran ? (
            <p className="mushaf-loading" role="status">
              جارٍ تحميل المصحف…
            </p>
          ) : (
            <Pages
              key={prefs.layout === 'madinah' ? 'madinah' : `${date}-${at.s}-${at.a}-${!!at.last}`}
              quran={quran}
              s={at.s}
              from={at.a}
              to={0}
              tint={!at.turned}
              layout={prefs.layout}
              onLayout={(layout) => setPrefs({ layout })}
              onPlace={(s, a) => setPlace({ on: date, s, a, turned: true })}
              atEnd={!!at.last}
              fontPx={SIZES[prefs.size]}
              marking={false}
              lessonMistakes={shown.mistakes}
              wordCounts={shown.words}
              oldMarks={shown.marks}
              kinds={kinds}
              ayahCounts={shown.ayahs}
              review={entries.flatMap((e) => e.reviewPassages)}
              reviewWhole={entries.flatMap((e) => e.reviewSurahs)}
              onSurah={(s, last) => goTo(s, 1, last)}
            />
          )}
          <FontSize size={prefs.size} onSize={(size) => setPrefs({ size })} />
        </div>

        <aside className="mushaf-side" aria-label="أخطاء الطالب">
          {date && lessons.length === 0 && (
            <p className="log-empty">
              مفيش حصة متسجلة لـ{student.name} يوم {longDate(date)}. اختار يوم من اللي فوق.
            </p>
          )}
          {!date && (
            <button type="button" className="btn btn-primary" aria-expanded={sending === 'period'} onClick={() => setSending(sending === 'period' ? '' : 'period')}>
              {sending === 'period' ? 'اقفل التقرير' : 'ابعت تقرير فترة لولي الأمر'}
            </button>
          )}
          {!date && sending === 'period' && <PeriodReport student={student} sessions={sessions} kinds={kinds} today={today} wordOf={wordOf} />}
          {!date && log.length === 0 && <p className="log-empty">مفيش أخطاء متسجلة لـ{student.name} لسه.</p>}

          {(date ? lessons.map((x) => ({ id: x.id, date: x.date })) : log.map((e) => ({ id: e.sessionId, date: e.date }))).map(({ id, date: day }) => {
            const e = log.find((x) => x.sessionId === id)
            const lesson = sessions.find((x) => x.id === id)!
            const status = lesson.attendance[student.id]?.status
            return (
              <section key={id} className="card log-day" aria-label={`أخطاء ${longDate(day)}`}>
                <div className="log-day-head">
                  <h2>{date ? longDate(day) : <button onClick={() => onDate(day)}>{longDate(day)}</button>}</h2>
                  <span>{status && status !== 'p' ? STATUS_TEXT[status] : summary(e ?? { mistakes: [], reviewSurahs: [], reviewPassages: [] })}</span>
                </div>
                {e &&
                  reviewParts(e).map((x) => (
                    <p key={x} className="log-review">
                      محتاج مراجعة: {x}
                    </p>
                  ))}
                {e && e.mistakes.length > 0 && (
                  <MistakeRows mistakes={e.mistakes} onGo={(m) => goTo(m.s, m.a)} text={(m) => phraseOf(m, wordOf)} color={(m) => markOf(m, kinds)?.color} />
                )}
                {date && (
                  <div className="log-day-actions">
                    <button type="button" className="btn btn-primary" aria-expanded={sending === id} onClick={() => setSending(sending === id ? '' : id)}>
                      {sending === id ? 'اقفل الرسالة' : 'ابعت لولي الأمر'}
                    </button>
                    <Link className="btn btn-quiet" to={`/mushaf?student=${student.id}&session=${id}&s=${at.s}&a=${at.a}`}>
                      عدّل في المصحف
                    </Link>
                  </div>
                )}
              </section>
            )
          })}
        </aside>
      </div>

      {lessons
        .filter((x) => x.id === sending)
        .map((x) => (
          <ParentMessage key={x.id} session={x} student={student} />
        ))}
    </>
  )
}

/** A lesson's mistakes, by surah; a tap turns the mushaf to the place. */
function MistakeRows({
  mistakes,
  onGo,
  text,
  color,
}: {
  mistakes: Mistake[]
  onGo: (m: Mistake) => void
  text: (m: Mistake) => string | undefined
  color: (m: Mistake) => string | undefined
}) {
  const surahs = [...new Set(mistakes.map((m) => m.s))]
  return (
    <>
      {surahs.map((s) => (
        <div key={s} className="log-surah">
          <h3>سورة {surahName(s)}</h3>
          <ul>
            {mistakes
              .filter((m) => m.s === s)
              .map((m, i) => (
                <li key={i} style={{ '--rule': color(m) ?? 'var(--mistake)' } as CSSProperties}>
                  <button type="button" onClick={() => onGo(m)}>
                    <span className="row-ayah">آية {toArabicDigits(m.a)}</span>
                    {text(m) && <b className="quran-text">{text(m)}</b>}
                    {(noteText(m) || m.repeated) && <span className="row-note">{[noteText(m), m.repeated ? 'غلطة متكررة' : ''].filter(Boolean).join('، ')}</span>}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </>
  )
}
