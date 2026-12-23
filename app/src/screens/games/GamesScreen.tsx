import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useData, useGameContent, useProfile, useSessions, useStudents } from '../../data/data'
import { useSeedGameContent } from './gameHooks'
import { GAME_GROUPS, WEAK_GAME, gameInfo, type GameId, type GameInfo } from '../../domain/gameCatalog'
import { CONTENT_KIND_TEXT, surahsWith } from '../../domain/gameContent'
import { encodeRanges, placesOf, surahsOf, weakPlaces, wholeSurah } from '../../domain/gamePlaces'
import { parseGoTo } from '../../domain/goTo'
import { memoMap, suggestions } from '../../domain/memoMap'
import { taskFor } from '../../domain/notes'
import { isSurahLevel, type QuizType } from '../../domain/quiz'
import { ayahCount, rangeText, surahName, type Range } from '../../domain/quran'
import { playStyleOf, type PlayStyle, type Student } from '../../domain/student'
import { SURAHS } from '../../domain/surahs'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'

/** A passage the games can ask about: from the lesson's work, a suggestion, or added by hand. */
type Passage = { key: string; label: string; range: Range; extra?: boolean }

/** What the teacher chose for one student, kept on this device between lessons. */
type Saved = { off: string[]; on: string[]; extra: Range[]; games: GameId[]; mode: 'judge' | 'tap'; timer: boolean; count?: number }

const EMPTY: Saved = { off: [], on: [], extra: [], games: [], mode: 'judge', timer: false }
const keyFor = (id: string) => `noor-games:${id}`
const TIMER_SECONDS = 20

function load(id: string): Saved {
  try {
    const raw = localStorage.getItem(keyFor(id))
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Saved>) } : EMPTY
  } catch {
    return EMPTY
  }
}

// The games grouped as the teacher thinks of them: about the chosen ayahs, about surahs, and those needing content.
const SURAH_ASKS: QuizType[] = ['name', 'mcs', 'tf']
const QUIZ_GAMES = GAME_GROUPS[0].games
const VERSE_GAMES = GAME_GROUPS[1].games
const SECTIONS: { title: string; hint?: string; games: GameInfo[] }[] = [
  { title: 'من الآيات اللي اخترتها', games: [...QUIZ_GAMES.filter((g) => !isSurahLevel(g.id as QuizType) && !SURAH_ASKS.includes(g.id as QuizType)), ...VERSE_GAMES] },
  { title: 'على السور', games: QUIZ_GAMES.filter((g) => isSurahLevel(g.id as QuizType) || SURAH_ASKS.includes(g.id as QuizType)) },
  { title: 'محتاجة محتوى منك', hint: 'تجهّزها قبل الحصة من «إدارة الألعاب»', games: GAME_GROUPS[2].games },
]

/** Route: /games?student= — the games for one student in the lesson: which ayahs, which games, then play. */
export function GamesScreen() {
  useSeedGameContent()
  const [params] = useSearchParams()
  const { items: students } = useStudents()
  const student = students.find((s) => s.id === params.get('student'))
  if (!student) return <PickStudent students={students} />
  return <StudentGames key={student.id} student={student} />
}

