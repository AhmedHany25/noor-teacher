import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { ParentMessage } from '../../components/ParentMessage'
import { useProfile, useSessions, useStudents } from '../../data/data'
import { STATUS_TEXT, type Session } from '../../domain/attendance'
import { ayahWords } from '../../domain/mushaf'
import { phraseOf, reviewParts, type Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { mistakesWord } from '../../domain/ratings'
import { addDays, time12, weekStart } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { markOf, noteKinds, noteText } from '../../domain/tajweed'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import { MushafTabs } from './MushafTabs'
import { PeriodReport } from './PeriodReport'

type Period = 'today' | 'week' | 'month' | 'all' | 'range'
const PERIODS: [Period, string][] = [
  ['today', 'النهارده'],
  ['week', 'الأسبوع ده'],
  ['month', 'الشهر ده'],
  ['all', 'كل الحصص'],
  ['range', 'من يوم لـ يوم'],
]

const lessonsWord = (n: number) => (n === 1 ? 'حصة واحدة' : n === 2 ? 'حصتين' : `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'حصص' : 'حصة'}`)
const timesWord = (n: number) => (n === 2 ? 'مرتين' : `${toArabicDigits(n)} مرات`)
const shortDate = (d: string) => longDate(d).replace(/^[^،]*،\s*/, '')

/** One mistake with the lesson it was made in. */
type Made = Mistake & { lesson: Session }

/**
 * Route: /mistakes?period=week[&from=&to=][&student=ID][&by=surah]
 * The mistakes log: a period, every student once; inside a student, the mistakes by lesson or by surah,
 * folded, with what keeps coming back first. A mistake opens the mushaf on its place, in its own lesson.
 * The old link /mistakes?date=2026-12-12 opens that one day.
 */
export function MistakesScreen() {
  const [params, setParams] = useSearchParams()
  const { today } = useClock()
  const { items: students, loading } = useStudents()
  const { items: sessions, loading: l2 } = useSessions()
  const [q, setQ] = useState('')
  if (loading || l2) return null

  const oldDay = params.get('date')
  const period = (oldDay ? 'range' : (params.get('period') as Period | null)) ?? (params.get('student') ? 'month' : 'week')
  const from =
    oldDay ??
    (period === 'today' ? today : period === 'week' ? weekStart(today) : period === 'month' ? `${today.slice(0, 7)}-01` : period === 'all' ? '' : (params.get('from') ?? addDays(today, -6)))
  const to = oldDay ?? (period === 'range' ? (params.get('to') ?? today) : today)
  const student = students.find((x) => x.id === params.get('student'))
  const by = params.get('by') === 'surah' ? 'surah' : 'lesson'

  function go(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    next.delete('date')
    if (oldDay && !('period' in patch)) {
      next.set('period', 'range')
      next.set('from', oldDay)
      next.set('to', oldDay)
    }
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next)
  }

  const inPeriod = sessions.filter((x) => x.date <= today && x.date >= from && x.date <= to && Object.keys(x.attendance).length > 0).sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))

  const chips = (
    <>
      <div className="log-periods" role="group" aria-label="الفترة">
        {PERIODS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={period === id}
            onClick={() => go(id === 'range' ? { period: id, from: from || addDays(today, -6), to } : { period: id, from: undefined, to: undefined })}
          >
            {label}
          </button>
        ))}
      </div>
      {period === 'range' && (
        <div className="log-range">
          <label>
            <span>من يوم</span>
            <input type="date" aria-label="من يوم" value={from} max={today} onChange={(e) => go({ period: 'range', from: e.target.value, to })} />
          </label>
          <label>
            <span>ليوم</span>
            <input type="date" aria-label="ليوم" value={to} max={today} onChange={(e) => go({ period: 'range', from, to: e.target.value })} />
          </label>
        </div>
      )}
    </>
  )

  return (
    <div className="mistakes-screen">
      <PageHeader title="سجل الأخطاء" />
      <MushafTabs current="log" studentId={student?.id} />
      {student ? (
        <StudentLog
          key={student.id}
          student={student}
          lessons={inPeriod.filter((x) => x.attendance[student.id])}
          sessions={sessions}
          by={by}
          range={{ from: from || inPeriod.at(-1)?.date || today, to }}
          periodText={period === 'range' ? (from === to ? longDate(from) : `من ${shortDate(from)} لـ ${shortDate(to)}`) : PERIODS.find((p) => p[0] === period)![1]}
          today={today}
          chips={chips}
          onBy={(v) => go({ by: v === 'surah' ? 'surah' : undefined })}
          onBack={() => go({ student: undefined, by: undefined })}
        />
      ) : (
        <>
          {chips}
          <div className="mushaf-goto log-search">
            <input type="search" aria-label="دوّر باسم الطالب" placeholder="دوّر باسم الطالب" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <StudentList students={students} lessons={inPeriod} q={q} onPick={(id) => go({ student: id })} />
        </>
      )}
    </div>
  )
}

