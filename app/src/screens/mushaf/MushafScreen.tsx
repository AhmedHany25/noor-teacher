import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AyahPlayer } from '../../components/AyahPlayer'
import { ayahCount } from '../../domain/quran'
import type { AyahRange } from '../../domain/recitation'
import { firstName, playStyleOf } from '../../domain/student'
import { PageHeader } from '../../components/PageHeader'
import { MoreIcon, SearchIcon } from '../../components/icons'
import { parseGoTo } from '../../domain/goTo'
import { MushafTabs } from './MushafTabs'
import { useData, useGroups, useProfile, useSessions, useStudents, useTafsirPics } from '../../data/data'
import { slidesIn, surahHasPics, type PicSlide } from '../../domain/tafsirPics'
import { PicViewer } from '../../components/PicViewer'
import type { Session } from '../../domain/attendance'
import { findLessonTarget, noteWrite } from '../../domain/lessonTarget'
import { ayahWords } from '../../domain/mushaf'
import {
  coversWord,
  joinWords,
  mistakeCounts,
  mistakeWords,
  neighbourMistake,
  repeatRule,
  noteTask,
  suggestedStart,
  reviewDue,
  taskText,
  hasTask,
  reviewKey,
  recitePlan,
  passageQuery,
  taskFor,
  toggleWordMistake,
  wordMistakeCounts,
  type LessonNote,
  type Mistake,
  type Passage,
  type ReviewItem,
} from '../../domain/notes'
import { MistakeLog } from './MistakeLog'
import { FontSize, Pages, SIZES, useMushafPrefs } from './MushafPages'
import { RuleFocusBox } from './RuleFocusBox'
import { TaskBox, TaskEditor } from '../../components/TaskBox'
import { DueReview, PassageField, ReviewField, WordNotes } from './MushafTools'
import { noteKinds, wordMarks, type WordMark } from '../../domain/tajweed'
import { addDays } from '../../domain/schedule'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import { draftOf } from '../../lib/rangeDraft'

/**
 * Route: /mushaf?s=78&a=1&to=10[&student=ID][&session=ID]
 * One page at a time, so it stays fast during a lesson. With a student whose lesson today is
 * recorded, one tap on a word records a mistake of the chosen kind in that lesson's notes.
 */
