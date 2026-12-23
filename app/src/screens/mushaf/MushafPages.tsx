import '@fontsource/amiri-quran/arabic-400.css'
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type TouchEvent } from 'react'
import { basmala, hasBasmalaHeading, type QuranText } from '../../domain/mushaf'
import { SURAH_PAGE, juzOf, letterBudget, madinahUnits, pageStarts, surahUnits, type Unit } from '../../domain/mushafPages'
import { MADINAH_PAGES, madinahPageOf } from '../../domain/madinahPages'
import { coversWord, type Mistake, type Passage } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { markOf, type NoteKind, type WordMark } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

export const SIZES = [20, 23, 26, 30, 34, 40] // px
const PREFS_KEY = 'noor-mushaf'

/** How the text is split: to fit the screen, or like the printed Madinah mushaf (604 pages). */
export type PageLayout = 'fit' | 'madinah'

export type Prefs = { size: number; s: number; a: number; layout?: PageLayout }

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

/** The reader's font size and last place, remembered on this device. */
export function useMushafPrefs() {
  const [prefs, setState] = useState(loadPrefs)
  const setPrefs = (patch: Partial<Prefs>) =>
    setState((p) => {
      const next = { ...p, ...patch }
      savePrefs(next)
      return next
    })
  return { prefs, setPrefs }
}

