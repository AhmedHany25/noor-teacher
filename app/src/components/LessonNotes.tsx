import { noteText } from '../domain/tajweed'
import { useState } from 'react'
import { Link } from 'react-router'
import { useData, useProfile, useTafsirPics } from '../data/data'
import { slidesIn, type PicSlide } from '../domain/tafsirPics'
import { PicViewer } from './PicViewer'
import type { Session } from '../domain/attendance'
import {
  HOMEWORK_TEXT,
  RATING_TEXT,
  TASK_PARTS,
  phraseOf,
  repeatChecker,
  repeatRule,
  suggestedStart,
  taskFor,
  recitePlan,
  passageQuery,
  type ReciteStep,
  taskText,
  type HomeworkStatus,
  type LessonNote,
  type Mistake,
  type Rating,
} from '../domain/notes'
import { ayahCount, surahName, type Range } from '../domain/quran'
import type { Student } from '../domain/student'
import { ayahWords } from '../domain/mushaf'
import { longDate, toArabicDigits } from '../lib/format'
import { useQuran } from '../lib/quranText'
import { draftOf, emptyDraft, partsDraft, partsOf, rangeOf, type PartsDraft, type RangeDraft } from '../lib/rangeDraft'
import { PartField, RangeField } from './RangeField'
import { SurahPicker } from './SurahPicker'
import { memoMap, suggestions } from '../domain/memoMap'
import { wholeSurah } from '../domain/gamePlaces'

/**
 * Notes for one student who attended. The lesson shows them in two steps from the same state:
 * «today» (the last homework, memorisation, review, mistakes, rating, note) and «next» (what is asked for the next lesson).
 * Each step's button saves everything and moves on.
 */
