import '@fontsource/amiri-quran/arabic-400.css'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useBoards, useData, useProfile, useStudents } from '../../data/data'
import {
  BOARD_H,
  BOARD_MAX_BYTES,
  BOARD_W,
  ayahPieces,
  ayahRangeText,
  boardIdFor,
  boardSize,
  fitInk,
  inkOn,
  isInk,
  itemId,
  shapePath,
  strokePath,
  touchesInk,
  type BoardInk,
  type BoardItem,
  type BoardPage,
  type BoardPlaced,
  type BoardShape,
  type BoardSlot,
  type BoardStroke,
  type ShapeKind,
} from '../../domain/board'
import { BOARD_LESSONS, type BoardLesson } from '../../domain/boardLessons'
import { HL_COLORS, boardTheme, hlColor, type BoardTheme } from '../../domain/boardThemes'
import type { QuranText } from '../../domain/mushaf'
import { SURAHS } from '../../domain/surahs'
import { noteKinds } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import '../../styles/board.css'
import { AyahSheet, type AyahWords, LessonSheet, StudentSheet, TextSheet, ThemeSheet, type NewText } from './BoardSheets'
import { imageToDataUrl } from './boardImage'

type Tool = 'pen' | 'hl' | 'shape' | 'laser' | 'eraser' | 'move'
type Shown = BoardPlaced
const SHAPES: [ShapeKind, string, string][] = [
  ['arrow', '➜', 'سهم'],
  ['rect', '▭', 'مربع'],
  ['ellipse', '◯', 'دايرة'],
  ['line', '―', 'خط'],
]
/** How long the pointer's red trail stays on the screen. */
const LASER_MS = 700
/** The magnifier above the finger: its size on screen, and how much bigger than the page it shows. */
const LOUPE = 130
const LOUPE_ZOOM = 2.2
const LENS_KEY = 'noor.board.lens'
const WIDTHS = [4, 9, 16]
const HL_WIDTH = 30
const ERASE_R = 22

type Gesture =
  | { kind: 'draw'; pointerId: number; stroke: BoardStroke; frame: number }
  | { kind: 'shape'; pointerId: number; shape: BoardShape; frame: number }
  | { kind: 'laser'; pointerId: number }
  | { kind: 'erase'; pointerId: number; recorded: boolean; x: number; y: number }
  | { kind: 'drag'; pointerId: number; id: string; dx: number; dy: number; start: Shown; attached: BoardInk[]; moved?: boolean }
  | { kind: 'slot'; pointerId: number; id: string; x: number; y: number }
  | { kind: 'resize'; pointerId: number; id: string; startX: number; start: Shown; attached: BoardInk[] }

const inkColor = (s: BoardInk, t: BoardTheme) => (s.t === 'shape' ? t.pens[s.ci] : s.tool === 'hl' ? hlColor(s.ci ?? 0, t.dark) : s.ci != null ? t.pens[s.ci] : (s.color ?? t.text))
const inkPath = (s: BoardInk) => (s.t === 'shape' ? shapePath(s) : strokePath(s.pts))

/** /board (one shared board) and /board/:studentId (each student keeps their own). */
export function BoardScreen() {
  const { studentId } = useParams()
  const boards = useBoards()
  const { profile } = useProfile()
  if (boards.loading) return <div className="board" role="status" aria-label="جارٍ تحميل السبورة" />
  const saved = boards.items.find((b) => b.id === boardIdFor(studentId))
  return (
    <Board
      key={studentId ?? ''}
      studentId={studentId}
      initial={saved?.pages.length ? saved.pages : [{ items: [] }]}
      initialTheme={saved?.theme ?? profile.boardTheme ?? 'white'}
      withBoards={boards.items.filter((b) => b.pages.some((p) => p.items.length)).map((b) => b.id)}
    />
  )
}

