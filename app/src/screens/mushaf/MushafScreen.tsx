import '@fontsource/amiri-quran/arabic-400.css'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type TouchEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useData, useGroups, useProfile, useSessions, useStudents } from '../../data/data'
import type { Session } from '../../domain/attendance'
import { findLessonTarget, noteWrite } from '../../domain/lessonTarget'
import { basmala, hasBasmalaHeading, type QuranText } from '../../domain/mushaf'
import { SURAH_PAGE, juzOf, letterBudget, pageStarts, surahUnits, type Unit } from '../../domain/mushafPages'
import { mistakeCounts, repeatRule, toggleWordMistake, wordMistakeCounts, type Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { MistakeLog } from './MistakeLog'
import { RuleFocusBox } from './RuleFocusBox'
import { PassageField, WordNotes } from './MushafTools'
import { markOf, noteKinds, wordMarks, type NoteKind } from '../../domain/tajweed'
import { SURAHS } from '../../domain/surahs'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'

const SIZES = [20, 23, 26, 30, 34, 40] // px
const PREFS_KEY = 'noor-mushaf'

type Prefs = { size: number; s: number; a: number }

function loadPrefs(): Prefs {
  const fallback: Prefs = { size: window.innerWidth < 520 ? 1 : 2, s: 1, a: 1 }
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>) }
  } catch {
    return fallback
  }
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  } catch {
    // remembered for this visit only
  }
}

/** Width of the page box, following resizes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      if (el.clientWidth) setWidth(el.clientWidth)
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

/**
 * Route: /mushaf?s=78&a=1&to=10[&student=ID][&session=ID]
 * One page at a time, so it stays fast during a lesson. With a student whose lesson today is
 * recorded, one tap on a word records a mistake of the chosen kind in that lesson's notes.
 */