export function LessonNotes({
  session,
  student,
  sessions,
  part = 'today',
  onDone,
  alone = false,
}: {
  session: Session
  student: Pick<Student, 'id' | 'name' | 'task' | 'memorizedSurahs'>
  sessions: Session[]
  part?: 'today' | 'next'
  onDone?: () => void
  /** The only student in the lesson: the name is already in the header, and the save button stays in sight. */
  alone?: boolean
}) {
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const saved = session.notes?.[student.id]
  const prevHw = taskFor(sessions, student, session.date)

  const [mem, setMem] = useState<RangeDraft>(() => draftOf(saved?.memorized, suggestedStart(sessions, student.id, session.date)))
  const [rev, setRev] = useState<RangeDraft | null>(() => (saved?.reviewed ? draftOf(saved.reviewed) : null))
  const [rating, setRating] = useState<Rating | undefined>(saved?.rating)
  const [hwStatus, setHwStatus] = useState<HomeworkStatus | undefined>(saved?.homeworkStatus)
  const [nextParts, setNextParts] = useState<PartsDraft>(() => partsDraft(saved?.next))
  const [homework, setHomework] = useState(saved?.homework ?? '')
  const [note, setNote] = useState(saved?.note ?? '')
  const [error, setError] = useState('')
  const [mistakes, setMistakes] = useState<Mistake[]>(saved?.mistakes ?? [])
  // Mistakes already made in earlier lessons, by the teacher's rule, to flag repeats.
  const repeat = repeatRule(profile.repeatRule)
  const isRepeated = repeatChecker(sessions, student.id, session.date, repeat)

  /** Saves everything written so far; false when something is incomplete. */
  function persist(quiet = false): boolean {
    const m = rangeOf(mem)
    const r = rev ? rangeOf(rev) : undefined
    const bad = [m, r].find((x) => typeof x === 'string')
    if (bad) {
      setError(bad as string)
      return false
    }
    const nextGot = partsOf(nextParts)
    if ('error' in nextGot) {
      setError(`كمّل المطلوب للحصة الجاية: ${nextGot.error}`)
      return false
    }
    const next: LessonNote = {}
    if (m) next.memorized = m as Range
    if (r) next.reviewed = r as Range
    if (rating) next.rating = rating
    if (note.trim()) next.note = note.trim()
    if (homework.trim()) next.homework = homework.trim()
    if (Object.keys(nextGot.parts).length) next.next = nextGot.parts
    if (prevHw && hwStatus) next.homeworkStatus = hwStatus
    if (mistakes.length) next.mistakes = mistakes
    // Games played in the lesson are saved from the games screen; keep them.
    const games = session.notes?.[student.id]?.games
    if (games?.length) next.games = games
    // What is set from the mushaf stays too: surahs and passages to review, and the lesson's passage.
    const { reviewSurahs, reviewPassages, reviewDone, passage } = session.notes?.[student.id] ?? {}
    if (reviewSurahs?.length) next.reviewSurahs = reviewSurahs
    if (reviewPassages?.length) next.reviewPassages = reviewPassages
    if (reviewDone?.length) next.reviewDone = reviewDone
    if (passage) next.passage = passage
    setError('')
    repos.sessions.patch(session.id, { notes: { ...session.notes, [student.id]: next } })
    if (!quiet) notify('تم حفظ الملاحظات')
    return true
  }

  function save() {
    if (persist()) onDone?.()
  }

  const plan = prevHw ? recitePlan(prevHw) : []
  const askedNew = plan.find((x) => x.k === 'memorize')

  return (
    <section className="notes" aria-label={`ملاحظات ${student.name}`}>
      {!alone && <h2 className="lesson-sub">{student.name}</h2>}

      {part === 'today' ? (
        <>
          <div className="card lesson-card lesson-row recite-card">
            <div className="recite-card-head">
              <h3>سمّع المطلوب</h3>
              {prevHw && <small>من حصة {longDate(prevHw.date)}</small>}
            </div>
            {prevHw && !plan.length && (
              <p>
                <b>المطلوب منه: {taskText(prevHw)}</b>
              </p>
            )}
            {plan.length > 0 && <RecitePlan session={session} studentId={student.id} plan={plan} onOpen={() => persist(true)} />}
            {plan.length > 0 && prevHw?.text && <p className="recite-extra">وكمان: {prevHw.text}</p>}
            {!plan.length && <MushafLink session={session} studentId={student.id} draft={mem.fs ? mem : (rev ?? mem)} onOpen={() => persist(true)} />}
            {prevHw && (
              <fieldset className="field hw-check">
                <legend>عمل المطلوب؟</legend>
                <div className="segmented">
                  {(Object.keys(HOMEWORK_TEXT) as HomeworkStatus[]).map((k) => (
                    <label key={k} className="segment">
                      <input type="radio" name={`hw-${student.id}`} checked={hwStatus === k} onChange={() => setHwStatus(k)} />
                      <span>{HOMEWORK_TEXT[k]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>

          <div className="card lesson-card lesson-row">
            <MistakesField mistakes={mistakes} onChange={setMistakes} defaultSurah={mem.fs || (rev?.fs ?? '')} repeated={isRepeated} repeatText={repeat.text} />
          </div>

          <div className="card lesson-card lesson-row">
            <h3 className="notes-h">اتحفظ واتراجع النهارده</h3>
            {askedNew && !rangeOf(mem) && (
              <button type="button" className="btn btn-quiet as-asked" onClick={() => setMem(draftOf(askedNew.range))}>
                الحفظ الجديد زي المطلوب: {askedNew.text}
              </button>
            )}
            <RangeField legend="حفظ جديد" value={mem} onChange={setMem} onRemove={() => setMem(emptyDraft)} />
            {rev ? (
              <RangeField legend="مراجعة" value={rev} onChange={setRev} onRemove={() => setRev(null)} />
            ) : (
              <button type="button" className="btn btn-dashed add-review" onClick={() => setRev(emptyDraft)}>
                إضافة مراجعة
              </button>
            )}
          </div>

          <div className="card lesson-card lesson-row">
            <fieldset className="field">
              <legend>التقييم</legend>
              <div className="segmented wrap">
                {(Object.keys(RATING_TEXT) as Rating[]).map((k) => (
                  <label key={k} className="segment">
                    <input type="radio" name={`rate-${student.id}`} checked={rating === k} onChange={() => setRating(k)} />
                    <span>{RATING_TEXT[k]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field">
              <label htmlFor={`note-${student.id}`}>ملاحظة على الحصة</label>
              <textarea id={`note-${student.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلًا: محتاج يركّز في المدود" />
            </div>
          </div>
        </>
      ) : (
        <div className="card lesson-card lesson-row">
          <p className="lesson-hint">المطلوب للحصة الجاية. بيظهر في «اليوم» وفي الرسالة.</p>
          {TASK_PARTS.map(([k, label]) => (
            <PartField key={k} legend={label} several={k !== 'memorize'} value={nextParts[k]} onChange={(v) => setNextParts({ ...nextParts, [k]: v })} />
          ))}
          {!nextParts.far.some((d) => d.fs) && (
            <FarSuggestion student={student} sessions={sessions} date={session.date} onPick={(n) => setNextParts({ ...nextParts, far: [draftOf(wholeSurah(n))] })} />
          )}
          <div className="field">
            <label htmlFor={`hw-${student.id}-next`}>حاجة تانية مطلوبة</label>
            <input id={`hw-${student.id}-next`} value={homework} onChange={(e) => setHomework(e.target.value)} placeholder="مثل: نور البيان صفحة ٥" />
          </div>
        </div>
      )}

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <div className={alone ? 'notes-save is-sticky' : 'notes-save'}>
        <button type="button" className="btn btn-primary btn-block" onClick={save}>
          {part === 'today' ? 'حفظ، والتالي: الحصة الجاية' : 'حفظ، والتالي: الرسالة'}
        </button>
      </div>
    </section>
  )
}

/** What was asked, passage by passage: each opens the mushaf on it, and «خلص» there opens the next. */
function RecitePlan({ session, studentId, plan, onOpen }: { session: Session; studentId: string; plan: ReciteStep[]; onOpen: () => boolean }) {
  const { items: myPics } = useTafsirPics()
  const [pics, setPics] = useState<PicSlide[] | null>(null)
  if (!plan.length) return null
  const href = (i: number) => `/mushaf?${new URLSearchParams({ session: session.id, student: studentId, ...passageQuery(plan[i].range), q: String(i) })}`
  return (
    <>
      <ol className="recite-plan" aria-label="سمّع بالترتيب">
        {plan.map((x, i) => {
          const slides = slidesIn(x.range, myPics)
          return (
            <li key={i}>
              <Link to={href(i)} className={i === 0 ? 'recite-row is-first' : 'recite-row'} onClick={(e) => !onOpen() && e.preventDefault()}>
                <small>{x.label}</small>
                <b>{x.text}</b>
                <span className="recite-go" aria-hidden="true">
                  {i === 0 ? 'سمّع' : ''} ‹
                </span>
              </Link>
              {slides.length > 0 && (
                <button type="button" className="icon-btn" aria-label={`التفسير المصوّر: ${x.text}`} onClick={() => setPics(slides)}>
                  <span aria-hidden="true">🖼</span>
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {pics && <PicViewer slides={pics} onClose={() => setPics(null)} />}
    </>
  )
}

/** Opens the mushaf on this lesson's passage, where tapping a word records a mistake. */
function MushafLink({ session, studentId, draft, onOpen }: { session: Session; studentId: string; draft: RangeDraft; onOpen: () => boolean }) {
  const q = new URLSearchParams({ session: session.id, student: studentId, s: draft.fs || '1', recite: '1' })
  if (draft.fa) q.set('a', draft.fa)
  if (draft.ta && draft.mode === 'ayat') q.set('to', draft.ta)
  return (
    <p className="mushaf-open">
      <Link to={`/mushaf?${q}`} className="btn btn-primary btn-block" onClick={(e) => !onOpen() && e.preventDefault()}>
        افتح المصحف وسمّع
      </Link>
    </p>
  )
}

function MistakesField({
  mistakes,
  onChange,
  defaultSurah,
  repeated,
  repeatText,
}: {
  mistakes: Mistake[]
  onChange: (m: Mistake[]) => void
  defaultSurah: string
  repeated: (m: Mistake) => boolean
  repeatText: string
}) {
  const [surah, setSurah] = useState(defaultSurah)
  const [ayah, setAyah] = useState('')
  const [error, setError] = useState('')
  const { quran } = useQuran()
  const s = Number(surah || defaultSurah)

  function add() {
    const a = Number(ayah)
    if (!s || !a || a > ayahCount(s)) {
      setError(s ? `${surahName(s)} فيها ${toArabicDigits(ayahCount(s))} آية.` : 'اختر السورة والآية.')
      return
    }
    setError('')
    onChange([...mistakes, { s, a, type: 'hifz' }])
    setAyah('')
  }

  return (
    <div className="mistakes">
      <h3 className="notes-h">
        الأخطاء{mistakes.length > 0 && <span className="count"> {toArabicDigits(mistakes.length)}</span>}
      </h3>
        {mistakes.length > 0 ? (
          <ul className="mistake-list" aria-label="أخطاء الحصة">
            {mistakes.map((m, i) => (
              <li key={i} className="mistake">
                <span>
                  {surahName(m.s)} {toArabicDigits(m.a)}
                  {m.w !== undefined && quran && <span className="mistake-word"> «{phraseOf(m, (s, a, w) => ayahWords(quran, s, a)[w]?.text)}»</span>}
                  {noteText(m) && <span className="mistake-note"> · {noteText(m)}</span>}
                </span>
                {repeated(m) && <span className="tag tag-warn">{repeatText}</span>}
                <button type="button" className="link-btn" aria-label="حذف الخطأ" onClick={() => onChange(mistakes.filter((_, j) => j !== i))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="lesson-hint">بتتسجل وانت بتسمّع: دوسة على الكلمة في المصحف.</p>
        )}
      <details className="mistake-manual">
        <summary>ضيف غلطة بإيدك</summary>
      <fieldset className="range mistake-add" aria-label="إضافة خطأ">
        <div className="range-row mistake-row">
          <SurahPicker ariaLabel="سورة الخطأ" value={Number(surah || defaultSurah) || undefined} onChange={(n) => setSurah(String(n))} />
          <input aria-label="آية الخطأ" type="number" inputMode="numeric" min={1} placeholder="آية" value={ayah} onChange={(e) => setAyah(e.target.value)} />
        </div>
        <div className="mistake-row2">
          <button type="button" className="btn btn-quiet" onClick={add}>
            إضافة
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </fieldset>
      </details>
    </div>
  )
}

/** The surah whose turn it is in the far past (not reviewed for 21+ days, the longest first), one tap to put it. */
function FarSuggestion({ student, sessions, date, onPick }: { student: Pick<Student, 'id' | 'memorizedSurahs'>; sessions: Session[]; date: string; onPick: (s: number) => void }) {
  const far = suggestions(memoMap(sessions, student.id, date, student.memorizedSurahs ?? []), date, 20).find((x) => x.to === 'far')
  if (!far) return null
  return (
    <p className="far-sug">
      <span>
        عليها الدور: <b>{surahName(far.s)}</b> <small>({far.why})</small>
      </span>
      <button type="button" className="btn btn-quiet" onClick={() => onPick(far.s)}>
        حطها في الماضي البعيد
      </button>
    </p>
  )
}