function Board({ studentId, initial, initialTheme, withBoards }: { studentId?: string; initial: BoardPage[]; initialTheme: string; withBoards: string[] }) {
  const id = boardIdFor(studentId)
  const navigate = useNavigate()
  const { repos, notify } = useData()
  const students = useStudents()
  const { profile } = useProfile()
  const { quran } = useQuran()
  const name = students.items.find((s) => s.id === studentId)?.name

  const [pages, setPages] = useState<BoardPage[]>(initial)
  const [themeId, setThemeId] = useState(initialTheme)
  const theme = boardTheme(themeId)
  const [pageIdx, setPageIdx] = useState(0)
  const [tool, setTool] = useState<Tool>('pen')
  const [ci, setCi] = useState(1)
  const [hi, setHi] = useState(0)
  const [shapeKind, setShapeKind] = useState<ShapeKind>('arrow')
  const [width, setWidth] = useState(WIDTHS[1])
  const [selected, setSelected] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'text' | 'ayah' | 'menu' | 'theme' | 'student' | 'lessons' | null>(null)
  const [stacks, setStacks] = useState({ undo: 0, redo: 0 })

  const pagesRef = useRef(pages)
  const themeRef = useRef(themeId)
  const dirty = useRef(false)
  const past = useRef<BoardPage[][]>([])
  const future = useRef<BoardPage[][]>([])
  const gesture = useRef<Gesture | null>(null)
  const rect = useRef<DOMRect | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const draftRef = useRef<SVGPathElement>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const loupeRef = useRef<HTMLDivElement>(null)
  const loupeInner = useRef<HTMLDivElement>(null)
  const loupeDraft = useRef<SVGPathElement>(null)
  const [lens, setLens] = useState(() => localStorage.getItem(LENS_KEY) !== 'off')
  const ringRef = useRef<HTMLDivElement>(null)
  const laserRef = useRef<SVGPathElement>(null)
  const laserDot = useRef<HTMLDivElement>(null)
  const trail = useRef<{ x: number; y: number; t: number }[]>([])
  const trailFrame = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const [k, setK] = useState(0.35)

  const save = useCallback(() => {
    if (!dirty.current) return
    dirty.current = false
    repos.boards.put(id, { pages: JSON.parse(JSON.stringify(pagesRef.current)) as BoardPage[], theme: themeRef.current, updatedAt: Date.now() })
  }, [repos, id])

  useEffect(() => {
    const t = setTimeout(save, 800)
    return () => clearTimeout(t)
  }, [pages, themeId, save])
  useEffect(() => save, [save])

  // Fit the 1000 × 1600 page into the space between the bars.
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const fit = () => setK(Math.min(el.clientWidth / BOARD_W, el.clientHeight / BOARD_H))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const syncStacks = () => setStacks({ undo: past.current.length, redo: future.current.length })
  const remember = () => {
    past.current = [...past.current.slice(-49), pagesRef.current]
    future.current = []
    syncStacks()
  }
  const commit = (next: BoardPage[], record = true) => {
    if (record) remember()
    dirty.current = true
    pagesRef.current = next
    setPages(next)
  }
  const setItems = (fn: (items: BoardItem[]) => BoardItem[], record = true) =>
    commit(
      pagesRef.current.map((p, i) => (i === pageIdx ? { ...p, items: fn(p.items) } : p)),
      record,
    )

  const undo = () => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(pagesRef.current)
    setSelected(null)
    commit(prev, false)
    setPageIdx((i) => Math.min(i, prev.length - 1))
    syncStacks()
  }
  const redo = () => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(pagesRef.current)
    commit(next, false)
    setPageIdx((i) => Math.min(i, next.length - 1))
    syncStacks()
  }

  const page = pages[pageIdx] ?? pages[0]
  const items = page.items
  const ink = useMemo(() => items.filter(isInk), [items])
  // Pictures stay under the words, and the pen is above everything.
  const shown = useMemo(() => [...items.filter((i) => i.t === 'image' || i.t === 'slot'), ...items.filter((i) => i.t === 'text' || i.t === 'ayah')] as Shown[], [items])

  /** Puts a new thing in the middle, a little lower each time so they don't stack, and picks it to move. */
  const place = (item: BoardItem, keepSheet = false) => {
    if (boardSize(pagesRef.current) + JSON.stringify(item).length > BOARD_MAX_BYTES) {
      notify('السبورة دي اتملت. افتح صفحة جديدة أو امسح صورة.')
      return
    }
    setItems((list) => [...list, item])
    setSelected(item.id)
    setTool('move')
    if (!keepSheet) setSheet(null)
  }
  /** Under the lowest thing already on the page (an ayah, then its rule under it), or back at the top when full. */
  const nextY = (h = 120) => {
    let bottom = 0
    paperRef.current?.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => (bottom = Math.max(bottom, el.offsetTop + el.offsetHeight)))
    const y = bottom ? bottom + 40 : 200
    return y + h > BOARD_H - 60 ? 200 : Math.round(y)
  }

  /** The template place being filled (set when it is tapped, cleared when a sheet is opened another way). */
  const filling = useRef<BoardSlot | null>(null)
  const openSlot = (id: string) => {
    const slot = pagesRef.current[pageIdx].items.find((i): i is BoardSlot => i.id === id && i.t === 'slot')
    if (!slot) return
    filling.current = slot
    setSelected(null)
    if (slot.kind === 'image') fileRef.current?.click()
    else setSheet(slot.kind === 'ayah' ? 'ayah' : 'text')
  }
  /** Puts what was picked in the place of the empty slot (same spot in the page's order). */
  const fill = (item: BoardItem) => {
    const slot = filling.current!
    filling.current = null
    setItems((list) => list.map((i) => (i.id === slot.id ? item : i)))
    setSelected(null)
    setSheet(null)
  }
  const openSheet = (s: 'text' | 'ayah') => {
    filling.current = null
    setSheet(s)
  }

  const addText = (t: NewText) => {
    const slot = filling.current
    if (slot)
      return fill({
        id: itemId(),
        t: 'text',
        x: slot.x,
        y: slot.y,
        w: slot.w,
        text: t.text,
        size: slot.size,
        ...(t.color ? { color: t.color } : { ci }),
        ...(t.bg ? { bg: t.bg } : {}),
      })
    const w = Math.min(900, Math.max(t.size * 1.2, t.text.length * t.size * 0.62 + 40))
    place(
      {
        id: itemId(),
        t: 'text',
        x: Math.round((BOARD_W - w) / 2),
        y: nextY(t.size * 1.6),
        w: Math.round(w),
        text: t.text,
        size: t.size,
        ...(t.color ? { color: t.color } : { ci }),
        ...(t.bg ? { bg: t.bg } : {}),
      },
      t.keep,
    )
  }
  const addAyah = (s: number, a: number, to: number, words?: AyahWords) => {
    const extra = { ...(to > a ? { to } : {}), ...(words?.marks.length ? { marks: words.marks } : {}), ...(words?.from != null ? { from: words.from, until: words.until } : {}) }
    const slot = filling.current
    if (slot) return fill({ id: itemId(), t: 'ayah', x: slot.x, y: slot.y, w: slot.w, s, a, ...extra, size: slot.size })
    place({ id: itemId(), t: 'ayah', x: 50, y: nextY(200), w: 900, s, a, ...extra, size: 54 })
  }

  const pickImage = async (file: File) => {
    try {
      const img = await imageToDataUrl(file)
      const slot = filling.current
      if (slot) {
        // Fitted inside the empty place, in its middle.
        const r = Math.min(slot.w / img.w, slot.h / img.h)
        const [w, h] = [Math.round(img.w * r), Math.round(img.h * r)]
        return fill({ id: itemId(), t: 'image', x: Math.round(slot.x + (slot.w - w) / 2), y: Math.round(slot.y + (slot.h - h) / 2), w, h, src: img.src })
      }
      const w = img.w >= img.h ? 900 : Math.round(((900 * img.w) / img.h) * 0.8)
      const h = Math.round((w * img.h) / img.w)
      place({ id: itemId(), t: 'image', x: Math.round((BOARD_W - w) / 2), y: nextY(h), w, h, src: img.src })
    } catch {
      notify('مقدرتش أفتح الصورة دي. جرّب صورة تانية.')
    }
  }

  // ---- touch / mouse on the page ----
  const at = (e: { clientX: number; clientY: number }) => {
    const r = rect.current!
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }
  }

  /** Erases every line touched on the way from the last finger position to this one (a fast swipe skips points). */
  const eraseAt = (x: number, y: number, g: Extract<Gesture, { kind: 'erase' }>) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x - g.x, y - g.y) / ERASE_R))
    const spots = Array.from({ length: steps }, (_, i) => [g.x + ((x - g.x) * (i + 1)) / steps, g.y + ((y - g.y) * (i + 1)) / steps])
    g.x = x
    g.y = y
    const list = pagesRef.current[pageIdx].items
    const keep = list.filter((it) => !(isInk(it) && spots.some(([sx, sy]) => touchesInk(it, sx, sy, ERASE_R))))
    if (keep.length === list.length) return
    setItems(() => keep, !g.recorded)
    g.recorded = true
  }

  /** The line being drawn is painted straight on its own path, without re-rendering the page. */
  const paintDraft = (s: BoardInk | null) => {
    for (const el of [draftRef.current, loupeDraft.current]) {
      if (!el) continue
      if (!s) {
        el.setAttribute('d', '')
        continue
      }
      el.setAttribute('d', inkPath(s))
      el.setAttribute('stroke', inkColor(s, theme))
      el.setAttribute('stroke-width', String(s.w))
      el.setAttribute('class', s.t === 'stroke' && s.tool === 'hl' && !theme.dark ? 'hl' : '')
    }
  }

  /**
   * The magnifier: a round, zoomed-in view of the spot under the finger, shown just above it (below it near
   * the top), so the word under the finger is never hidden. Only its position changes as the finger moves.
   */
  const showLoupe = (e: { clientX: number; clientY: number }, on = true) => {
    const box = loupeRef.current
    const inner = loupeInner.current
    const r = rect.current
    if (!box || !inner || !r) return
    if (!on) {
      box.style.opacity = '0'
      return
    }
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    const z = k * LOUPE_ZOOM
    const left = Math.max(0, Math.min(r.width - LOUPE, sx - LOUPE / 2))
    const top = sy > LOUPE + 60 ? sy - LOUPE - 50 : sy + 60
    box.style.opacity = '1'
    box.style.transform = `translate(${left}px, ${top}px)`
    inner.style.transform = `translate(${LOUPE / 2 - (sx / k) * z}px, ${LOUPE / 2 - (sy / k) * z}px) scale(${z})`
  }
  const toggleLens = () => {
    localStorage.setItem(LENS_KEY, lens ? 'off' : 'on')
    setLens(!lens)
    setSheet(null)
  }

  /** A ring around the finger (bigger than the finger, in the pen's colour), so you see where the line goes. */
  const showRing = (e: { clientX: number; clientY: number }, on = true) => {
    const el = ringRef.current
    const r = rect.current
    if (!el || !r) return
    el.style.opacity = on ? '1' : '0'
    el.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`
  }

  /** The pointer: a red dot with a short trail that fades by itself, to show the student where to look. */
  const paintLaser = (now: number) => {
    trail.current = trail.current.filter((p) => now - p.t < LASER_MS)
    const pts = trail.current
    laserRef.current?.setAttribute('d', pts.length ? strokePath(pts.flatMap((p) => [p.x, p.y])) : '')
    trailFrame.current = pts.length ? requestAnimationFrame(paintLaser) : 0
  }
  const laserTo = (e: { clientX: number; clientY: number; timeStamp: number }) => {
    const p = at(e)
    trail.current.push({ x: Math.round(p.x), y: Math.round(p.y), t: e.timeStamp })
    if (laserDot.current) {
      const r = rect.current!
      laserDot.current.style.opacity = '1'
      laserDot.current.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`
    }
    if (!trailFrame.current) trailFrame.current = requestAnimationFrame(paintLaser)
  }
  useEffect(() => () => cancelAnimationFrame(trailFrame.current), [])

  const onDown = (e: React.PointerEvent) => {
    if (gesture.current) {
      // A second finger: drop the line being drawn (a pinch or a resting palm).
      if (gesture.current.kind === 'draw') {
        cancelAnimationFrame(gesture.current.frame)
        paintDraft(null)
      }
      gesture.current = null
      return
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // The pointer is already gone (a very short tap): nothing to keep.
    }
    rect.current = stageRef.current!.getBoundingClientRect()
    const p = at(e)
    // A template's empty place: a tap fills it (with any tool but the hand and the eraser).
    if (tool !== 'move' && tool !== 'eraser') {
      const slot = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.slot) as HTMLElement | undefined
      if (slot) {
        gesture.current = { kind: 'slot', pointerId: e.pointerId, id: slot.dataset.slot!, x: e.clientX, y: e.clientY }
        return
      }
    }
    if (tool !== 'move') showRing(e)
    if (tool !== 'move' && tool !== 'laser') showLoupe(e)
    if (tool === 'laser') {
      gesture.current = { kind: 'laser', pointerId: e.pointerId }
      laserTo(e)
    } else if (tool === 'shape') {
      const [x, y] = [Math.round(p.x), Math.round(p.y)]
      gesture.current = { kind: 'shape', pointerId: e.pointerId, shape: { id: itemId(), t: 'shape', kind: shapeKind, x1: x, y1: y, x2: x, y2: y, ci, w: width + 2 }, frame: 0 }
    } else if (tool === 'pen' || tool === 'hl') {
      const stroke: BoardStroke = { id: itemId(), t: 'stroke', tool, ci: tool === 'hl' ? hi : ci, w: tool === 'hl' ? HL_WIDTH : width, pts: [Math.round(p.x), Math.round(p.y)] }
      gesture.current = { kind: 'draw', pointerId: e.pointerId, stroke, frame: 0 }
      paintDraft(stroke)
    } else if (tool === 'eraser') {
      const g = { kind: 'erase' as const, pointerId: e.pointerId, recorded: false, x: p.x, y: p.y }
      gesture.current = g
      eraseAt(p.x, p.y, g)
    } else {
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && (el.dataset.handle || el.dataset.item)) as HTMLElement | undefined
      const hid = hit?.dataset.handle || hit?.dataset.item
      const it = shown.find((i) => i.id === hid)
      if (!it) {
        setSelected(null)
        return
      }
      setSelected(it.id)
      remember()
      gesture.current = hit?.dataset.handle
        ? { kind: 'resize', pointerId: e.pointerId, id: it.id, startX: p.x, start: it, attached: drawnOn(it) }
        : { kind: 'drag', pointerId: e.pointerId, id: it.id, dx: p.x - it.x, dy: p.y - it.y, start: it, attached: drawnOn(it) }
    }
  }

  /** The lines and shapes drawn on this picture or ayah, as they are when it is picked up. */
  const drawnOn = (it: Shown): BoardInk[] => {
    const h = it.t === 'image' || it.t === 'slot' ? it.h : (paperRef.current?.querySelector<HTMLElement>(`[data-item="${it.id}"]`)?.offsetHeight ?? 0)
    return inkOn({ x: it.x, y: it.y, w: it.w, h }, ink)
  }
  const withAttached = (attached: BoardInk[], ox: number, oy: number, dx: number, dy: number, r = 1) => new Map(attached.map((a) => [a.id, fitInk(a, ox, oy, dx, dy, r)]))

  const onMove = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g && e.pointerType === 'mouse' && tool !== 'move') {
      rect.current ??= stageRef.current!.getBoundingClientRect()
      showRing(e)
    }
    if (!g || g.pointerId !== e.pointerId) return
    if (tool !== 'move') showRing(e)
    if (tool !== 'move' && tool !== 'laser') showLoupe(e)
    if (g.kind === 'laser') return laserTo(e)
    if (g.kind === 'shape') {
      const p = at(e)
      g.shape = { ...g.shape, x2: Math.round(p.x), y2: Math.round(p.y) }
      if (!g.frame) g.frame = requestAnimationFrame(() => ((g.frame = 0), paintDraft((gesture.current as typeof g | null)?.shape ?? null)))
      return
    }
    if (g.kind === 'draw') {
      // Every point the screen reported since the last frame, for smooth fast strokes.
      const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
      const pts = g.stroke.pts
      for (const ev of events.length ? events : [e.nativeEvent]) {
        const p = at(ev)
        const x = Math.round(p.x)
        const y = Math.round(p.y)
        if (Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) >= 2.5) pts.push(x, y)
      }
      if (!g.frame) g.frame = requestAnimationFrame(() => ((g.frame = 0), paintDraft(g.stroke)))
      return
    }
    const p = at(e)
    if (g.kind === 'erase') eraseAt(p.x, p.y, g)
    else if (g.kind === 'slot') return
    else if (g.kind === 'drag') {
      g.moved = true
      const x = Math.round(Math.max(-200, Math.min(BOARD_W - 60, p.x - g.dx)))
      const y = Math.round(Math.max(0, Math.min(BOARD_H - 60, p.y - g.dy)))
      const moved = withAttached(g.attached, g.start.x, g.start.y, x - g.start.x, y - g.start.y)
      setItems((list) => list.map((i) => (i.id === g.id && !isInk(i) ? { ...i, x, y } : (moved.get(i.id) ?? i))), false)
    } else {
      const s = g.start
      const w = Math.round(Math.max(60, Math.min(BOARD_W * 1.2, s.w + (p.x - g.startX))))
      const r = w / s.w
      const resized: BoardItem =
        s.t === 'image' ? { ...s, w, h: Math.round(s.h * r) } : s.t === 'slot' ? { ...s, w, h: Math.round(s.h * r) } : { ...s, w, size: Math.max(16, Math.round(s.size * r)) }
      const grown = withAttached(g.attached, s.x, s.y, 0, 0, r)
      setItems((list) => list.map((i) => (i.id === g.id ? resized : (grown.get(i.id) ?? i))), false)
    }
  }

  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (e.pointerType !== 'mouse') showRing(e, false)
    showLoupe(e, false)
    if (g.kind === 'laser' && laserDot.current) laserDot.current.style.opacity = '0'
    // A tap (not a drag) on an empty place opens what fills it; on lifting the finger, as phones only open the photo picker then.
    const tapped = g.kind === 'slot' ? Math.hypot(e.clientX - g.x, e.clientY - g.y) < 12 && g.id : g.kind === 'drag' && !g.moved && g.start.t === 'slot' && g.id
    if (tapped && e.type !== 'pointercancel') openSlot(tapped)
    if (g.kind === 'shape') {
      cancelAnimationFrame(g.frame)
      paintDraft(null)
      const s = g.shape
      if (e.type !== 'pointercancel' && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 12) setItems((list) => [...list, s])
    }
    if (g.kind === 'draw') {
      cancelAnimationFrame(g.frame)
      if (e.type !== 'pointercancel') setItems((list) => [...list, { ...g.stroke, pts: [...g.stroke.pts] }])
      paintDraft(null)
    }
  }

  // ---- pages ----
  const addPage = () => {
    commit([...pagesRef.current.slice(0, pageIdx + 1), { items: [] }, ...pagesRef.current.slice(pageIdx + 1)])
    setPageIdx(pageIdx + 1)
    setSelected(null)
  }
  const goPage = (i: number) => {
    setPageIdx(Math.max(0, Math.min(pages.length - 1, i)))
    setSelected(null)
  }
  const setBg = (bg: BoardPage['bg']) => {
    commit(pagesRef.current.map((p, i) => (i === pageIdx ? (bg ? { ...p, bg } : { items: p.items }) : p)))
    setSheet(null)
  }
  const clearPage = () => {
    setItems(() => [])
    setSelected(null)
    setSheet(null)
  }
  const deletePage = () => {
    commit(pagesRef.current.filter((_, i) => i !== pageIdx))
    setPageIdx(Math.max(0, pageIdx - 1))
    setSelected(null)
    setSheet(null)
  }
  const pickTheme = (t: string) => {
    themeRef.current = t
    dirty.current = true
    setThemeId(t)
    if (profile.boardTheme !== t) repos.profile.patch({ boardTheme: t })
  }
  const pickStudent = (sid: string | null) => {
    setSheet(null)
    save()
    if (sid !== (studentId ?? null)) navigate(sid ? `/board/${sid}` : '/board', { replace: true })
  }

  /** Opens a ready lesson: its pages go after this one (or replace an empty board), and the first is shown. */
  const openLesson = (lesson: BoardLesson) => {
    const add = lesson.pages()
    const cur = pagesRef.current
    const empty = cur.every((p) => !p.items.length)
    commit(empty ? add : [...cur.slice(0, pageIdx + 1), ...add, ...cur.slice(pageIdx + 1)])
    setPageIdx(empty ? 0 : pageIdx + 1)
    setSelected(null)
    setTool('pen')
    setSheet(null)
  }

  const exit = () => {
    save()
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1)
    else navigate('/')
  }

  const sel = shown.find((i) => i.id === selected)
  const pickTool = (t: Tool) => {
    setTool(t)
    if (t !== 'move') setSelected(null)
  }
  const pickColor = (i: number) => {
    setCi(i)
    if (sel && sel.t === 'text' && !sel.bg) setItems((list) => list.map((x) => (x.id === sel.id ? { ...sel, ci: i, color: undefined } : x)))
    else if (tool !== 'pen' && !sel) setTool('pen')
  }

  const phrases = profile.boardPhrases ?? []
  const look = { '--accent': theme.accent } as React.CSSProperties

  return (
    <div className={`board${theme.kids ? ' kids' : ''}`} dir="rtl" style={look}>
      <header className="board-top">
        <button type="button" className="board-btn" onClick={exit} aria-label="اخرج من السبورة">
          ✕
        </button>
        <button type="button" className="board-title" onClick={() => setSheet('student')} aria-label="اختار سبورة طالب أو العامة">
          <span>{name ?? 'العامة'}</span> ▾
        </button>
        <span className="board-pages">
          <button type="button" className="board-btn" onClick={() => goPage(pageIdx - 1)} disabled={pageIdx === 0} aria-label="الصفحة اللي قبل">
            ›
          </button>
          <span aria-live="polite">
            {toArabicDigits(pageIdx + 1)}/{toArabicDigits(pages.length)}
          </span>
          <button type="button" className="board-btn" onClick={() => goPage(pageIdx + 1)} disabled={pageIdx >= pages.length - 1} aria-label="الصفحة اللي بعد">
            ‹
          </button>
          <button type="button" className="board-btn" onClick={addPage} aria-label="صفحة جديدة">
            ＋
          </button>
        </span>
        <button type="button" className="board-btn" onClick={undo} disabled={!stacks.undo} aria-label="رجوع">
          ↶
        </button>
        <button type="button" className="board-btn" onClick={() => setSheet('theme')} aria-label="شكل السبورة">
          🎨
        </button>
        <button type="button" className="board-btn" onClick={() => setSheet(sheet === 'menu' ? null : 'menu')} aria-label="خيارات الصفحة" aria-expanded={sheet === 'menu'}>
          ⋯
        </button>
        {sheet === 'menu' && (
          <div className="board-menu" role="menu">
            <span className="board-menu-label">خطوط الصفحة</span>
            <div className="board-seg">
              <button type="button" role="menuitemradio" aria-checked={!page.bg} onClick={() => setBg(undefined)}>
                من غير
              </button>
              <button type="button" role="menuitemradio" aria-checked={page.bg === 'lines'} onClick={() => setBg('lines')}>
                سطور
              </button>
              <button type="button" role="menuitemradio" aria-checked={page.bg === 'grid'} onClick={() => setBg('grid')}>
                مربعات
              </button>
            </div>
            {stacks.redo > 0 && (
              <button type="button" role="menuitem" onClick={redo}>
                ↷ رجّع اللي اتلغى
              </button>
            )}
            <button type="button" role="menuitem" onClick={() => setSheet('lessons')}>
              📚 دروس وقوالب
            </button>
            <button type="button" role="menuitem" onClick={() => setSheet('theme')}>
              🎨 شكل السبورة
            </button>
            <button type="button" role="menuitem" onClick={toggleLens}>
              🔍 عدسة فوق الصباع: {lens ? 'شغالة' : 'مقفولة'}
            </button>
            <button type="button" role="menuitem" onClick={clearPage} disabled={!items.length}>
              🧹 امسح الصفحة دي
            </button>
            {pages.length > 1 && (
              <button type="button" role="menuitem" onClick={deletePage}>
                🗑 احذف الصفحة دي
              </button>
            )}
            <small>أي حاجة تعملها ترجعها بـ ↶</small>
          </div>
        )}
      </header>

      <div className="board-area" ref={areaRef}>
        <div
          ref={stageRef}
          className={`board-stage tool-${tool}`}
          style={{ width: BOARD_W * k, height: BOARD_H * k }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={(e) => e.pointerType === 'mouse' && showRing(e, false)}
          aria-label="السبورة"
          role="application"
        >
          <div ref={paperRef} className={`board-paper${theme.dark ? ' dark' : ''}`} style={{ transform: `scale(${k})`, background: theme.paper, boxShadow: theme.frame }}>
            <Decor theme={theme} bg={page.bg} />
            <Items items={shown} quran={quran} theme={theme} selected={tool === 'move' ? selected : null} />
            <svg className="board-ink" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} aria-hidden="true">
              {ink.map((s) => (
                <Ink key={s.id} s={s} color={inkColor(s, theme)} plain={!!theme.dark} />
              ))}
              <path ref={draftRef} />
              <path ref={laserRef} className="laser" />
            </svg>
          </div>
          {lens && (
            <div ref={loupeRef} className="board-loupe" aria-hidden="true">
              <div ref={loupeInner} className={`board-paper${theme.dark ? ' dark' : ''}`} style={{ background: theme.paper, boxShadow: theme.frame }}>
                <Decor theme={theme} bg={page.bg} />
                <Items items={shown} quran={quran} theme={theme} selected={null} />
                <svg className="board-ink" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}>
                  {ink.map((s) => (
                    <Ink key={s.id} s={s} color={inkColor(s, theme)} plain={!!theme.dark} />
                  ))}
                  <path ref={loupeDraft} />
                </svg>
              </div>
              <i className="board-loupe-mark" style={{ '--ring': tool === 'hl' ? hlColor(hi) : tool === 'eraser' ? '#64748b' : theme.pens[ci] } as React.CSSProperties} />
            </div>
          )}
          <div
            ref={ringRef}
            className={`board-ring ring-${tool}`}
            style={{ '--ring': tool === 'hl' ? hlColor(hi) : tool === 'eraser' ? '#64748b' : tool === 'laser' ? '#ef4444' : theme.pens[ci] } as React.CSSProperties}
            aria-hidden="true"
          />
          <div ref={laserDot} className="board-laser-dot" aria-hidden="true" />
        </div>
      </div>

      <footer className="board-bottom">
        <div className="board-options">
          {tool === 'eraser' ? (
            <span className="board-hint">امسح بصباعك على الخط</span>
          ) : tool === 'hl' ? (
            <>
              {HL_COLORS.map((_, i) => (
                <ColorDot key={i} c={hlColor(i)} on={hi === i} pick={() => setHi(i)} />
              ))}
              <span className="board-hint">علّم على الكلام</span>
            </>
          ) : tool === 'laser' ? (
            <span className="board-hint">حرّك صباعك والطالب يشوف بتشاور على فين، ومش بيتكتب حاجة</span>
          ) : tool === 'move' && sel ? (
            <>
              {sel.t === 'text' && !sel.bg && theme.pens.map((c, i) => <ColorDot key={c} c={c} on={sel.ci === i} pick={() => pickColor(i)} />)}
              <button type="button" className="board-del" onClick={() => (setItems((list) => list.filter((i) => i.id !== sel.id)), setSelected(null))}>
                🗑 احذف
              </button>
              <span className="board-hint">اسحب للتحريك، والدايرة للتكبير</span>
            </>
          ) : tool === 'move' ? (
            <span className="board-hint">دوس على كلام أو صورة علشان تحركها</span>
          ) : (
            <>
              {tool === 'shape' && (
                <>
                  {SHAPES.map(([kind, icon, label]) => (
                    <button
                      key={kind}
                      type="button"
                      className={`board-shape${shapeKind === kind ? ' on' : ''}`}
                      onClick={() => setShapeKind(kind)}
                      aria-label={label}
                      aria-pressed={shapeKind === kind}
                    >
                      {icon}
                    </button>
                  ))}
                  <span className="board-sep" />
                </>
              )}
              {theme.pens.map((c, i) => (
                <ColorDot key={c} c={c} on={ci === i} pick={() => pickColor(i)} />
              ))}
              <span className="board-sep" />
              {WIDTHS.map((w) => (
                <button key={w} type="button" className={`board-width${width === w ? ' on' : ''}`} onClick={() => setWidth(w)} aria-label={`سُمك ${w}`} aria-pressed={width === w}>
                  <i style={{ width: w + 2, height: w + 2 }} />
                </button>
              ))}
            </>
          )}
        </div>
        <nav className="board-tools" aria-label="أدوات السبورة">
          <ToolBtn icon="✏️" label="قلم" on={tool === 'pen'} onClick={() => pickTool('pen')} />
          <ToolBtn icon="🖍️" label="هايلايت" on={tool === 'hl'} onClick={() => pickTool('hl')} />
          <ToolBtn icon="➜" label="أشكال" on={tool === 'shape'} onClick={() => pickTool('shape')} />
          <ToolBtn icon="🔴" label="مؤشر" on={tool === 'laser'} onClick={() => pickTool('laser')} />
          <ToolBtn icon="🧽" label="ممحاة" on={tool === 'eraser'} onClick={() => pickTool('eraser')} />
          <ToolBtn icon="✋" label="تحريك" on={tool === 'move'} onClick={() => pickTool('move')} />
          <ToolBtn icon="🔤" label="نص" on={sheet === 'text'} onClick={() => openSheet('text')} />
          <ToolBtn icon="📖" label="آية" on={sheet === 'ayah'} onClick={() => openSheet('ayah')} />
          <ToolBtn icon="🖼️" label="صورة" on={false} onClick={() => ((filling.current = null), fileRef.current?.click())} />
        </nav>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void pickImage(f)
          }}
        />
      </footer>

      {sheet === 'text' && (
        <TextSheet
          kinds={noteKinds(profile.noteKinds)}
          ownKinds={profile.noteKinds ?? []}
          phrases={phrases}
          onPick={addText}
          onAddKind={(kind) => repos.profile.patch({ noteKinds: [...(profile.noteKinds ?? []).filter((x) => x.text.trim() !== kind.text), kind] })}
          onRemoveKind={(t) => repos.profile.patch({ noteKinds: (profile.noteKinds ?? []).filter((x) => x.text.trim() !== t) })}
          onSavePhrase={(t) => repos.profile.patch({ boardPhrases: [...phrases, t] })}
          onRemovePhrase={(t) => repos.profile.patch({ boardPhrases: phrases.filter((p) => p !== t) })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'ayah' && <AyahSheet quran={quran} onPick={addAyah} onClose={() => setSheet(null)} />}
      {sheet === 'lessons' && <LessonSheet lessons={BOARD_LESSONS} onPick={openLesson} onClose={() => setSheet(null)} />}
      {sheet === 'theme' && <ThemeSheet current={themeId} onPick={pickTheme} onClose={() => setSheet(null)} />}
      {sheet === 'student' && <StudentSheet students={students.items} current={studentId ?? null} withBoards={withBoards} onPick={pickStudent} onClose={() => setSheet(null)} />}
    </div>
  )
}

