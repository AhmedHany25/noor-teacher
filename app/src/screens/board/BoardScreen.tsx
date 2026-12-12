import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAllStudents, useBoards, useData, useProfile } from '../../data/data'
import {
  BOARD_H,
  BOARD_MAX_BYTES,
  BOARD_W,
  HL_COLOR,
  PEN_COLORS,
  ayahRangeText,
  boardIdFor,
  boardSize,
  itemId,
  nearStroke,
  strokePath,
  type BoardItem,
  type BoardPage,
  type BoardStroke,
} from '../../domain/board'
import type { QuranText } from '../../domain/mushaf'
import { SURAHS } from '../../domain/surahs'
import { noteKinds } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import '@fontsource/amiri-quran/arabic-400.css'
import '../../styles/board.css'
import { AyahSheet, TextSheet, type NewText } from './BoardSheets'
import { imageToDataUrl } from './boardImage'

type Tool = 'pen' | 'hl' | 'eraser' | 'move'
const WIDTHS = [4, 9, 16]
const HL_WIDTH = 30
const ERASE_R = 16

type Gesture =
  | { kind: 'draw'; pointerId: number; stroke: BoardStroke }
  | { kind: 'erase'; pointerId: number; recorded: boolean; x: number; y: number }
  | { kind: 'drag'; pointerId: number; id: string; dx: number; dy: number }
  | { kind: 'resize'; pointerId: number; id: string; startX: number; start: BoardItem }

/** /board (one shared board) and /board/:studentId (each student keeps their own). */
export function BoardScreen() {
  const { studentId } = useParams()
  const boards = useBoards()
  if (boards.loading) return <div className="board" role="status" aria-label="جارٍ تحميل السبورة" />
  const saved = boards.items.find((b) => b.id === boardIdFor(studentId))
  return <Board key={studentId ?? ''} studentId={studentId} initial={saved?.pages.length ? saved.pages : [{ items: [] }]} />
}