export function MushafScreen() {
  const [params, setParams] = useSearchParams()
  const { repos, notify } = useData()
  const { today } = useClock()
  const { quran, failed } = useQuran()
  const { items: students } = useStudents()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const [prefs, setPrefsState] = useState(loadPrefs)
  const setPrefs = (patch: Partial<Prefs>) =>
    setPrefsState((p) => {
      const next = { ...p, ...patch }
      savePrefs(next)
      return next
    })

  const studentId = params.get('student') ?? ''
  const student = students.find((x) => x.id === studentId)

  // Where mistakes go, so marking works the moment a student is chosen.
  const target = useMemo(
    () => (student ? findLessonTarget({ studentId: student.id, groups, sessions, today, linkedSessionId: params.get('session'), allowPast: true }) : undefined),
    [student, groups, sessions, params, today],
  )
  const session: Session | undefined = target?.session
  const marking = !!target

  // The lesson's passage opens by itself unless another place was asked for; outside it is dimmed.
  const passage = student ? session?.notes?.[student.id]?.passage : undefined
  const hasS = !!params.get('s')
  const usePassage = !!passage && (!hasS || (Number(params.get('s')) === passage.s && !params.get('a')))
  const s = usePassage ? passage!.s : Math.min(114, Math.max(1, Number(params.get('s')) || prefs.s))
  const atEnd = params.get('a') === 'last'
  const from = usePassage ? passage!.from : Number(params.get('a')) || (hasS ? 0 : prefs.a)
  const to = usePassage ? passage!.to : Number(params.get('to')) || 0
  const dimOutside = passage?.s === s
  /** Long press on a word: the ready notes beside it. */
  const [pop, setPop] = useState<{ a: number; w: number; x: number; y: number }>()
  /** Full-screen recitation: the mushaf alone. */
  const [focus, setFocus] = useState(false)

  const lessonMistakes: Mistake[] = useMemo(() => (student ? (session?.notes?.[student.id]?.mistakes ?? []) : []), [student, session])
  const wordCounts = useMemo(() => (student ? wordMistakeCounts(sessions, student.id, session?.id, student.clearedWords) : new Map<string, number>()), [sessions, student, session])
  // A mistake's ready note colours its word: earlier lessons' colours stay (this lesson's show filled in).
  const { profile } = useProfile()
  const kinds = useMemo(() => noteKinds(profile.noteKinds), [profile.noteKinds])
  const oldMarks = useMemo(
    () => (student ? wordMarks(sessions, student.id, kinds, session?.id, student.clearedWords) : new Map<string, NoteKind>()),
    [sessions, student, session, kinds],
  )
  const allMarks = useMemo(() => (student ? wordMarks(sessions, student.id, kinds, undefined, student.clearedWords) : new Map<string, NoteKind>()), [sessions, student, kinds])
  const ayahCounts = useMemo(
    () =>
      student
        ? mistakeCounts(
            sessions.filter((x) => x.id !== session?.id),
            student.id,
          )
        : new Map<string, number>(),
    [sessions, student, session],
  )

  function setParam(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  const reviewSurahs = (student && session?.notes?.[student.id]?.reviewSurahs) || []

  /** Saves this lesson's mistakes and whole-surah reviews for the student; empty lists are dropped. */
  function saveMarks(mistakes: Mistake[], review: number[]) {
    if (!student || !target) return
    const { mistakes: _m, reviewSurahs: _r, ...rest } = session?.notes?.[student.id] ?? {}
    const note = { ...rest, ...(mistakes.length ? { mistakes } : {}), ...(review.length ? { reviewSurahs: review } : {}) }
    const write = noteWrite(target, student.id, note, groups, Date.now())
    if (!write) return
    if (write.kind === 'patch') repos.sessions.patch(write.id, write.fields)
    else repos.sessions.put(write.id, write.value)
    if (write.recordedPresent) notify(`اتسجل حضور ${student.name}`)
  }

  /**
   * First tap marks a mistake in this lesson; a second tap takes it off again, and with it the red line
   * of older mistakes on that word (fixed now). A new mistake there later brings the line back.
   */
  function tapWord(a: number, w: number) {
    if (!student) return
    const next = toggleWordMistake(lessonMistakes, { s, a, w, type: 'hifz' })
    const removed = next.length < lessonMistakes.length
    saveMarks(next, reviewSurahs)
    const key = `${s}:${a}:${w}`
    if (removed && (wordCounts.get(key) || oldMarks.get(key))) {
      repos.students.patch(student.id, { clearedWords: { ...student.clearedWords, [key]: today } })
      notify(oldMarks.get(key) ? 'اتشالت الغلطة ولونها' : 'اتشالت الغلطة والخط الأحمر')
    }
  }

  /** From a long press: marks the word (if not marked yet) with this ready note, or changes its note. */
  function noteWord(a: number, w: number, text: string | null) {
    const same = (x: Mistake) => x.s === s && x.a === a && x.w === w
    const existing = lessonMistakes.find(same)
    if (text === null) {
      if (existing) tapWord(a, w)
    } else {
      const m: Mistake = { ...(existing ?? { s, a, w, type: 'hifz' as const }), ...(text ? { note: text } : {}) }
      if (!text) delete m.note
      saveMarks([...lessonMistakes.filter((x) => !same(x)), m], reviewSurahs)
    }
    setPop(undefined)
  }

  /** Marks a word «repeated» by hand (a mistake too, if it was not one), or takes the mark off. */
  function repeatWord(a: number, w: number) {
    const same = (x: Mistake) => x.s === s && x.a === a && x.w === w
    const existing = lessonMistakes.find(same)
    const m: Mistake = { ...(existing ?? { s, a, w, type: 'hifz' as const }) }
    if (existing?.repeated) delete m.repeated
    else m.repeated = true
    saveMarks([...lessonMistakes.filter((x) => !same(x)), m], reviewSurahs)
    setPop(undefined)
  }

  /** Saves (or clears) the lesson's passage for the student. */
  function savePassage(p: { s: number; from: number; to: number } | undefined) {
    if (!student || !target) return
    const { passage: _p, ...rest } = session?.notes?.[student.id] ?? {}
    const write = noteWrite(target, student.id, { ...rest, ...(p ? { passage: p } : {}) }, groups, Date.now())
    if (!write) return
    if (write.kind === 'patch') repos.sessions.patch(write.id, write.fields)
    else repos.sessions.put(write.id, write.value)
    if (p) setParam({ s: String(p.s), a: undefined, to: undefined })
  }

  function toggleFocus(on: boolean) {
    setFocus(on)
    setPop(undefined)
    try {
      if (on) void document.documentElement.requestFullscreen?.().catch(() => {})
      else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    } catch {
      // Full screen is a bonus: the page still hides everything else.
    }
  }

  // Leaving the browser's full screen (Back, Esc) leaves recitation mode too.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFocus(false)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    document.body.classList.toggle('mushaf-focus', focus)
    return () => document.body.classList.remove('mushaf-focus')
  }, [focus])

  function toggleReview() {
    saveMarks(lessonMistakes, reviewSurahs.includes(s) ? reviewSurahs.filter((x) => x !== s) : [...reviewSurahs, s])
  }

  function fixMistake(m: Mistake, text: string) {
    const same = (x: Mistake) => x.s === m.s && x.a === m.a && x.w === m.w
    saveMarks(
      lessonMistakes.map((x) => (same(x) ? (text ? { ...x, note: text } : (({ note: _n, ...y }) => y)(x)) : x)),
      reviewSurahs,
    )
  }

  const back = session ? `/lessons/${session.groupId}/${session.date}` : undefined
  const choices = students.filter((x) => x.status === 'active' || x.id === studentId).sort((a, b) => a.name.localeCompare(b.name, 'ar'))

  const pages = quran ? (
    <Pages
      key={`${s}-${from}-${atEnd}-${focus}`}
      quran={quran}
      s={s}
      from={from}
      to={to}
      dim={dimOutside}
      tall={focus}
      atEnd={atEnd}
      fontPx={SIZES[prefs.size]}
      marking={marking}
      lessonMistakes={lessonMistakes}
      wordCounts={wordCounts}
      oldMarks={oldMarks}
      kinds={kinds}
      ayahCounts={ayahCounts}
      onTap={tapWord}
      onLong={(a, w, x, y) => setPop({ a, w, x, y })}
      onSurah={(n, last) => setParam({ s: String(n), a: last ? 'last' : undefined, to: undefined })}
      onSeen={(a) => {
        if (prefs.s !== s || prefs.a !== a) setPrefs({ s, a })
      }}
    />
  ) : null

  const popover = pop && (
    <WordNotes
      pop={pop}
      kinds={kinds}
      marked={lessonMistakes.find((m) => m.s === s && m.a === pop.a && m.w === pop.w)}
      onPick={(text) => noteWord(pop.a, pop.w, text)}
      onRepeat={() => repeatWord(pop.a, pop.w)}
      repeatText={repeatRule(profile.repeatRule).text}
      onClose={() => setPop(undefined)}
    />
  )

  if (focus) {
    return (
      <div className="mushaf-screen is-focus">
        <div className="focus-bar">
          <button type="button" className="btn btn-quiet" onClick={() => toggleFocus(false)}>
            خروج من التسميع
          </button>
          {student && (
            <span>
              {student.name}
              {marking && ` · غلطات: ${toArabicDigits(lessonMistakes.length)}`}
            </span>
          )}
          <span className="mushaf-size">
            <button type="button" className="icon-btn" aria-label="تصغير الخط" disabled={prefs.size === 0} onClick={() => setPrefs({ size: prefs.size - 1 })}>
              أ-
            </button>
            <button type="button" className="icon-btn" aria-label="تكبير الخط" disabled={prefs.size === SIZES.length - 1} onClick={() => setPrefs({ size: prefs.size + 1 })}>
              أ+
            </button>
          </span>
        </div>
        {pages ?? (
          <p className="mushaf-loading" role="status">
            جارٍ تحميل المصحف…
          </p>
        )}
        {popover}
      </div>
    )
  }

  return (
    <div className="mushaf-screen">
      <PageHeader
        title="المصحف"
        subtitle={
          marking
            ? `مصحف ${student!.name}: دوسة على الكلمة = غلطة، والملاحظة بتلوّنها، ودوسة تانية تشيلها`
            : student
              ? `مصحف ${student.name}: غلطاته القديمة تحتها خط بلون ملاحظتها`
              : undefined
        }
        action={
          back && (
            <Link to={back} className="btn btn-ghost-light">
              رجوع للحصة
            </Link>
          )
        }
      />

      <div className="mushaf-bar card">
        <select aria-label="السورة" value={s} onChange={(e) => setParam({ s: e.target.value, a: undefined, to: undefined })}>
          {SURAHS.map(([name], i) => (
            <option key={i} value={i + 1}>
              {toArabicDigits(i + 1)}. {name}
            </option>
          ))}
        </select>
        <select aria-label="الانتقال إلى آية" value="" onChange={(e) => e.target.value && setParam({ s: String(s), a: e.target.value, to: undefined })}>
          <option value="">آية…</option>
          {Array.from({ length: SURAHS[s - 1][1] }, (_, i) => (
            <option key={i} value={i + 1}>
              الآية {toArabicDigits(i + 1)}
            </option>
          ))}
        </select>
        <select aria-label="الطالب" value={studentId} onChange={(e) => setParam({ student: e.target.value || undefined, session: undefined })}>
          <option value="">من غير طالب</option>
          {choices.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <span className="mushaf-size">
          <button type="button" className="icon-btn" aria-label="تصغير الخط" disabled={prefs.size === 0} onClick={() => setPrefs({ size: prefs.size - 1 })}>
            أ-
          </button>
          <button type="button" className="icon-btn" aria-label="تكبير الخط" disabled={prefs.size === SIZES.length - 1} onClick={() => setPrefs({ size: prefs.size + 1 })}>
            أ+
          </button>
        </span>
        <button type="button" className="btn btn-primary mushaf-focus-btn" onClick={() => toggleFocus(true)}>
          📖 وضع التسميع
        </button>
      </div>

      {marking ? (
        <div className="mushaf-brush card" role="group" aria-label="غلطات الحصة">
          <button type="button" className="brush brush-review" aria-pressed={reviewSurahs.includes(s)} onClick={toggleReview}>
            🔁 سورة {surahName(s)} كلها تحتاج مراجعة
          </button>
          <PassageField key={`${passage?.s}-${passage?.from}-${passage?.to}-${s}`} s={s} passage={passage} onSave={savePassage} />
          <span className="brush-count">
            {target?.today ? 'غلطات حصة النهارده' : `غلطات حصة ${session ? longDate(session.date) : ''}`}: <b>{toArabicDigits(lessonMistakes.length)}</b>
          </span>
        </div>
      ) : student ? (
        <p className="field-hint mushaf-note">مفيش حصص لـ{student.name} لسه، فالأخطاء مش هتتسجل. أخطاءه القديمة بس هي اللي بتظهر.</p>
      ) : (
        <p className="field-hint mushaf-note">اختار الطالب عشان تسجّل أخطاءه بدوسة على الكلمة.</p>
      )}

      {student && (
        <MistakeLog
          key={`${student.id}-${session?.id ?? ''}`}
          quran={quran}
          sessions={sessions}
          studentId={student.id}
          session={session}
          surah={s}
          lessonMistakes={lessonMistakes}
          onGo={(ns, na) => setParam({ s: String(ns), a: String(na), to: undefined })}
          onFix={marking ? fixMistake : undefined}
          kinds={kinds}
          onAddKind={(k) => {
            repos.profile.patch({ noteKinds: [...(profile.noteKinds ?? []).filter((x) => x.text !== k.text), k] })
            notify(`اتحفظت «${k.text}» ملاحظة جاهزة`)
          }}
        />
      )}

      {student && <RuleFocusBox quran={quran} name={student.name} surah={s} marks={allMarks} onGo={(na) => setParam({ a: String(na), to: undefined })} />}

      {failed ? (
        <section className="empty card">
          <p>تعذّر تحميل المصحف. اتأكد من النت وافتح الصفحة تاني.</p>
        </section>
      ) : !quran ? (
        <p className="mushaf-loading" role="status">
          جارٍ تحميل المصحف…
        </p>
      ) : (
        pages
      )}
      {popover}

      <p className="mushaf-source">
        نص المصحف من{' '}
        <a href="https://tanzil.net" target="_blank" rel="noreferrer">
          مشروع تنزيل (tanzil.net)
        </a>
      </p>
    </div>
  )
}