export function MushafScreen() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { repos, notify } = useData()
  const { today } = useClock()
  const { quran, failed } = useQuran()
  const { items: students } = useStudents()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const { prefs, setPrefs } = useMushafPrefs()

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
  /** Only turned the page (Madinah pages): the place is remembered, not tinted. */
  const turned = params.get('t') === '1'
  /** Long press on a word: the ready notes beside it. */
  const [pop, setPop] = useState<{ s: number; a: number; w: number; x: number; y: number }>()
  /** The word tapped last: next to another mistake, maybe the two are one. */
  const [tapped, setTapped] = useState<{ s: number; a: number; w: number }>()
  /** Writing what is asked for the next lesson. */
  const [nextOpen, setNextOpen] = useState(false)
  /** ⋯: page style and font size. */
  const [menu, setMenu] = useState(false)
  // The reciter's voice: the lesson's passage, or the surah from where the page is.
  const [listen, setListen] = useState<AyahRange | null>(null)
  const [playing, setPlaying] = useState<{ s: number; a: number } | null>(null)
  const [goText, setGoText] = useState('')
  const [goError, setGoError] = useState('')
  /** Full-screen recitation: the mushaf alone. */
  const [focus, setFocus] = useState(false)
  /** The illustrated tafsir open on the whole screen. */
  const [pics, setPics] = useState<PicSlide[] | null>(null)
  const { items: myPics } = useTafsirPics()

  const lessonMistakes: Mistake[] = useMemo(() => (student ? (session?.notes?.[student.id]?.mistakes ?? []) : []), [student, session])
  const wordCounts = useMemo(() => (student ? wordMistakeCounts(sessions, student.id, session?.id, student.clearedWords) : new Map<string, number>()), [sessions, student, session])
  // A mistake's ready note colours its word: earlier lessons' colours stay (this lesson's show filled in).
  const { profile } = useProfile()
  const kinds = useMemo(() => noteKinds(profile.noteKinds), [profile.noteKinds])
  const oldMarks = useMemo(
    () => (student ? wordMarks(sessions, student.id, kinds, session?.id, student.clearedWords) : new Map<string, WordMark>()),
    [sessions, student, session, kinds],
  )
  const allMarks = useMemo(() => (student ? wordMarks(sessions, student.id, kinds, undefined, student.clearedWords) : new Map<string, WordMark>()), [sessions, student, kinds])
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
    next.delete('t')
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    // Madinah pages are long: they scroll to the place themselves, not to the top of the screen.
    setParams(next, { replace: true, state: { stay: prefs.layout === 'madinah' } })
  }

  const note: LessonNote = (student && session?.notes?.[student.id]) || {}
  const reviewSurahs = note.reviewSurahs ?? []
  const reviewPassages = note.reviewPassages ?? []

  // What earlier lessons asked to review: «راجعها» ticks it off, «لسه» asks for it again from this lesson.
  const lessonDate = session?.date ?? target?.occ?.date ?? today
  const due = useMemo(() => (student ? reviewDue(sessions, student.id, lessonDate) : []), [student, sessions, lessonDate])
  const dueState = (x: ReviewItem): 'done' | 'again' | undefined => {
    if (note.reviewDone?.includes(x.key)) return 'done'
    const again = x.passage ? reviewPassages.some((p) => reviewKey(p) === x.key) : reviewSurahs.includes(x.s)
    return again ? 'again' : undefined
  }
  const open = due.filter((x) => dueState(x) !== 'done')
  function setDue(x: ReviewItem, to: 'done' | 'again' | undefined) {
    const again = to === 'again'
    saveNote({
      reviewDone: [...(note.reviewDone ?? []).filter((k) => k !== x.key), ...(to === 'done' ? [x.key] : [])],
      reviewSurahs: x.passage ? reviewSurahs : [...reviewSurahs.filter((n) => n !== x.s), ...(again ? [x.s] : [])],
      reviewPassages: x.passage ? [...reviewPassages.filter((p) => reviewKey(p) !== x.key), ...(again ? [x.passage] : [])] : reviewPassages,
    })
  }

  /** Changes this lesson's note for the student; empty lists and undefined fields are dropped. */
  function saveNote(patch: Partial<LessonNote>) {
    if (!student || !target) return
    const next = Object.fromEntries(Object.entries({ ...note, ...patch }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as LessonNote
    const write = noteWrite(target, student.id, next, groups, Date.now())
    if (!write) return
    if (write.kind === 'patch') repos.sessions.patch(write.id, write.fields)
    else repos.sessions.put(write.id, write.value)
    if (write.recordedPresent) notify(`اتسجل حضور ${student.name}`)
  }

  /**
   * First tap marks a mistake in this lesson; a second tap takes it off again (joined words together), and
   * with it the red line of older mistakes there (fixed now). A new mistake there later brings the line back.
   */
  function tapWord(s: number, a: number, w: number) {
    if (!student) return
    const was = lessonMistakes.find((m) => coversWord(m, s, a, w))
    saveNote({ mistakes: toggleWordMistake(lessonMistakes, { s, a, w, type: 'hifz' }) })
    setTapped(was ? undefined : { s, a, w })
    if (!was) return
    const keys = mistakeWords(was)
      .map((x) => `${s}:${a}:${x}`)
      .filter((k) => wordCounts.get(k) || oldMarks.get(k))
    if (!keys.length) return
    repos.students.patch(student.id, { clearedWords: { ...student.clearedWords, ...Object.fromEntries(keys.map((k) => [k, today])) } })
    notify(keys.some((k) => oldMarks.get(k)) ? 'اتشالت الغلطة ولونها' : 'اتشالت الغلطة والخط الأحمر')
  }

  /** Changes (or makes) the mistake on this word. */
  function editWord(s: number, a: number, w: number, change: (m: Mistake) => Mistake) {
    const existing = lessonMistakes.find((m) => coversWord(m, s, a, w))
    saveNote({ mistakes: [...lessonMistakes.filter((x) => x !== existing), change(existing ?? { s, a, w, type: 'hifz' })] })
  }

  /** From a long press: marks the word (if not marked yet) with this ready note, or changes its note. */
  function noteWord(s: number, a: number, w: number, text: string | null) {
    if (text !== null) editWord(s, a, w, ({ note: _n, ...m }) => (text ? { ...m, note: text } : m))
    else if (lessonMistakes.some((m) => coversWord(m, s, a, w))) tapWord(s, a, w)
    setPop(undefined)
  }

  /** Marks a word «repeated» by hand (a mistake too, if it was not one), or takes the mark off. */
  function repeatWord(s: number, a: number, w: number) {
    editWord(s, a, w, ({ repeated, ...m }) => (repeated ? m : { ...m, repeated: true }))
    setPop(undefined)
  }

  /** Makes these words one mistake (reading them together went wrong), counted once. */
  function join(s: number, a: number, from: number, to: number) {
    saveNote({ mistakes: joinWords(lessonMistakes, { s, a, from, to }) })
    setTapped(undefined)
  }

  /** Saves (or clears) the lesson's passage for the student. */
  function savePassage(p: Passage | undefined) {
    saveNote({ passage: p })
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

  /** Opened from the lesson to recite: the mushaf fills the screen, with only the passages and «خلص». */
  const reciting = !!student && marking && !!params.get('session') && (params.has('q') || params.get('recite') === '1')
  useEffect(() => {
    document.body.classList.toggle('mushaf-focus', focus || reciting)
    return () => document.body.classList.remove('mushaf-focus')
  }, [focus, reciting])

  function fixMistake(m: Mistake, text: string) {
    saveNote({ mistakes: lessonMistakes.map((x) => (x.s === m.s && x.a === m.a && x.w === m.w ? (({ note: _n, ...y }) => (text ? { ...y, note: text } : y))(x) : x)) })
  }

  const wordOf = (s: number, a: number, w: number) => (quran ? ayahWords(quran, s, a)[w]?.text : undefined)
  const phrase = (s: number, a: number, from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => wordOf(s, a, from + i))
      .filter(Boolean)
      .join(' ')
  const pair = tapped && !pop ? neighbourMistake(lessonMistakes, tapped.s, tapped.a, tapped.w) : undefined

  const back = session ? `/lessons/${session.groupId}/${session.date}` : undefined
  // Reciting what was asked, passage by passage: «خلص» opens the next one, and after the last goes back to the lesson.
  const plan = student && session ? recitePlan(taskFor(sessions, student, session.date)) : []
  const qi = params.get('q') === null ? -1 : Number(params.get('q'))
  const step = qi >= 0 ? plan[qi] : undefined
  const stepBar = step && (
    <div className="recite-step" role="region" aria-label="التسميع بالترتيب">
      <span>
        <small>
          {toArabicDigits(qi + 1)} من {toArabicDigits(plan.length)}: {step.label}
        </small>
        <b>{step.text}</b>
      </span>
      {slidesIn(step.range, myPics).length > 0 && (
        <button type="button" className="icon-btn recite-pics" aria-label="صور المقطع" onClick={() => setPics(slidesIn(step.range, myPics))}>
          <span aria-hidden="true">🖼</span>
        </button>
      )}
      {plan[qi + 1] ? (
        <button type="button" className="btn btn-primary" onClick={() => setParam({ to: undefined, ...passageQuery(plan[qi + 1].range), q: String(qi + 1) })}>
          خلص، افتح {plan[qi + 1].label === step.label ? 'اللي بعده' : plan[qi + 1].label}
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => (focus && toggleFocus(false), navigate(back!))}>
          خلص، ارجع للحصة
        </button>
      )}
    </div>
  )
  const choices = students.filter((x) => x.status === 'active' || x.id === studentId).sort((a, b) => a.name.localeCompare(b.name, 'ar'))

  const pages = quran ? (
    <Pages
      key={prefs.layout === 'madinah' ? `madinah-${focus || reciting}` : `${s}-${from}-${atEnd}-${focus || reciting}`}
      quran={quran}
      s={s}
      from={from}
      to={to}
      tint={!turned}
      passage={passage}
      layout={prefs.layout}
      onPlace={(ns, na) => setParam({ s: String(ns), a: String(na), to: undefined, t: '1' })}
      tall={focus || reciting}
      atEnd={atEnd}
      fontPx={SIZES[prefs.size]}
      marking={marking}
      lessonMistakes={lessonMistakes}
      wordCounts={wordCounts}
      oldMarks={oldMarks}
      kinds={kinds}
      ayahCounts={ayahCounts}
      playing={playing}
      review={[...reviewPassages, ...open.flatMap((x) => x.passage ?? [])]}
      reviewWhole={[...reviewSurahs, ...open.filter((x) => !x.passage).map((x) => x.s)]}
      onTap={tapWord}
      onLong={(ps, a, w, x, y) => setPop({ s: ps, a, w, x, y })}
      onSurah={(n, last) => setParam({ s: String(n), a: last ? 'last' : undefined, to: undefined })}
      onSeen={(a) => {
        if (prefs.s !== s || prefs.a !== a) setPrefs({ s, a })
      }}
    />
  ) : null

  const popMark = pop && lessonMistakes.find((m) => coversWord(m, pop.s, pop.a, pop.w))
  const popFrom = popMark?.w ?? pop?.w ?? 0
  const popTo = popMark?.w2 ?? popFrom
  const popover = (
    <>
      {pop && (
        <WordNotes
          pop={pop}
          kinds={kinds}
          marked={popMark}
          phrase={phrase(pop.s, pop.a, popFrom, popTo)}
          before={popFrom > 0 ? wordOf(pop.s, pop.a, popFrom - 1) : undefined}
          after={wordOf(pop.s, pop.a, popTo + 1)}
          onJoin={(side) => join(pop.s, pop.a, side === 'before' ? popFrom - 1 : popFrom, side === 'after' ? popTo + 1 : popTo)}
          onSplit={() => editWord(pop.s, pop.a, pop.w, ({ w2: _w, ...m }) => ({ ...m, w: pop.w }))}
          onPick={(text) => noteWord(pop.s, pop.a, pop.w, text)}
          onRepeat={() => repeatWord(pop.s, pop.a, pop.w)}
          repeatText={repeatRule(profile.repeatRule).text}
          onClose={() => setPop(undefined)}
        />
      )}
      {pair && tapped && (
        <div className="join-ask" role="group" aria-label="غلطة واحدة ولا اتنين">
          <p>
            <b className="quran-text">{phrase(tapped.s, tapped.a, pair.from, pair.to)}</b>
            <span>غلطة واحدة؟</span>
          </p>
          <button type="button" className="btn btn-primary" onClick={() => join(tapped.s, tapped.a, pair.from, pair.to)}>
            أيوه، واحدة
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setTapped(undefined)}>
            لأ، اتنين
          </button>
        </div>
      )}
    </>
  )

  const loadingText = (
    <p className="mushaf-loading" role="status">
      جارٍ تحميل المصحف…
    </p>
  )

  const player = listen && (
    <div className="mushaf-player">
      <AyahPlayer
        key={`${listen.s}-${listen.from}-${listen.to}`}
        range={listen}
        // Most students are children: only one known to be older starts on الميسّر.
        young={!student || (student.playStyle ? playStyleOf(student) === 'kid' : (student.age ?? 0) < 10)}
        onRange={(r) => {
          setListen(r)
          setParam({ s: String(r.s), a: String(r.from), to: String(r.to), t: undefined })
        }}
        onAyah={(ps, a) => {
          setPlaying(a ? { s: ps, a } : null)
          if (!a) return
          const el = document.getElementById(`ayah-${ps}-${a}`)
          // Not on the page shown: the mushaf turns to it.
          if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
          else setParam({ s: String(ps), a: String(a), to: undefined, t: '1' })
        }}
      />
    </div>
  )
  const menuSheet = menu && (
        <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="sheet-body lesson-sheet" role="dialog" aria-label="خيارات المصحف">
            <h2 className="lesson-sub">المصحف</h2>
            {reciting && (
              <button type="button" className="btn btn-quiet btn-block" onClick={() => (setMenu(false), setParam({ recite: undefined, q: undefined }))}>
                المصحف كامل: سجل الغلطات والمراجعة والمطلوب
              </button>
            )}
            <p>
              <Link to={`/tafsir-pics?s=${s}`}>🖼 التفسير المصوّر: غيّر الصور والكلام</Link>
            </p>
            <fieldset className="field">
              <legend>شكل الصفحات</legend>
              <div className="segmented" role="group" aria-label="تقسيم الصفحات">
                {(
                  [
                    ['madinah', 'صفحات مصحف المدينة'],
                    ['fit', 'على قد الشاشة'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="segment-btn"
                    aria-pressed={(prefs.layout ?? 'fit') === id}
                    onClick={() => {
                      if ((prefs.layout ?? 'fit') === id) return
                      setPrefs({ layout: id })
                      // Stays on what is being read.
                      if (id === 'madinah') setParam({ s: String(prefs.s), a: String(prefs.a), to: undefined, t: '1' })
                      setMenu(false)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="field-hint">صفحات المدينة: نفس صفحات المصحف المطبوع. على قد الشاشة: السورة ورا بعضها، أحسن مع خط كبير.</p>
            </fieldset>
            <fieldset className="field">
              <legend>حجم الخط</legend>
              <FontSize size={prefs.size} onSize={(size) => setPrefs({ size })} />
            </fieldset>
            <button type="button" className="btn btn-quiet btn-block" onClick={() => setMenu(false)}>
              قفل
            </button>
          </div>
        </div>
      )

  const listenBtn = (
    <button
      type="button"
      className="icon-btn"
      aria-label={listen ? 'اقفل صوت القارئ' : 'استمع للقارئ'}
      aria-pressed={!!listen}
      onClick={() => {
        const ps = usePassage ? passage!.s : s
        setListen(listen ? null : { s: ps, from: from || 1, to: to || ayahCount(ps) })
      }}
    >
      <span aria-hidden="true">🎧</span>
    </button>
  )

  if (reciting && !focus) {
    const stepPics = slidesIn(step ? step.range : { from: { s, a: from || 1 }, to: { s, a: to || ayahCount(s) } }, myPics)
    return (
      <div className="mushaf-screen is-recite">
        <header className="recite-top">
          <Link to={back ?? '/'} className="icon-btn recite-back" aria-label="ارجع للحصة">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <div className="recite-title">
            <b>تسميع {firstName(student!.name)}</b>
            <small>غلطات الحصة: {toArabicDigits(lessonMistakes.length)}</small>
          </div>
          <button type="button" className="icon-btn" aria-label="خيارات المصحف" onClick={() => setMenu(true)}>
            <MoreIcon />
          </button>
        </header>
        {plan.length > 1 && (
          <nav className="recite-parts" aria-label="مقاطع التسميع">
            {plan.map((x, i) => (
              <button
                key={i}
                type="button"
                aria-current={i === qi ? 'step' : undefined}
                className={i === qi ? 'is-on' : i < qi ? 'is-done' : undefined}
                onClick={() => setParam({ to: undefined, ...passageQuery(x.range), q: String(i) })}
              >
                <small>
                  {i < qi && <span aria-label="خلص">✓ </span>}
                  {x.label}
                </small>
                <b>{x.text}</b>
              </button>
            ))}
          </nav>
        )}
        <p className="recite-hint">دوسة على الكلمة تسجّلها غلطة، ودوسة طويلة ملاحظة.</p>
        {failed ? <p className="field-error">تعذّر تحميل المصحف. اتأكد من النت وافتح الصفحة تاني.</p> : (pages ?? loadingText)}
        {popover}
        <div className="recite-dock">
          {player}
          <div className="recite-bar" {...(step ? { role: 'region', 'aria-label': 'التسميع بالترتيب' } : {})}>
            {listenBtn}
            {stepPics.length > 0 && (
              <button type="button" className="icon-btn" aria-label="صور المقطع" onClick={() => setPics(stepPics)}>
                <span aria-hidden="true">🖼</span>
              </button>
            )}
            {step && (
              <span className="recite-now">
                <small>
                  {toArabicDigits(qi + 1)} من {toArabicDigits(plan.length)}: {step.label}
                </small>
                <b>{step.text}</b>
              </span>
            )}
            {step && plan[qi + 1] ? (
              <button type="button" className="btn btn-primary" onClick={() => setParam({ to: undefined, ...passageQuery(plan[qi + 1].range), q: String(qi + 1) })}>
                خلص، افتح {plan[qi + 1].label === step.label ? 'اللي بعده' : plan[qi + 1].label}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => navigate(back!)}>
                {step ? 'خلص، ارجع للحصة' : 'ارجع للحصة'}
              </button>
            )}
          </div>
        </div>
        {pics && <PicViewer slides={pics} onClose={() => setPics(null)} />}
        {menuSheet}
      </div>
    )
  }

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
              {marking && `، غلطات: ${toArabicDigits(lessonMistakes.length)}`}
            </span>
          )}
          <FontSize size={prefs.size} onSize={(size) => setPrefs({ size })} />
        </div>
        {pages ?? loadingText}
        {stepBar}
        {popover}
        {pics && <PicViewer slides={pics} onClose={() => setPics(null)} />}
      </div>
    )
  }

  return (
    <div className="mushaf-screen">
      <PageHeader
        title="المصحف"
        action={
          back && (
            <div className="band-actions">
              <Link to={back} className="btn btn-ghost-light">
                الحصة
              </Link>
            </div>
          )
        }
      />
      <MushafTabs current="mushaf" studentId={student?.id} />

      <div className="mushaf-top">
        <div className="mushaf-bar-row">
          <select className="bar-student" aria-label="الطالب" value={studentId} onChange={(e) => setParam({ student: e.target.value || undefined, session: undefined })}>
            <option value="">من غير طالب (قراءة بس)</option>
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {listenBtn}
          {surahHasPics(s, myPics) && (
            <button type="button" className="icon-btn" aria-label="التفسير المصوّر" onClick={() => setPics(slidesIn(step ? step.range : { from: { s, a: from || 1 }, to: { s, a: to || ayahCount(s) } }, myPics))}>
              <span aria-hidden="true">🖼</span>
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="خيارات المصحف" onClick={() => setMenu(true)}>
            <MoreIcon />
          </button>
        </div>
        <form
          className="mushaf-goto"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            const r = parseGoTo(goText)
            if (!r) return
            if ('error' in r) {
              setGoError(r.error)
              return
            }
            setGoError('')
            setGoText('')
            setParam({ s: String(r.s), a: String(r.a), to: undefined, t: undefined })
          }}
        >
          <SearchIcon />
          <input type="text" aria-label="روح لمكان في المصحف" placeholder="روح لـ: النبأ ١٦، صفحة ٥٨٢، جزء ٣٠" value={goText} onChange={(e) => setGoText(e.target.value)} />
          <button type="submit" className="btn btn-quiet">
            روح
          </button>
        </form>
        {goError && (
          <p className="field-error" role="alert">
            {goError}
          </p>
        )}
        {student && (
          <p className={marking ? 'mushaf-strip is-marking' : 'mushaf-strip'}>
            {marking
              ? `دوسة على كلمة بتسجّلها غلطة في ${target?.today ? 'حصة النهارده' : `حصة ${session ? longDate(session.date) : ''}`}، ودوسة طويلة ملاحظة.`
              : `مفيش حصص لـ${student.name} لسه، فبتقرأ بس. غلطاته القديمة هي اللي بتظهر.`}
            {wordCounts.size > 0 && (
              <span className="mushaf-legend">
                <span>
                  <i className="lg-now" aria-hidden="true" />
                  غلطة الحصة دي
                </span>
                <span>
                  <i className="lg-old" aria-hidden="true" />
                  غلط فيها قبل كده، والرقم عدد المرات
                </span>
              </span>
            )}
          </p>
        )}
      </div>

      <div className={student ? 'mushaf-desk has-side' : 'mushaf-desk'}>
        <div className="mushaf-main">
          {student && (
            <div className="card task-card">
              <TaskBox
                key={student.id}
                student={student}
                sessions={sessions}
                date={params.get('session') && session ? session.date : today}
                title={`المطلوب من ${student.name}`}
                onGo={(r) => setParam({ s: String(r.from.s), a: String(r.from.a), to: r.to.s === r.from.s ? String(r.to.a) : undefined })}
              />
            </div>
          )}
          {marking && due.length > 0 && (
            <DueReview
              items={due}
              stateOf={dueState}
              onSet={setDue}
              onGo={(x) => setParam({ s: String(x.s), a: String(x.passage?.from ?? 1), to: x.passage ? String(x.passage.to) : undefined })}
            />
          )}
          {failed ? (
            <section className="empty card">
              <p>تعذّر تحميل المصحف. اتأكد من النت وافتح الصفحة تاني.</p>
            </section>
          ) : (
            (pages ?? loadingText)
          )}
        </div>

        {!student && <p className="field-hint mushaf-note">اختار طالب من فوق عشان تشوف غلطاته وتسمّعله.</p>}

        {student && (
          <aside className="mushaf-side">
            {marking ? (
              <section className="card lesson-marks" role="group" aria-label="غلطات الحصة">
                <h2>
                  {target?.today ? 'غلطات حصة النهارده' : `غلطات حصة ${session ? longDate(session.date) : ''}`}: <b>{toArabicDigits(lessonMistakes.length)}</b>
                </h2>
                <p className="field-hint">دوسة على الكلمة تسجّلها غلطة، ودوسة تانية تشيلها. دوسة طويلة للملاحظات، ولو غلطة واحدة على كلمتين.</p>
                <ReviewField
                  key={`r${s}`}
                  s={s}
                  whole={reviewSurahs}
                  passages={reviewPassages}
                  onChange={(whole, passages) => saveNote({ reviewSurahs: whole, reviewPassages: passages })}
                />
                <div className="next-task">
                  <h3>المطلوب للحصة الجاية</h3>
                  {nextOpen ? (
                    <TaskEditor
                      task={noteTask(note)}
                      start={draftOf(undefined, suggestedStart(sessions, student.id, addDays(lessonDate, 1)))}
                      onCancel={() => setNextOpen(false)}
                      onSave={({ text, ...next }) => {
                        saveNote({ homework: text, next: next.memorize || next.recite || next.far ? next : undefined })
                        setNextOpen(false)
                        notify('اتحفظ المطلوب للحصة الجاية')
                      }}
                    />
                  ) : (
                    <>
                      {hasTask(noteTask(note)) && <p>{taskText(noteTask(note))}</p>}
                      <button type="button" className="btn btn-quiet" onClick={() => setNextOpen(true)}>
                        {hasTask(noteTask(note)) ? 'تعديل المطلوب' : 'اكتب المطلوب'}
                      </button>
                    </>
                  )}
                </div>
                <details className="passage-more">
                  <summary>افتح المصحف على مقطع الحصة بس</summary>
                  <PassageField key={`${passage?.s}-${passage?.from}-${passage?.to}-${s}`} s={s} passage={passage} onSave={savePassage} />
                </details>
              </section>
            ) : null}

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
            <RuleFocusBox quran={quran} name={student.name} surah={s} marks={allMarks} onGo={(na) => setParam({ s: String(s), a: String(na), to: undefined })} />
          </aside>
        )}
      </div>
      {popover}

      {(student || listen) && (
        <div className="mushaf-dock">
          {stepBar}
          {player}
          {student && (
            <button type="button" className="btn btn-primary btn-block" onClick={() => toggleFocus(true)}>
              سمّع لـ{firstName(student.name)}
            </button>
          )}
        </div>
      )}

      {pics && <PicViewer slides={pics} onClose={() => setPics(null)} />}

      {menuSheet}

      <p className="mushaf-source">
        نص المصحف من{' '}
        <a href="https://tanzil.net" target="_blank" rel="noreferrer">
          مشروع تنزيل (tanzil.net)
        </a>
      </p>
    </div>
  )
}