function Board({ studentId, initial }: { studentId?: string; initial: BoardPage[] }) {
  const id = boardIdFor(studentId)
  const navigate = useNavigate()
  const { repos, notify } = useData()
  const students = useAllStudents()
  const { profile } = useProfile()
  const { quran } = useQuran()
  const name = students.items.find((s) => s.id === studentId)?.name

  const [pages, setPages] = useState<BoardPage[]>(initial)
  const [pageIdx, setPageIdx] = useState(0)
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState<string>(PEN_COLORS[1])
  const [width, setWidth] = useState(WIDTHS[1])
  const [selected, setSelected] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'text' | 'ayah' | 'menu' | null>(null)
  const [draft, setDraft] = useState<BoardStroke | null>(null)
  const [stacks, setStacks] = useState({ undo: 0, redo: 0 })

  const pagesRef = useRef(pages)
  const dirty = useRef(false)
  const past = useRef<BoardPage[][]>([])
  const future = useRef<BoardPage[][]>([])
  const gesture = useRef<Gesture | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [k, setK] = useState(0.35)

  const save = useCallback(() => {
    if (!dirty.current) return
    dirty.current = false
    repos.boards.put(id, { pages: JSON.parse(JSON.stringify(pagesRef.current)) as BoardPage[], updatedAt: Date.now() })
  }, [repos, id])

  useEffect(() => {
    const t = setTimeout(save, 800)
    return () => clearTimeout(t)
  }, [pages, save])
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

  const commit = useCallback((next: BoardPage[], record = true) => {
    if (record) {
      past.current = [...past.current.slice(-49), pagesRef.current]
      future.current = []
      setStacks({ undo: past.current.length, redo: future.current.length })
    }
    dirty.current = true
    pagesRef.current = next
    setPages(next)
  }, [])

  const remember = () => {
    past.current = [...past.current.slice(-49), pagesRef.current]
    future.current = []
    setStacks({ undo: past.current.length, redo: future.current.length })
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
    setStacks({ undo: past.current.length, redo: future.current.length })
  }
  const redo = () => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(pagesRef.current)
    commit(next, false)
    setPageIdx((i) => Math.min(i, next.length - 1))
    setStacks({ undo: past.current.length, redo: future.current.length })
  }

  const page = pages[pageIdx] ?? pages[0]
  const items = page.items

  /** Puts a new thing in the middle, a little lower each time so they don't stack, and picks it to move. */
  const place = (item: BoardItem) => {
    if (boardSize(pagesRef.current) + JSON.stringify(item).length > BOARD_MAX_BYTES) {
      notify('السبورة دي اتملت. افتح صفحة جديدة أو امسح صورة.')
      return
    }
    setItems((list) => [...list, item])
    setSelected(item.id)
    setTool('move')
    setSheet(null)
  }
  const nextY = () => 260 + ((items.filter((i) => i.t !== 'stroke').length * 130) % 1000)

  const addText = (t: NewText) => {
    const w = Math.min(900, Math.max(t.size * 1.2, t.text.length * t.size * 0.62 + 40))
    place({
      id: itemId(),
      t: 'text',
      x: Math.round((BOARD_W - w) / 2),
      y: nextY(),
      w: Math.round(w),
      text: t.text,
      size: t.size,
      color: t.color ?? color,
      ...(t.bg ? { bg: t.bg } : {}),
    })
  }
  const addAyah = (s: number, a: number, to: number) => place({ id: itemId(), t: 'ayah', x: 50, y: nextY(), w: 900, s, a, ...(to > a ? { to } : {}), size: 54 })

  const pickImage = async (file: File) => {
    try {
      let img = await imageToDataUrl(file)
      if (img.src.length > 350_000) img = await imageToDataUrl(file, 800, 0.6)
      const w = img.w >= img.h ? 900 : Math.round((900 * img.w) / img.h) * 0.8
      const h = Math.round((w * img.h) / img.w)
      place({ id: itemId(), t: 'image', x: Math.round((BOARD_W - w) / 2), y: 120, w: Math.round(w), h, src: img.src })
    } catch {
      notify('مقدرتش أفتح الصورة دي. جرّب صورة تانية.')
    }
  }

  // ---- touch / mouse on the page ----
  const toBoard = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }
  }

  /** Erases every line touched on the way from the last finger position to this one (a fast swipe skips points). */
  const eraseAt = (x: number, y: number, g: Extract<Gesture, { kind: 'erase' }>) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x - g.x, y - g.y) / ERASE_R))
    const spots = Array.from({ length: steps }, (_, i) => [g.x + ((x - g.x) * (i + 1)) / steps, g.y + ((y - g.y) * (i + 1)) / steps])
    g.x = x
    g.y = y
    const list = pagesRef.current[pageIdx].items
    const keep = list.filter((it) => !(it.t === 'stroke' && spots.some(([sx, sy]) => nearStroke(it, sx, sy, ERASE_R))))
    if (keep.length === list.length) return
    setItems(() => keep, !g.recorded)
    g.recorded = true
  }

  const onDown = (e: React.PointerEvent) => {
    if (gesture.current) {
      // A second finger: drop the line being drawn (a pinch or a resting palm).
      if (gesture.current.kind === 'draw') setDraft(null)
      gesture.current = null
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toBoard(e)
    if (tool === 'pen' || tool === 'hl') {
      const stroke: BoardStroke = {
        id: itemId(),
        t: 'stroke',
        tool,
        color: tool === 'hl' ? HL_COLOR : color,
        w: tool === 'hl' ? HL_WIDTH : width,
        pts: [Math.round(p.x), Math.round(p.y)],
      }
      gesture.current = { kind: 'draw', pointerId: e.pointerId, stroke }
      setDraft(stroke)
    } else if (tool === 'eraser') {
      const g = { kind: 'erase' as const, pointerId: e.pointerId, recorded: false, x: p.x, y: p.y }
      gesture.current = g
      eraseAt(p.x, p.y, g)
    } else {
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && (el.dataset.handle || el.dataset.item)) as HTMLElement | undefined
      const hid = hit?.dataset.handle || hit?.dataset.item
      const it = hid ? items.find((i) => i.id === hid) : undefined
      if (!it || it.t === 'stroke') {
        setSelected(null)
        return
      }
      setSelected(it.id)
      remember()
      gesture.current = hit?.dataset.handle
        ? { kind: 'resize', pointerId: e.pointerId, id: it.id, startX: p.x, start: it }
        : { kind: 'drag', pointerId: e.pointerId, id: it.id, dx: p.x - it.x, dy: p.y - it.y }
    }
  }

  const onMove = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    const p = toBoard(e)
    if (g.kind === 'draw') {
      const pts = g.stroke.pts
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      if (Math.hypot(x - pts[pts.length - 2], y - pts[pts.length - 1]) < 3) return
      g.stroke = { ...g.stroke, pts: [...pts, x, y] }
      setDraft(g.stroke)
    } else if (g.kind === 'erase') eraseAt(p.x, p.y, g)
    else if (g.kind === 'drag') {
      const x = Math.round(Math.max(-200, Math.min(BOARD_W - 60, p.x - g.dx)))
      const y = Math.round(Math.max(0, Math.min(BOARD_H - 60, p.y - g.dy)))
      setItems((list) => list.map((i) => (i.id === g.id && i.t !== 'stroke' ? { ...i, x, y } : i)), false)
    } else {
      const s = g.start
      if (s.t === 'stroke') return
      const w = Math.round(Math.max(60, Math.min(BOARD_W * 1.2, s.w + (p.x - g.startX))))
      const r = w / s.w
      const resized: BoardItem = s.t === 'image' ? { ...s, w, h: Math.round(s.h * r) } : { ...s, w, size: Math.max(16, Math.round(s.size * r)) }
      setItems((list) => list.map((i) => (i.id === g.id ? resized : i)), false)
    }
  }

  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (g.kind === 'draw') {
      setDraft(null)
      if (e.type !== 'pointercancel') setItems((list) => [...list, g.stroke])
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

  const exit = () => {
    save()
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1)
    else navigate('/')
  }

  const sel = items.find((i) => i.id === selected && i.t !== 'stroke')
  const pickTool = (t: Tool) => {
    setTool(t)
    if (t !== 'move') setSelected(null)
  }
  const pickColor = (c: string) => {
    setColor(c)
    if (sel && sel.t === 'text') setItems((list) => list.map((i) => (i.id === sel.id ? { ...sel, color: c } : i)))
    if (tool !== 'pen' && !sel) setTool('pen')
  }

  const phrases = profile.boardPhrases ?? []
  const strokes = items.filter((i): i is BoardStroke => i.t === 'stroke')

  return (
    <div className="board" dir="rtl">
      <header className="board-top">
        <button type="button" className="board-btn" onClick={exit} aria-label="اخرج من السبورة">
          ✕
        </button>
        <span className="board-title">{name ? `سبورة ${name}` : 'السبورة'}</span>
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
        <button type="button" className="board-btn" onClick={redo} disabled={!stacks.redo} aria-label="إعادة">
          ↷
        </button>
        <button type="button" className="board-btn" onClick={() => setSheet(sheet === 'menu' ? null : 'menu')} aria-label="خيارات الصفحة" aria-expanded={sheet === 'menu'}>
          ⋯
        </button>
        {sheet === 'menu' && (
          <div className="board-menu" role="menu">
            <span className="board-menu-label">خلفية الصفحة</span>
            <div className="board-seg">
              <button type="button" role="menuitemradio" aria-checked={!page.bg} onClick={() => setBg(undefined)}>
                فاضية
              </button>
              <button type="button" role="menuitemradio" aria-checked={page.bg === 'lines'} onClick={() => setBg('lines')}>
                سطور
              </button>
              <button type="button" role="menuitemradio" aria-checked={page.bg === 'grid'} onClick={() => setBg('grid')}>
                مربعات
              </button>
            </div>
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
          aria-label="السبورة"
          role="application"
        >
          <div className={`board-paper${page.bg ? ` bg-${page.bg}` : ''}`} style={{ transform: `scale(${k})` }}>
            {/* Pictures stay under the words, and the pen is above everything. */}
            {[...items.filter((i) => i.t === 'image'), ...items.filter((i) => i.t === 'text' || i.t === 'ayah')].map((it) => (
              <ItemView key={it.id} item={it as Exclude<BoardItem, BoardStroke>} quran={quran} selected={it.id === selected && tool === 'move'} />
            ))}
            <svg className="board-ink" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} aria-hidden="true">
              {[...strokes, ...(draft ? [draft] : [])].map((s) => (
                <path key={s.id} d={strokePath(s.pts)} stroke={s.color} strokeWidth={s.w} className={s.tool === 'hl' ? 'hl' : undefined} />
              ))}
            </svg>
          </div>
        </div>
      </div>

      <footer className="board-bottom">
        <div className="board-options">
          {tool === 'eraser' ? (
            <span className="board-hint">امسح بصباعك على الخط</span>
          ) : tool === 'hl' ? (
            <span className="board-hint">علّم على الكلام بالأصفر</span>
          ) : tool === 'move' && sel ? (
            <>
              {sel.t === 'text' && PEN_COLORS.map((c) => <ColorDot key={c} c={c} on={sel.color === c} pick={pickColor} />)}
              <button type="button" className="board-del" onClick={() => (setItems((list) => list.filter((i) => i.id !== sel.id)), setSelected(null))}>
                🗑 احذف
              </button>
              <span className="board-hint">اسحب للتحريك، والدايرة للتكبير</span>
            </>
          ) : tool === 'move' ? (
            <span className="board-hint">دوس على كلام أو صورة علشان تحركها</span>
          ) : (
            <>
              {PEN_COLORS.map((c) => (
                <ColorDot key={c} c={c} on={color === c} pick={pickColor} />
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
          <ToolBtn icon="🧽" label="ممحاة" on={tool === 'eraser'} onClick={() => pickTool('eraser')} />
          <ToolBtn icon="✋" label="تحريك" on={tool === 'move'} onClick={() => pickTool('move')} />
          <ToolBtn icon="🔤" label="نص" on={sheet === 'text'} onClick={() => setSheet('text')} />
          <ToolBtn icon="📖" label="آية" on={sheet === 'ayah'} onClick={() => setSheet('ayah')} />
          <ToolBtn icon="🖼️" label="صورة" on={false} onClick={() => fileRef.current?.click()} />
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
          phrases={phrases}
          onPick={addText}
          onSavePhrase={(t) => repos.profile.patch({ boardPhrases: [...phrases, t] })}
          onRemovePhrase={(t) => repos.profile.patch({ boardPhrases: phrases.filter((p) => p !== t) })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'ayah' && <AyahSheet quran={quran} onPick={addAyah} onClose={() => setSheet(null)} />}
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

function ColorDot({ c, on, pick }: { c: string; on: boolean; pick: (c: string) => void }) {
  return <button type="button" className={`board-color${on ? ' on' : ''}`} style={{ background: c }} onClick={() => pick(c)} aria-label="لون" aria-pressed={on} />
}

function ItemView({ item, quran, selected }: { item: Exclude<BoardItem, BoardStroke>; quran?: QuranText; selected: boolean }) {
  const handle = selected ? <span className="board-handle" data-handle={item.id} /> : null
  const cls = `board-item${selected ? ' sel' : ''}`
  if (item.t === 'image')
    return (
      <div className={cls} data-item={item.id} style={{ left: item.x, top: item.y, width: item.w, height: item.h }}>
        <img src={item.src} alt="" draggable={false} />
        {handle}
      </div>
    )
  if (item.t === 'ayah') {
    const text = quran ? ayahRangeText(quran, item.s, item.a, item.to) : '…'
    return (
      <div className={`${cls} board-ayah`} data-item={item.id} style={{ left: item.x, top: item.y, width: item.w, fontSize: item.size }}>
        {text}
        <small style={{ fontSize: Math.max(20, item.size * 0.42) }}>{SURAHS[item.s - 1][0]}</small>
        {handle}
      </div>
    )
  }
  return (
    <div
      className={`${cls} board-text${item.bg ? ' pill' : ''}`}
      data-item={item.id}
      style={{ left: item.x, top: item.y, width: item.w, fontSize: item.size, color: item.color, background: item.bg }}
    >
      {item.text}
      {handle}
    </div>
  )
}