function ToolBtn({ icon, label, on, onClick }: { icon: string; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`board-tool${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  )
}

function ColorDot({ c, on, pick }: { c: string; on: boolean; pick: () => void }) {
  return <button type="button" className={`board-color${on ? ' on' : ''}`} style={{ background: c }} onClick={pick} aria-label="لون" aria-pressed={on} />
}

const SLOT_ICON = { text: '✏️', ayah: '📖', image: '🖼️' }

/** One drawn line or shape; it is not redrawn while other things on the page change. */
const Ink = memo(function Ink({ s, color, plain }: { s: BoardInk; color: string; plain: boolean }) {
  return <path d={inkPath(s)} stroke={color} strokeWidth={s.w} className={s.t === 'stroke' && s.tool === 'hl' && !plain ? 'hl' : undefined} />
})

/** The look's corner pictures and the page's lines, under everything. */
const Decor = memo(function Decor({ theme, bg }: { theme: BoardTheme; bg?: BoardPage['bg'] }) {
  return (
    <>
      {bg && <div className={`board-pattern ${bg}`} style={{ '--line': theme.line === 'transparent' ? 'rgba(0,0,0,0.08)' : theme.line } as React.CSSProperties} />}
      {theme.deco?.map((d) => (
        <span key={d.e + d.x} className="board-deco" style={{ left: d.x, top: d.y, fontSize: d.s, transform: d.r ? `rotate(${d.r}deg)` : undefined }} aria-hidden="true">
          {d.e}
        </span>
      ))}
    </>
  )
})

const Items = memo(function Items({ items, quran, theme, selected }: { items: Shown[]; quran?: QuranText; theme: BoardTheme; selected: string | null }) {
  return items.map((it) => <ItemView key={it.id} item={it} quran={quran} theme={theme} selected={it.id === selected} />)
})

const ItemView = memo(function ItemView({ item, quran, theme, selected }: { item: Shown; quran?: QuranText; theme: BoardTheme; selected: boolean }) {
  const handle = selected ? <span className="board-handle" data-handle={item.id} /> : null
  const cls = `board-item${selected ? ' sel' : ''}`
  if (item.t === 'slot')
    return (
      <div className={`${cls} board-slot`} data-item={item.id} data-slot={item.id} style={{ left: item.x, top: item.y, width: item.w, height: item.h }}>
        <span aria-hidden="true">{SLOT_ICON[item.kind]}</span>
        <b>{item.hint}</b>
        {handle}
      </div>
    )
  if (item.t === 'image')
    return (
      <div className={cls} data-item={item.id} style={{ left: item.x, top: item.y, width: item.w, height: item.h }}>
        <img src={item.src} alt="" draggable={false} decoding="async" />
        {handle}
      </div>
    )
  if (item.t === 'ayah') {
    const a = theme.ayah
    const part = quran && (item.from != null || item.until != null || item.marks) ? ayahPieces(quran, item) : null
    return (
      <div
        className={`${cls} board-ayah`}
        data-item={item.id}
        style={{ left: item.x, top: item.y, width: item.w, fontSize: item.size, background: a.bg, borderColor: a.border, color: a.color }}
      >
        {!quran
          ? '…'
          : part
            ? part.pieces.map((p, i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  {p.c ? (
                    <span className="board-mark" style={theme.dark ? { background: p.c, color: '#fff' } : { background: `${p.c}26`, color: p.c }}>
                      {p.text}
                    </span>
                  ) : (
                    p.text
                  )}
                </span>
              ))
            : ayahRangeText(quran, item.s, item.a, item.to)}
        {part?.whole && ` ﴿${toArabicDigits(item.a)}﴾`}
        <small style={{ fontSize: Math.max(20, item.size * 0.42), color: a.label }}>
          {SURAHS[item.s - 1][0]}
          {part && !part.whole && ` ${toArabicDigits(item.a)}`}
        </small>
        {handle}
      </div>
    )
  }
  const color = item.ci != null ? theme.pens[item.ci] : (item.color ?? theme.text)
  return (
    <div
      className={`${cls} board-text${item.bg ? ' pill' : ''}`}
      data-item={item.id}
      style={{ left: item.x, top: item.y, width: item.w, fontSize: item.size, color, background: item.bg }}
    >
      {item.text}
      {handle}
    </div>
  )
})