/** The two font size buttons. */
export function FontSize({ size, onSize }: { size: number; onSize: (n: number) => void }) {
  return (
    <span className="mushaf-size">
      <button type="button" className="icon-btn" aria-label="تصغير الخط" disabled={size === 0} onClick={() => onSize(size - 1)}>
        أ-
      </button>
      <button type="button" className="icon-btn" aria-label="تكبير الخط" disabled={size === SIZES.length - 1} onClick={() => onSize(size + 1)}>
        أ+
      </button>
    </span>
  )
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

/** One page at a time (of a surah, or of the Madinah mushaf), with the student's mistakes on it. Read-only when not `marking`. */
export function Pages({
  quran,
  s,
  from,
  to,
  tint = true,
  passage,
  layout = 'fit',
  tall,
  atEnd,
  fontPx,
  marking,
  lessonMistakes,
  wordCounts,
  oldMarks,
  kinds,
  ayahCounts,
  review = [],
  reviewWhole = [],
  playing = null,
  onTap,
  onLong,
  onSurah,
  onPlace,
  onSeen,
}: {
  quran: QuranText
  s: number
  from: number
  to: number
  /** Tint from–to: off when the teacher only turned the page. */
  tint?: boolean
  /** The lesson's passage: the rest of its page is dimmed. */
  passage?: Passage
  layout?: PageLayout
  /** Recitation mode: the page takes more of the screen. */
  tall?: boolean
  atEnd: boolean
  fontPx: number
  marking: boolean
  lessonMistakes: Mistake[]
  wordCounts: Map<string, number>
  oldMarks: Map<string, WordMark>
  kinds: NoteKind[]
  ayahCounts: Map<string, number>
  /** Parts of surahs to review: tinted. `reviewWhole`: whole surahs, named above the page. */
  review?: Passage[]
  reviewWhole?: number[]
  /** The ayah the reciter is reading now. */
  playing?: { s: number; a: number } | null
  onTap?: (s: number, a: number, w: number) => void
  onLong?: (s: number, a: number, w: number, x: number, y: number) => void
  onSurah: (s: number, last: boolean) => void
  /** Another place: a page of the Madinah mushaf was turned, or the layout changed there. */
  onPlace: (s: number, a: number) => void
  onSeen?: (a: number) => void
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
  const madinah = layout === 'madinah'
  while (page + 1 < starts.length && starts[page + 1] <= anchor) page++
  const at = Math.max(1, from)
  if (madinah) page = madinahPageOf(s, at) - 1
  const total = madinah ? MADINAH_PAGES.length : starts.length
  const shown = useMemo(
    () => (madinah ? madinahUnits(quran, page + 1) : units.slice(starts[page], starts[page + 1]).map((u) => ({ ...u, s }))),
    [madinah, quran, page, units, starts, s],
  )
  /** The page's surahs, each with its part of the page. */
  const blocks: { s: number; units: typeof shown }[] = []
  for (const u of shown) {
    const last = blocks.at(-1)
    if (last?.s === u.s) last.units.push(u)
    else blocks.push({ s: u.s, units: [u] })
  }
  const names = blocks.map((b) => surahName(b.s)).join('، ')
  const whole = blocks.filter((b) => reviewWhole.includes(b.s))
  const dim = blocks.some((b) => b.s === passage?.s)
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
      onLong?.(Number(b.dataset.s), Number(b.dataset.a), Number(b.dataset.w), r.left + r.width / 2, r.bottom)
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
  const firstS = shown[0]?.s ?? s
  const firstA = shown[0]?.a ?? 1
  const seen = madinah ? at : firstA

  useEffect(() => {
    onSeen?.(seen)
    // Only when the page changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, seen])

  /** These pages are longer than a phone screen: another one is read from its top. */
  const toTop = () => {
    if ((ref.current?.getBoundingClientRect().top ?? 0) < 0) ref.current?.scrollIntoView?.()
  }
  // A place asked for in the middle of a long Madinah page is brought into view (not when the screen opens).
  const placed = useRef(`${s}:${from}:${tint}`)
  useEffect(() => {
    const place = `${s}:${from}:${tint}`
    if (placed.current === place) return
    placed.current = place
    if (madinah && tint) document.getElementById(`ayah-${s}-${from}`)?.scrollIntoView?.({ block: 'center' })
  }, [s, from, madinah, tint])

  function go(p: number) {
    if (madinah) {
      const place = MADINAH_PAGES[p]
      if (!place) return
      onPlace(...place)
      toTop()
    } else if (p < 0) {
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

  const lastA = shown.at(-1)?.a ?? 1
  return (
    <>
      <div className="mushaf-frame" ref={ref}>
        <article
          className={marking ? 'mushaf-page is-marking' : 'mushaf-page'}
          style={{ fontSize: `${fontPx}px` }}
          aria-label={`نص سورة ${names}`}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className="mushaf-top">
            <span>سورة {names}</span>
            {whole.length > 0 && (
              <span className="page-review">{blocks.length > 1 ? `${whole.map((b) => surahName(b.s)).join('، ')}: كلها تحتاج مراجعة` : 'السورة كلها تحتاج مراجعة'}</span>
            )}
            <span>الجزء {toArabicDigits(juzOf(firstS, firstA))}</span>
          </div>
          <div
            onPointerDown={onPointerDown}
            onPointerUp={endPress}
            onPointerCancel={endPress}
            onPointerLeave={endPress}
            onPointerMove={onPointerMove}
            onClickCapture={onClickCapture}
            onContextMenu={(e) => marking && e.preventDefault()}
          >
            {blocks.map((b) => (
              <Fragment key={b.s}>
                {b.units[0].a === 1 && 'w' in b.units[0] && b.units[0].w === 0 && (
                  <div className="mushaf-head">
                    <p className="mushaf-title">سورة {surahName(b.s)}</p>
                    {hasBasmalaHeading(b.s) && <p className="mushaf-basmala">{basmala(quran, b.s)}</p>}
                  </div>
                )}
                <p className="mushaf-text">
                  {b.units.map((u) => {
                    const now = 'end' in u ? undefined : lessonMistakes.find((m) => coversWord(m, u.s, u.a, u.w))
                    const inPassage = passage?.s === u.s && u.a >= passage.from && u.a <= passage.to
                    return (
                      <UnitView
                        key={'end' in u ? `e${u.a}` : `${u.a}:${u.w}`}
                        u={u}
                        s={u.s}
                        playing={!!playing && playing.s === u.s && playing.a === u.a}
                        inRange={inPassage || (tint && u.s === s && from > 0 && u.a >= from && u.a <= (to || from))}
                        dim={dim}
                        marking={marking}
                        marked={now}
                        toReview={review.some((p) => p.s === u.s && u.a >= p.from && u.a <= p.to)}
                        count={'end' in u ? (ayahCounts.get(`${u.s}:${u.a}`) ?? 0) : (wordCounts.get(`${u.s}:${u.a}:${u.w}`) ?? 0)}
                        mark={'end' in u ? undefined : now ? markOf(now, kinds) : oldMarks.get(`${u.s}:${u.a}:${u.w}`)}
                        onTap={onTap}
                      />
                    )
                  })}
                </p>
              </Fragment>
            ))}
          </div>
          <div className="mushaf-foot">
            <span className="mushaf-pnum">{toArabicDigits(page + 1)}</span>
          </div>
        </article>
      </div>

      <div className="mushaf-nav">
        <button type="button" className="page-turn" onClick={() => go(page - 1)} disabled={page === 0 && (madinah || s === 1)}>
          <Chevron back />
          <span>{!madinah && page === 0 && s > 1 ? 'السورة السابقة' : 'السابقة'}</span>
        </button>
        {madinah ? (
          <PageNumber key={page} page={page + 1} onGo={(p) => go(p - 1)} />
        ) : (
          <label className="page-where">
            <span>
              صفحة {toArabicDigits(page + 1)} من {toArabicDigits(total)}
            </span>
            <input type="range" aria-label="رقم الصفحة" min={1} max={total} value={page + 1} disabled={total < 2} onChange={(e) => go(Number(e.target.value) - 1)} />
          </label>
        )}
        <button type="button" className="page-turn" onClick={() => go(page + 1)} disabled={page === total - 1 && (madinah || s === 114)}>
          <span>{!madinah && page === total - 1 && s < 114 ? 'السورة التالية' : 'التالية'}</span>
          <Chevron />
        </button>
      </div>
      <p className="mushaf-info">
        {madinah
          ? 'بتبدأ وتخلص عند نفس آيات مصحف المدينة'
          : `الآيات ${toArabicDigits(firstA)}–${toArabicDigits(lastA)}، والسورة في صفحة ${toArabicDigits(SURAH_PAGE[s - 1])} من مصحف المدينة`}
      </p>
    </>
  )
}

/** The page number of the Madinah mushaf: type another to go to it. */
function PageNumber({ page, onGo }: { page: number; onGo: (p: number) => void }) {
  const [text, setText] = useState(String(page))
  const go = () => {
    const n = Number(text)
    if (Number.isInteger(n) && n >= 1 && n <= MADINAH_PAGES.length && n !== page) onGo(n)
    else setText(String(page))
  }
  return (
    <form
      className="page-number"
      onSubmit={(e) => {
        e.preventDefault()
        go()
      }}
    >
      <label>
        صفحة{' '}
        <input
          type="number"
          inputMode="numeric"
          aria-label="رقم صفحة المصحف"
          min={1}
          max={MADINAH_PAGES.length}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={go}
        />
      </label>
      من {toArabicDigits(MADINAH_PAGES.length)}
    </form>
  )
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={back ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function UnitView({
  u,
  s,
  inRange,
  dim,
  marking,
  marked,
  toReview,
  count,
  mark,
  playing = false,
  onTap,
}: {
  u: Unit
  s: number
  playing?: boolean
  inRange: boolean
  dim: boolean
  marking: boolean
  marked?: Mistake
  toReview: boolean
  count: number
  mark?: NoteKind
  onTap?: (s: number, a: number, w: number) => void
}) {
  if ('end' in u) {
    return (
      <>
        <span className={['ayah-no', count > 0 ? 'has-old' : '', playing ? 'is-playing' : ''].filter(Boolean).join(' ')} id={`ayah-${s}-${u.a}`} aria-label={`آية ${toArabicDigits(u.a)}`}>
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
    marked?.repeated ? (u.w === marked.w ? 'is-repeated' : 'is-repeated no-sign') : '',
    // Joined words read as one mistake: the colour runs on to the next word.
    marked?.w2 !== undefined && u.w < marked.w2 ? 'is-joined' : '',
    toReview ? 'to-review' : '',
    inRange ? 'in-range' : dim ? 'out-range' : '',
    playing ? 'is-playing' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const style = rule ? ({ '--rule': rule.color } as CSSProperties) : undefined
  // Wrong in earlier lessons: how many times, shown small over the word from the second time.
  const times = !marked && count >= 2 ? toArabicDigits(count) : undefined
  const past = !marked && count > 0 ? `، غلط فيها قبل كده ${count === 1 ? 'مرة' : count === 2 ? 'مرتين' : `${toArabicDigits(count)} مرات`}` : ''
  return (
    <>
      {marking ? (
        <button
          type="button"
          className={cls}
          style={style}
          data-s={s}
          data-a={u.a}
          data-w={u.w}
          data-times={times}
          onClick={() => onTap?.(s, u.a, u.w)}
          aria-pressed={!!marked}
          aria-label={past ? u.word.text + past : undefined}
          title={rule?.text}
        >
          {u.word.text}
        </button>
      ) : (
        <span className={cls} style={style} data-times={times} title={rule?.text ?? (past ? past.slice(2) : undefined)}>
          {u.word.text}
        </span>
      )}
      {u.word.marks && <span className="q-mark">{u.word.marks}</span>}{' '}
    </>
  )
}