/** Every student with lessons in the period, once: how many lessons, how many mistakes. */
function StudentList({ students, lessons, q, onPick }: { students: Student[]; lessons: Session[]; q: string; onPick: (id: string) => void }) {
  const rows = students
    .filter((st) => !q.trim() || st.name.includes(q.trim()))
    .flatMap((st) => {
      const mine = lessons.filter((x) => x.attendance[st.id])
      if (!mine.length) return []
      const present = mine.filter((x) => x.attendance[st.id].status === 'p')
      const count = present.reduce((n, x) => n + (x.notes?.[st.id]?.mistakes?.length ?? 0), 0)
      return [{ st, mine, present, count }]
    })
    .sort((a, b) => b.present.length - a.present.length || b.count - a.count || a.st.name.localeCompare(b.st.name, 'ar'))

  if (!rows.length) return <p className="log-empty">{q.trim() ? 'مفيش طالب بالاسم ده في الفترة دي.' : 'مفيش حصص متسجلة في الفترة دي.'}</p>
  return (
    <>
      <ul className="card log-list" aria-label="الطلاب">
        {rows.map(({ st, mine, present, count }) => (
          <li key={st.id}>
            <button type="button" onClick={() => onPick(st.id)}>
              <span className="log-row-text">
                <b>{st.name}</b>
                <small>{present.length ? lessonsWord(present.length) : STATUS_TEXT[mine[0].attendance[st.id].status]}</small>
              </span>
              {present.length > 0 && <span className={count ? 'log-tag is-warm' : 'log-tag is-clean'}>{count ? mistakesWord(count) : 'من غير غلط'}</span>}
              <span className="log-chev" aria-hidden="true">‹</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="lesson-hint">دوس على طالب تشوف غلطاته في الفترة دي، بالحصص أو بالسور.</p>
    </>
  )
}

function StudentLog({
  student,
  lessons,
  sessions,
  by,
  range,
  periodText,
  today,
  chips,
  onBy,
  onBack,
}: {
  student: Student
  lessons: Session[]
  sessions: Session[]
  by: 'lesson' | 'surah'
  range: { from: string; to: string }
  periodText: string
  today: string
  chips: ReactNode
  onBy: (v: 'lesson' | 'surah') => void
  onBack: () => void
}) {
  const { quran } = useQuran()
  const { profile } = useProfile()
  const kinds = useMemo(() => noteKinds(profile.noteKinds), [profile.noteKinds])
  const [open, setOpen] = useState('')
  const [sending, setSending] = useState(false)
  const wordOf = (s: number, a: number, w: number) => (quran ? ayahWords(quran, s, a)[w]?.text : undefined)

  const present = lessons.filter((x) => x.attendance[student.id].status === 'p')
  const all: Made[] = present.flatMap((x) => (x.notes?.[student.id]?.mistakes ?? []).map((m) => ({ ...m, lesson: x })))
  const toggle = (key: string) => setOpen(open === key ? '' : key)

  // Words wrong in two lessons or more of the period.
  const byWord = new Map<string, Made[]>()
  for (const m of all) {
    const k = `${m.s}:${m.a}:${m.w ?? 'a'}`
    byWord.set(k, [...(byWord.get(k) ?? []), m])
  }
  const repeats = [...byWord.values()].filter((x) => new Set(x.map((m) => m.lesson.id)).size > 1).sort((a, b) => b.length - a.length)

  const row = (m: Made, sub: string) => (
    <li key={`${m.lesson.id}-${m.s}-${m.a}-${m.w}`} style={{ '--rule': markOf(m, kinds)?.color ?? 'var(--mistake)' } as CSSProperties}>
      <Link to={`/mushaf?student=${student.id}&session=${m.lesson.id}&s=${m.s}&a=${m.a}`}>
        <b className="quran-text">{phraseOf(m, wordOf) ?? `آية ${toArabicDigits(m.a)}`}</b>
        <small>{[sub, noteText(m)].filter(Boolean).join('، ')}</small>
      </Link>
    </li>
  )

  const group = (key: string, title: string, tag: ReactNode, sum: string, inner: ReactNode) => (
    <section key={key} className="card log-group" aria-label={title}>
      <button type="button" aria-expanded={open === key} onClick={() => toggle(key)}>
        <span className="log-row-text">
          <b>{title}</b>
          {sum && open !== key && <small>{sum}</small>}
        </span>
        {tag}
        <span className="log-chev" aria-hidden="true">
          {open === key ? '⌃' : '⌄'}
        </span>
      </button>
      {open === key && inner}
    </section>
  )
  const countTag = (n: number) => <span className={n ? 'log-tag is-warm' : 'log-tag is-clean'}>{n ? mistakesWord(n) : 'من غير غلط'}</span>

  const surahs = [...new Set(all.map((m) => m.s))].sort((a, b) => all.filter((m) => m.s === b).length - all.filter((m) => m.s === a).length || a - b)
  const single = lessons.length === 1 ? lessons[0] : undefined

  return (
    <>
      <div className="log-student-head">
        <button type="button" className="icon-btn" aria-label="رجوع للطلاب" onClick={onBack}>
          ›
        </button>
        <div>
          <h2>{student.name}</h2>
          <p>
            {periodText}: {present.length ? lessonsWord(present.length) : 'ما حضرش'}، {mistakesWord(all.length)}
          </p>
        </div>
      </div>
      {chips}
      <div className="log-by" role="group" aria-label="ترتيب الغلطات">
        <button type="button" className="segment-btn" aria-pressed={by === 'lesson'} onClick={() => onBy('lesson')}>
          بالحصص
        </button>
        <button type="button" className="segment-btn" aria-pressed={by === 'surah'} onClick={() => onBy('surah')}>
          بالسور
        </button>
      </div>

      {!lessons.length && <p className="log-empty">مفيش حصص لـ{student.name} في الفترة دي.</p>}

      {repeats.length > 0 &&
        group(
          'R',
          'بتتكرر',
          <span className="log-tag is-warm">{repeats.length === 1 ? 'كلمة واحدة' : repeats.length === 2 ? 'كلمتين' : `${toArabicDigits(repeats.length)} كلمات`}</span>,
          repeats
            .slice(0, 3)
            .map((x) => `«${phraseOf(x[0], wordOf) ?? surahName(x[0].s)}»`)
            .join('، '),
          <ul className="log-rows">
            {repeats.map((x) => row(x[0], `${surahName(x[0].s)} ${toArabicDigits(x[0].a)}، ${timesWord(x.length)}: ${x.map((m) => shortDate(m.lesson.date)).join(' و')}`))}
          </ul>,
        )}

      {by === 'lesson'
        ? lessons.map((x) => {
            const status = x.attendance[student.id].status
            const ms = all.filter((m) => m.lesson.id === x.id)
            const review = reviewParts(x.notes?.[student.id])
            const title = `${longDate(x.date)}، ${time12(x.time)}`
            if (status !== 'p')
              return (
                <section key={x.id} className="card log-group" aria-label={title}>
                  <p className="log-absent">
                    <b>{title}</b>
                    <span className="log-tag">{STATUS_TEXT[status]}</span>
                  </p>
                </section>
              )
            return group(
              x.id,
              title,
              countTag(ms.length),
              [...new Set(ms.map((m) => surahName(m.s)))].join('، '),
              <>
                {review.map((t) => (
                  <p key={t} className="log-review">
                    محتاج مراجعة: {t}
                  </p>
                ))}
                {ms.length > 0 && <ul className="log-rows">{ms.map((m) => row(m, `${surahName(m.s)} ${toArabicDigits(m.a)}`))}</ul>}
                {!ms.length && !review.length && <p className="log-review">سمّع من غير غلط.</p>}
              </>,
            )
          })
        : surahs.length > 0
          ? surahs.map((s) => {
              const ms = all.filter((m) => m.s === s).sort((a, b) => a.a - b.a || (a.w ?? 0) - (b.w ?? 0))
              const notes = new Map<string, number>()
              for (const m of ms) if (m.note) notes.set(m.note, (notes.get(m.note) ?? 0) + 1)
              const top = [...notes].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${n} ${toArabicDigits(c)}`)
              const last = ms.map((m) => m.lesson.date).sort().at(-1)!
              return group(
                `S${s}`,
                `سورة ${surahName(s)}`,
                countTag(ms.length),
                [...top, `آخرها ${shortDate(last)}`].join('، '),
                <ul className="log-rows">{ms.map((m) => row(m, `آية ${toArabicDigits(m.a)}، حصة ${shortDate(m.lesson.date)}`))}</ul>,
              )
            })
          : lessons.length > 0 && <p className="log-empty">مفيش غلطات في الفترة دي.</p>}

      {lessons.length > 0 && (
        <button type="button" className="btn btn-primary btn-block log-send" aria-expanded={sending} onClick={() => setSending(!sending)}>
          {sending ? 'اقفل' : single ? 'ابعت رسالة الحصة لولي الأمر' : 'ابعت تقرير الفترة لولي الأمر'}
        </button>
      )}
      {sending && (single ? <ParentMessage session={single} student={student} /> : <PeriodReport student={student} sessions={sessions} kinds={kinds} today={today} wordOf={wordOf} initial={range} />)}
    </>
  )
}