function Pages({
  quran,
  s,
  from,
  to,
  dim,
  tall,
  atEnd,
  fontPx,
  marking,
  lessonMistakes,
  wordCounts,
  oldMarks,
  kinds,
  ayahCounts,
  onTap,
  onLong,
  onSurah,
  onSeen,
}: {
  quran: QuranText
  s: number
  from: number
  to: number
  /** Dim the words outside from–to (the lesson's passage). */
  dim: boolean
  /** Recitation mode: the page takes more of the screen. */
  tall?: boolean
  atEnd: boolean
  fontPx: number
  marking: boolean
  lessonMistakes: Mistake[]
  wordCounts: Map<string, number>
  oldMarks: Map<string, NoteKind>
  kinds: NoteKind[]
  ayahCounts: Map<string, number>
  onTap: (a: number, w: number) => void
  onLong: (a: number, w: number, x: number, y: number) => void
  onSurah: (s: number, last: boolean) => void
  onSeen: (a: number) => void
}) {
  const { ref, width } = useWidth()
  const units = useMemo(() => surahUnits(quran, s), [quran, s])
  const lines = Math.min(15, Math.max(6, Math.floor((window.innerHeight * (tall ? 0.78 : 0.62)) / (fontPx * 2.3))))
  const starts = useMemo(() => pageStarts(units, letterBudget(width - 32, fontPx, lines)), [units, width, fontPx, lines])
  // The first word on screen; pages are recomputed around it when the font or width changes.
  const [anchor, setAnchor] = useState(() =>
    atEnd
      ? units.length - 1
      : from > 0
        ? Math.max(
            0,
            units.findIndex((u) => u.a === from),
          )
        : 0,
  )
  let page = 0
  while (page + 1 < starts.length && starts[page + 1] <= anchor) page++
  const total = starts.length
  const end = starts[page + 1] ?? units.length
  const first = units[starts[page]]
  const touch = useRef<{ x: number; y: number }>(undefined)
  // Long press on a word (while marking) opens its ready notes; the click that follows is ignored.
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean }>(undefined)
  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (!marking) return
    const b = (e.target as HTMLElement).closest<HTMLElement>('button.qw')
    if (!b) return
    const { clientX: x, clientY: y } = e
    const timer = window.setTimeout(() => {
      if (!press.current) return
      press.current.fired = true
      const r = b.getBoundingClientRect()
      onLong(Number(b.dataset.a), Number(b.dataset.w), r.left + r.width / 2, r.bottom)
    }, 450)
    press.current = { timer, x, y, fired: false }
  }
  function endPress() {
    if (press.current && !press.current.fired) {
      clearTimeout(press.current.timer)
      press.current = undefined
    }
  }
  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const p = press.current
    if (p && !p.fired && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) endPress()
  }
  function onClickCapture(e: MouseEvent<HTMLElement>) {
    if (press.current?.fired) {
      e.preventDefault()
      e.stopPropagation()
    }
    press.current = undefined
  }
  const firstA = first?.a ?? 1

  useEffect(() => {
    onSeen(firstA)
    // Only when the page changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstA])

  function go(p: number) {
    if (p < 0) {
      if (s > 1) onSurah(s - 1, true)
    } else if (p >= total) {
      if (s < 114) onSurah(s + 1, false)
    } else setAnchor(starts[p])
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement).tagName
      if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return
      if (e.key === 'ArrowLeft') go(page + 1)
      else if (e.key === 'ArrowRight') go(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function onTouchStart(e: TouchEvent) {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  function onTouchEnd(e: TouchEvent) {
    const t = touch.current
    if (!t) return
    const dx = e.changedTouches[0].clientX - t.x
    const dy = e.changedTouches[0].clientY - t.y
    // Arabic book: swiping to the right turns to the next page.
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx > 0 ? page + 1 : page - 1)
  }

  const lastA = units[end - 1]?.a ?? 1
  return (
    <>
      <div className="mushaf-frame" ref={ref}>
        <article
          className={marking ? 'mushaf-page is-marking' : 'mushaf-page'}
          style={{ fontSize: `${fontPx}px` }}
          aria-label={`نص سورة ${surahName(s)}`}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className="mushaf-top">
            <span>سورة {surahName(s)}</span>
            <span>الجزء {toArabicDigits(juzOf(s, firstA))}</span>
          </div>
          {page === 0 && (
            <div className="mushaf-head">
              <p className="mushaf-title">سورة {surahName(s)}</p>
              {hasBasmalaHeading(s) && <p className="mushaf-basmala">{basmala(quran, s)}</p>}
            </div>
          )}
          <p
            className="mushaf-text"
            onPointerDown={onPointerDown}
            onPointerUp={endPress}
            onPointerCancel={endPress}
            onPointerLeave={endPress}
            onPointerMove={onPointerMove}
            onClickCapture={onClickCapture}
            onContextMenu={(e) => marking && e.preventDefault()}
          >
            {units.slice(starts[page], end).map((u) => (
              <UnitView
                key={'end' in u ? `e${u.a}` : `${u.a}:${u.w}`}
                u={u}
                s={s}
                inRange={from > 0 && u.a >= from && u.a <= (to || from)}
                dim={dim}
                marking={marking}
                marked={'end' in u ? undefined : lessonMistakes.find((m) => m.s === s && m.a === u.a && m.w === u.w)}
                count={'end' in u ? (ayahCounts.get(`${s}:${u.a}`) ?? 0) : (wordCounts.get(`${s}:${u.a}:${u.w}`) ?? 0)}
                mark={
                  'end' in u
                    ? undefined
                    : (() => {
                        const now = lessonMistakes.find((m) => m.s === s && m.a === u.a && m.w === u.w)
                        return now ? markOf(now, kinds) : oldMarks.get(`${s}:${u.a}:${u.w}`)
                      })()
                }
                onTap={onTap}
              />
            ))}
          </p>
          <div className="mushaf-foot">
            <span className="mushaf-pnum">{toArabicDigits(page + 1)}</span>
          </div>
        </article>
      </div>

      <div className="mushaf-nav">
        <button type="button" className="btn btn-quiet" onClick={() => go(page - 1)} disabled={page === 0 && s === 1}>
          {page === 0 && s > 1 ? '› السورة السابقة' : '› السابقة'}
        </button>
        <input type="range" aria-label="رقم الصفحة" min={1} max={total} value={page + 1} disabled={total < 2} onChange={(e) => go(Number(e.target.value) - 1)} />
        <button type="button" className="btn btn-primary" onClick={() => go(page + 1)} disabled={page === total - 1 && s === 114}>
          {page === total - 1 && s < 114 ? 'السورة التالية ‹' : 'التالية ‹'}
        </button>
      </div>
      <p className="mushaf-info">
        صفحة {toArabicDigits(page + 1)} من {toArabicDigits(total)} · الآيات {toArabicDigits(firstA)}–{toArabicDigits(lastA)} · السورة في صفحة {toArabicDigits(SURAH_PAGE[s - 1])} من
        مصحف المدينة
      </p>
    </>
  )
}

function UnitView({
  u,
  s,
  inRange,
  dim,
  marking,
  marked,
  count,
  mark,
  onTap,
}: {
  u: Unit
  s: number
  inRange: boolean
  dim: boolean
  marking: boolean
  marked?: Mistake
  count: number
  mark?: NoteKind
  onTap: (a: number, w: number) => void
}) {
  if ('end' in u) {
    return (
      <>
        <span className={count > 0 ? 'ayah-no has-old' : 'ayah-no'} id={`ayah-${s}-${u.a}`} aria-label={`آية ${toArabicDigits(u.a)}`}>
          {toArabicDigits(u.a)}
        </span>{' '}
      </>
    )
  }
  // A ready note (picked now, or kept from earlier lessons) colours the word in that note's colour.
  const rule = mark
  const cls = [
    'qw',
    count >= 2 ? 'w-c3' : count === 1 ? 'w-c1' : '',
    marked ? (rule ? 'is-marked mk-rule' : `is-marked mk-${marked.type}`) : rule ? 'w-rule' : '',
    marked?.repeated ? 'is-repeated' : '',
    inRange ? 'in-range' : dim ? 'out-range' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const style = rule ? ({ '--rule': rule.color } as CSSProperties) : undefined
  return (
    <>
      {marking ? (
        <button type="button" className={cls} style={style} data-a={u.a} data-w={u.w} onClick={() => onTap(u.a, u.w)} aria-pressed={!!marked} title={rule?.text}>
          {u.word.text}
        </button>
      ) : (
        <span className={cls} style={style} title={rule?.text}>
          {u.word.text}
        </span>
      )}
      {u.word.marks && <span className="q-mark">{u.word.marks}</span>}{' '}
    </>
  )
}
