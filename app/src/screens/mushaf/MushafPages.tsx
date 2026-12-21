import '@fontsource/amiri-quran/arabic-400.css'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type TouchEvent } from 'react'
import { basmala, hasBasmalaHeading, type QuranText } from '../../domain/mushaf'
import { SURAH_PAGE, juzOf, letterBudget, pageStarts, surahUnits, type Unit } from '../../domain/mushafPages'
import { coversWord, type Mistake, type Passage } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { markOf, type NoteKind, type WordMark } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

export const SIZES = [20, 23, 26, 30, 34, 40] // px
const PREFS_KEY = 'noor-mushaf'

export type Prefs = { size: number; s: number; a: number }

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

/** One page of a surah at a time, with the student's mistakes on it. Read-only when not `marking`. */
export function Pages({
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
  review = [],
  reviewAll = false,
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
  oldMarks: Map<string, WordMark>
  kinds: NoteKind[]
  ayahCounts: Map<string, number>
  /** Parts of the student's surahs to review: tinted. `reviewAll`: this whole surah. */
  review?: Passage[]
  reviewAll?: boolean
  onTap?: (a: number, w: number) => void
  onLong?: (a: number, w: number, x: number, y: number) => void
  onSurah: (s: number, last: boolean) => void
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
      onLong?.(Number(b.dataset.a), Number(b.dataset.w), r.left + r.width / 2, r.bottom)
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
    onSeen?.(firstA)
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
            {reviewAll && <span className="page-review">السورة كلها تحتاج مراجعة</span>}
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
            {units.slice(starts[page], end).map((u) => {
              const now = 'end' in u ? undefined : lessonMistakes.find((m) => coversWord(m, s, u.a, u.w))
              return (
                <UnitView
                  key={'end' in u ? `e${u.a}` : `${u.a}:${u.w}`}
                  u={u}
                  s={s}
                  inRange={from > 0 && u.a >= from && u.a <= (to || from)}
                  dim={dim}
                  marking={marking}
                  marked={now}
                  toReview={review.some((p) => p.s === s && u.a >= p.from && u.a <= p.to)}
                  count={'end' in u ? (ayahCounts.get(`${s}:${u.a}`) ?? 0) : (wordCounts.get(`${s}:${u.a}:${u.w}`) ?? 0)}
                  mark={'end' in u ? undefined : now ? markOf(now, kinds) : oldMarks.get(`${s}:${u.a}:${u.w}`)}
                  onTap={onTap}
                />
              )
            })}
          </p>
          <div className="mushaf-foot">
            <span className="mushaf-pnum">{toArabicDigits(page + 1)}</span>
          </div>
        </article>
      </div>

      <div className="mushaf-nav">
        <button type="button" className="page-turn" onClick={() => go(page - 1)} disabled={page === 0 && s === 1}>
          <Chevron back />
          <span>{page === 0 && s > 1 ? 'السورة السابقة' : 'السابقة'}</span>
        </button>
        <label className="page-where">
          <span>
            صفحة {toArabicDigits(page + 1)} من {toArabicDigits(total)}
          </span>
          <input type="range" aria-label="رقم الصفحة" min={1} max={total} value={page + 1} disabled={total < 2} onChange={(e) => go(Number(e.target.value) - 1)} />
        </label>
        <button type="button" className="page-turn" onClick={() => go(page + 1)} disabled={page === total - 1 && s === 114}>
          <span>{page === total - 1 && s < 114 ? 'السورة التالية' : 'التالية'}</span>
          <Chevron />
        </button>
      </div>
      <p className="mushaf-info">
        الآيات {toArabicDigits(firstA)}–{toArabicDigits(lastA)}، والسورة في صفحة {toArabicDigits(SURAH_PAGE[s - 1])} من مصحف المدينة
      </p>
    </>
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
  onTap,
}: {
  u: Unit
  s: number
  inRange: boolean
  dim: boolean
  marking: boolean
  marked?: Mistake
  toReview: boolean
  count: number
  mark?: NoteKind
  onTap?: (a: number, w: number) => void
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
    marked?.repeated ? (u.w === marked.w ? 'is-repeated' : 'is-repeated no-sign') : '',
    // Joined words read as one mistake: the colour runs on to the next word.
    marked?.w2 !== undefined && u.w < marked.w2 ? 'is-joined' : '',
    toReview ? 'to-review' : '',
    inRange ? 'in-range' : dim ? 'out-range' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const style = rule ? ({ '--rule': rule.color } as CSSProperties) : undefined
  return (
    <>
      {marking ? (
        <button type="button" className={cls} style={style} data-a={u.a} data-w={u.w} onClick={() => onTap?.(u.a, u.w)} aria-pressed={!!marked} title={rule?.text}>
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