function PickStudent({ students }: { students: Student[] }) {
  const active = students.filter((s) => s.status === 'active').sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  return (
    <>
      <PageHeader
        title="الألعاب"
        subtitle="بتتلعب في الحصة، على آيات الطالب"
        action={
          <Link to="/games/content" className="btn btn-ghost-light">
            إدارة الألعاب
          </Link>
        }
      />
      <section className="gm-pick" aria-label="اختار الطالب">
        <h2 className="gm-title">هتلعب مع مين؟</h2>
        {active.length ? (
          <ul className="gm-pick-list">
            {active.map((s) => (
              <li key={s.id}>
                <Link to={`/games?student=${s.id}`} className="gm-pick-row">
                  <b>{s.name}</b>
                  <small>{playStyleOf(s) === 'kid' ? 'صغير' : 'كبير'}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">مفيش طلاب نشطين لسه.</p>
        )}
      </section>
    </>
  )
}

function StudentGames({ student }: { student: Student }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { repos } = useData()
  const { items: sessions } = useSessions()
  const { items: content } = useGameContent()
  const { profile } = useProfile()
  const { today } = useClock()
  const [saved, setSaved] = useState<Saved>(() => load(student.id))
  const [adding, setAdding] = useState(false)
  const [naming, setNaming] = useState<string | null>(null)
  const tab = params.get('tab') === 'games' ? 'games' : 'setup'
  const style: PlayStyle = playStyleOf(student)
  const count = saved.count ?? (style === 'kid' ? 5 : 10)

  useEffect(() => {
    try {
      localStorage.setItem(keyFor(student.id), JSON.stringify(saved))
    } catch {
      // not remembered on this device
    }
  }, [saved, student.id])
  const change = (p: Partial<Saved>) => setSaved((s) => ({ ...s, ...p }))

  // The passages: the lesson's work first, then the lines added from suggestions, then a far-past suggestion.
  const passages = useMemo<Passage[]>(() => {
    const out: Passage[] = []
    const task = taskFor(sessions, student, today)
    if (task?.memorize) out.push({ key: 'memorize', label: 'الجديد', range: task.memorize })
    if (task?.recite) out.push({ key: 'recite', label: 'الماضي القريب', range: task.recite })
    if (task?.far) out.push({ key: 'far', label: 'الماضي البعيد', range: task.far })
    for (const line of (task?.text ?? '').split('\n')) {
      const m = line.match(/^\s*(الماضي القريب|الماضي البعيد|مراجعة)\s*[:：]\s*(.+)$/)
      const go = m ? parseGoTo(m[2]) : undefined
      if (m && go && 's' in go) out.push({ key: `line:${go.s}`, label: m[1], range: wholeSurah(go.s) })
    }
    if (!out.some((p) => p.label === 'الماضي البعيد')) {
      const far = suggestions(memoMap(sessions, student.id, today, student.memorizedSurahs ?? []), today).find((x) => x.to === 'far')
      if (far) out.push({ key: `far:${far.s}`, label: 'الماضي البعيد', range: wholeSurah(far.s) })
    }
    saved.extra.forEach((r, i) => out.push({ key: `extra:${i}`, label: 'زيادة', range: r, extra: true }))
    return out
  }, [sessions, student, today, saved.extra])

  // The lesson's own work is on unless switched off; suggestions are off unless switched on.
  const isOn = (p: Passage) => (p.key.startsWith('far:') ? saved.on.includes(p.key) : !saved.off.includes(p.key))
  const toggle = (p: Passage) => {
    if (p.key.startsWith('far:')) change({ on: isOn(p) ? saved.on.filter((k) => k !== p.key) : [...saved.on, p.key] })
    else change({ off: isOn(p) ? [...saved.off, p.key] : saved.off.filter((k) => k !== p.key) })
  }
  const chosen = passages.filter(isOn).map((p) => p.range)
  const ayahs = placesOf(chosen).length
  const surahs = surahsOf(chosen)
  const weak = useMemo(() => weakPlaces(sessions, student.id), [sessions, student.id])

  const readyFor = (g: GameInfo): string | null => {
    if (g.id === 'weak') return weak.length ? null : 'مفيش غلطات متسجلة لسه'
    if (!surahs.length) return 'اختار آيات الأول'
    if (g.needs && !surahs.some((x) => surahsWith(content, g.needs!).includes(x))) return `مفيش ${CONTENT_KIND_TEXT[g.needs]} للسور دي لسه`
    return null
  }
  const picked = saved.games.filter((id) => {
    const g = gameInfo(id)
    return g && !readyFor(g)
  })
  const togglePick = (id: GameId) => change({ games: saved.games.includes(id) ? saved.games.filter((x) => x !== id) : [...saved.games, id] })

  function start(games = picked) {
    if (!games.length) {
      setParams({ student: student.id, tab: 'games' }, { replace: true })
      return
    }
    const q = new URLSearchParams({ student: student.id, n: String(count), mode: saved.mode })
    if (chosen.length) q.set('r', encodeRanges(chosen))
    if (saved.timer) q.set('t', String(TIMER_SECONDS))
    if (games.length === 1) navigate(`/games/${games[0]}?${q}`)
    else {
      q.set('games', games.join(','))
      q.set('order', 'seq')
      navigate(`/games/series?${q}`)
    }
  }

  const presets = profile.gamePresets ?? []
  const savePreset = (name: string) => repos.profile.patch({ gamePresets: [...presets.filter((p) => p.name !== name), { name, games: picked }] })
  const setStyle = (s: PlayStyle) => {
    repos.students.patch(student.id, { playStyle: s })
    change({ count: undefined })
  }

  return (
    <div className="gm">
      <PageHeader
        title={`ألعاب لـ${student.name}`}
        subtitle={`${style === 'kid' ? 'صغير' : 'كبير'}، ${toArabicDigits(count)} أسئلة`}
        action={
          <Link to="/games/content" className="btn btn-ghost-light">
            إدارة الألعاب
          </Link>
        }
      />

      <div className="seg-tabs" role="tablist" aria-label="الألعاب">
        <button type="button" role="tab" aria-selected={tab === 'setup'} onClick={() => setParams({ student: student.id }, { replace: true })}>
          الإعدادات
        </button>
        <button type="button" role="tab" aria-selected={tab === 'games'} onClick={() => setParams({ student: student.id, tab: 'games' }, { replace: true })}>
          الألعاب{picked.length ? ` (${toArabicDigits(picked.length)})` : ''}
        </button>
      </div>

      {tab === 'setup' ? (
        <>
          <section className="gm-card" aria-label="شكل اللعب">
            <div className="gm-row">
              <span className="gm-label">شكل اللعب</span>
              <div className="segmented gm-seg">
                {(
                  [
                    ['kid', 'صغير'],
                    ['big', 'كبير'],
                  ] as const
                ).map(([k, t]) => (
                  <button key={k} type="button" className={`segment-btn${style === k ? ' is-on' : ''}`} aria-pressed={style === k} onClick={() => setStyle(k)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <p className="gm-hint">{style === 'kid' ? 'أسئلة اختيار أكتر، أزرار كبيرة، واحتفال كبير مع كل إجابة صح.' : 'تسميع أكتر وانت بتقيّم، واحتفال هادي.'}</p>
            <div className="gm-row">
              <span className="gm-label">عدد الأسئلة</span>
              <div className="chip-row" role="group" aria-label="عدد الأسئلة">
                {[5, 10, 15].map((n) => (
                  <button key={n} type="button" className={`chip${count === n ? ' is-on' : ''}`} aria-pressed={count === n} onClick={() => change({ count: n })}>
                    {toArabicDigits(n)}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {(presets.length > 0 || picked.length > 0) && (
            <section className="gm-card" aria-label="تشكيلاتك">
              <div className="gm-row">
                <h2 className="gm-title">تشكيلاتك</h2>
                <small className="gm-hint">دوسة وتبدأ</small>
              </div>
              <div className="gm-presets">
                {presets.map((p) => (
                  <span key={p.name} className="gm-preset">
                    <button type="button" onClick={() => start(p.games.filter((id) => gameInfo(id) && !readyFor(gameInfo(id)!)))}>
                      <b>{p.name}</b>
                      <small>{p.games.map((id) => gameInfo(id)?.title).filter(Boolean).join(' + ')}</small>
                    </button>
                    <button type="button" className="gm-x" aria-label={`امسح التشكيلة ${p.name}`} onClick={() => repos.profile.patch({ gamePresets: presets.filter((x) => x.name !== p.name) })}>
                      ×
                    </button>
                  </span>
                ))}
                {picked.length > 0 && naming === null && (
                  <button type="button" className="gm-preset gm-preset-add" onClick={() => setNaming('')}>
                    + احفظ الاختيار ده
                  </button>
                )}
              </div>
              {naming !== null && (
                <form
                  className="gm-name"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (naming.trim()) savePreset(naming.trim())
                    setNaming(null)
                  }}
                >
                  <input aria-label="اسم التشكيلة" placeholder="مثلًا: كل حصة" value={naming} onChange={(e) => setNaming(e.target.value)} autoFocus />
                  <button type="submit" className="btn btn-primary" disabled={!naming.trim()}>
                    احفظ
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={() => setNaming(null)}>
                    إلغاء
                  </button>
                </form>
              )}
            </section>
          )}

          <section className="gm-card" aria-label="الآيات">
            <h2 className="gm-title">الآيات</h2>
            <ul className="gm-passages">
              {passages.map((p) => (
                <li key={p.key} className={isOn(p) ? 'is-on' : ''}>
                  <label>
                    <input type="checkbox" checked={isOn(p)} onChange={() => toggle(p)} />
                    <span>
                      <b>{p.label}</b>
                      <small>{rangeText(p.range)}</small>
                    </span>
                  </label>
                  {p.extra && (
                    <button type="button" className="gm-x" aria-label={`شيل ${rangeText(p.range)}`} onClick={() => change({ extra: saved.extra.filter((_, i) => `extra:${i}` !== p.key) })}>
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button type="button" className="gm-add" onClick={() => setAdding(true)}>
              + ضيف آيات أو سور تانية
            </button>
            <p className="gm-hint" role="status">
              {ayahs ? `الأسئلة من دول بس: ${toArabicDigits(ayahs)} آية في ${surahs.length === 1 ? 'سورة واحدة' : `${toArabicDigits(surahs.length)} سور`}.` : 'اختار آيات عشان الأسئلة تبقى منها.'}
            </p>
          </section>

          <section className="gm-card" aria-label="مين بيجاوب؟">
            <h2 className="gm-title">مين بيجاوب؟</h2>
            <div className="segmented">
              {(
                [
                  ['judge', 'أنا أقيّم'],
                  ['tap', 'الطالب يختار'],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" className={`segment-btn${saved.mode === k ? ' is-on' : ''}`} aria-pressed={saved.mode === k} onClick={() => change({ mode: k })}>
                  {t}
                </button>
              ))}
            </div>
            <label className="set-switch">
              <span>
                تحدّي بالوقت
                <small className="gm-hint"> {toArabicDigits(TIMER_SECONDS)} ثانية لكل سؤال</small>
              </span>
              <input type="checkbox" role="switch" checked={saved.timer} onChange={(e) => change({ timer: e.target.checked })} />
            </label>
          </section>
        </>
      ) : (
        <>
          <GameRow info={WEAK_GAME} hint={weak.length ? `${toArabicDigits(weak.length)} آية غلط فيها في التسميع، الأكتر تكرار الأول` : undefined} why={readyFor(WEAK_GAME)} on={picked.includes('weak')} onToggle={() => togglePick('weak')} featured />
          {SECTIONS.map((sec) => (
            <section key={sec.title} className="gm-section" aria-label={sec.title}>
              <h2 className="gm-title">{sec.title}</h2>
              {sec.hint && <p className="gm-hint">{sec.hint}</p>}
              <div className="gm-games">
                {sec.games.map((g) => (
                  <GameRow key={g.id} info={g} why={readyFor(g)} on={picked.includes(g.id)} onToggle={() => togglePick(g.id)} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      <div className="gm-start">
        <button type="button" className="btn btn-primary" onClick={() => start()}>
          {picked.length === 0 ? 'اختار الألعاب' : picked.length === 1 ? `ابدأ «${gameInfo(picked[0])?.title}»` : picked.length === 2 ? 'ابدأ اللعبتين' : `ابدأ الـ${toArabicDigits(picked.length)} ألعاب`}
        </button>
      </div>

      {adding && <AddPassage onAdd={(r) => change({ extra: [...saved.extra, r] })} onClose={() => setAdding(false)} />}
    </div>
  )
}

function GameRow({ info, hint, why, on, onToggle, featured }: { info: GameInfo; hint?: string; why: string | null; on: boolean; onToggle: () => void; featured?: boolean }) {
  return (
    <div className={`gm-game${on ? ' is-on' : ''}${featured ? ' is-featured' : ''}${why ? ' is-off' : ''}`}>
      <label>
        <input type="checkbox" checked={on && !why} disabled={!!why} onChange={onToggle} aria-label={info.title} />
        <span className="gm-game-icon" aria-hidden="true">
          {info.icon}
        </span>
        <span>
          <b>{info.title}</b>
          <small>{why ?? hint ?? info.hint}</small>
        </span>
      </label>
      {why && info.needs && (
        <Link to={`/games/content?kind=${info.needs}`} className="btn btn-quiet btn-sm">
          جهّزها
        </Link>
      )}
    </div>
  )
}

/** «ضيف آيات أو سور تانية»: a whole surah, ayah to ayah, or all of Juz ʿAmma. */
function AddPassage({ onAdd, onClose }: { onAdd: (r: Range) => void; onClose: () => void }) {
  const [s, setS] = useState(78)
  const n = ayahCount(s)
  const [from, setFrom] = useState(1)
  const [to, setTo] = useState(n)
  const pickSurah = (x: number) => {
    setS(x)
    setFrom(1)
    setTo(ayahCount(x))
  }
  const add = (r: Range) => {
    onAdd(r)
    onClose()
  }
  const ok = from >= 1 && to <= n && from <= to
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-body lesson-sheet" role="dialog" aria-label="ضيف آيات" onClick={(e) => e.stopPropagation()}>
        <h2 className="lesson-sub">ضيف آيات أو سور</h2>
        <label className="field">
          <span className="field-label">السورة</span>
          <select aria-label="السورة" value={s} onChange={(e) => pickSurah(Number(e.target.value))}>
            {SURAHS.map(([name], i) => (
              <option key={i} value={i + 1}>
                {toArabicDigits(i + 1)}. {name}
              </option>
            ))}
          </select>
        </label>
        <div className="gm-ayahs">
          <label className="field">
            <span className="field-label">من آية</span>
            <input type="number" inputMode="numeric" min={1} max={n} value={from} onChange={(e) => setFrom(Number(e.target.value))} aria-label="من آية" />
          </label>
          <label className="field">
            <span className="field-label">لحد آية</span>
            <input type="number" inputMode="numeric" min={1} max={n} value={to} onChange={(e) => setTo(Number(e.target.value))} aria-label="لحد آية" />
          </label>
        </div>
        <p className="gm-hint">{surahName(s)} فيها {toArabicDigits(n)} آية.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={() => add({ from: { s, a: from }, to: { s, a: to } })}>
            ضيف
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => add(wholeSurah(s))}>
            السورة كلها
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => add({ from: { s: 78, a: 1 }, to: { s: 114, a: 6 } })}>
            جزء عمّ كله
          </button>
        </div>
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          قفل
        </button>
      </div>
    </div>
  )
}

