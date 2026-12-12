/**
 * The teaching whiteboard: pages of items in a fixed coordinate space 1000 units wide × 1600, fitted to the screen. Saved per student (or one general board) in users/{uid}/boards/{id}.
 */
import { ayahText, ayahWords, type QuranText } from './mushaf'
import { toArabicDigits } from '../lib/format'

export const BOARD_W = 1000
/** Every board has the same shape (a tall phone page), so it looks the same when opened again. */
export const BOARD_H = 1600

/** `ci` is the pen's place in the look's colours (new lines); `color` a fixed colour (older lines). */
export type BoardStroke = { id: string; t: 'stroke'; tool: 'pen' | 'hl'; color?: string; ci?: number; w: number; /** x0,y0,x1,y1… rounded */ pts: number[] }
export type BoardText = { id: string; t: 'text'; x: number; y: number; w: number; text: string; color?: string; ci?: number; size: number; bg?: string }
/**
 * An ayah (or a few) from the mushaf text. `from`/`until` show only some of its words (by their place,
 * without the opening basmala), and `marks` colours chosen words, as in a ready lesson.
 */
export type BoardAyah = {
  id: string
  t: 'ayah'
  x: number
  y: number
  w: number
  s: number
  a: number
  /** last ayah of a range */
  to?: number
  from?: number
  until?: number
  marks?: { w: number; c: string }[]
  size: number
}
export type BoardImage = { id: string; t: 'image'; x: number; y: number; w: number; h: number; src: string }
/** An arrow, box, circle or straight line, drawn from one corner (x1, y1) to the other. */
export type BoardShape = { id: string; t: 'shape'; kind: ShapeKind; x1: number; y1: number; x2: number; y2: number; ci: number; w: number }
export type ShapeKind = 'arrow' | 'rect' | 'ellipse' | 'line'
export type BoardItem = BoardStroke | BoardShape | BoardText | BoardAyah | BoardImage | BoardSlot
/** What is drawn in ink (erased by the eraser) and what is placed (moved by hand). */
export type BoardInk = BoardStroke | BoardShape
/**
 * An empty place in a template, waiting to be filled: tapping it opens the right picker (text, ayah or
 * picture), and what is picked takes its place and its width.
 */
export type BoardSlot = { id: string; t: 'slot'; kind: SlotKind; x: number; y: number; w: number; h: number; hint: string; /** text size of what fills it */ size: number }
export type SlotKind = 'text' | 'ayah' | 'image'
export type BoardPlaced = BoardText | BoardAyah | BoardImage | BoardSlot
export const isInk = (i: BoardItem): i is BoardInk => i.t === 'stroke' || i.t === 'shape'
export type BoardPage = { items: BoardItem[]; bg?: 'lines' | 'grid' }

export type Board = { id: string; pages: BoardPage[]; /** BOARD_THEMES id */ theme?: string; updatedAt: number }
export type BoardInput = Omit<Board, 'id'>

/** Ready words besides the tajweed notes; the teacher adds their own. */
export const DEFAULT_PHRASES = ['أحسنت', 'ركّز هنا', 'راجع ده', 'تمام ✓', 'غلط ✗', 'كمّل']

export const LETTERS = 'ء ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ة ى'.split(' ')

/** Firestore keeps a document under 1 MB: warn before that. */
export const BOARD_MAX_BYTES = 900_000

export const boardSize = (pages: BoardPage[]) => JSON.stringify(pages).length

/** Ayahs a…to as shown on the board, each followed by its number, without the opening basmala. */
export const ayahRangeText = (q: QuranText, s: number, a: number, to = a) =>
  Array.from({ length: to - a + 1 }, (_, i) => `${ayahText(q, s, a + i)} ﴿${toArabicDigits(a + i)}﴾`).join(' ')

/** The words an ayah item shows, each with its mark colour; `whole` when the full ayah (with its number) is shown. */
export function ayahPieces(q: QuranText, it: Pick<BoardAyah, 's' | 'a' | 'from' | 'until' | 'marks'>): { pieces: { text: string; c?: string }[]; whole: boolean } {
  const words = ayahWords(q, it.s, it.a)
  const from = it.from ?? 0
  const until = Math.min(words.length - 1, it.until ?? words.length - 1)
  const pieces = words.slice(from, until + 1).map((w, i) => ({ text: w.text + w.marks, c: it.marks?.find((m) => m.w === from + i)?.c }))
  return { pieces, whole: from === 0 && until === words.length - 1 }
}

let n = 0
export const itemId = () => `${Date.now().toString(36)}${(n++).toString(36)}`

/** The board's id: the student's, or the shared one. */
export const boardIdFor = (studentId?: string | null) => studentId || 'general'

/** The SVG path of a shape; the arrow's head grows with the pen. */
export function shapePath(s: Pick<BoardShape, 'kind' | 'x1' | 'y1' | 'x2' | 'y2' | 'w'>): string {
  const { x1, y1, x2, y2 } = s
  if (s.kind === 'rect') return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`
  if (s.kind === 'ellipse') {
    const rx = Math.abs(x2 - x1) / 2
    const ry = Math.abs(y2 - y1) / 2
    const cx = (x1 + x2) / 2
    const cy = (y1 + y2) / 2
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`
  }
  const line = `M${x1} ${y1}L${x2} ${y2}`
  if (s.kind === 'line') return line
  const a = Math.atan2(y2 - y1, x2 - x1)
  const head = Math.max(34, s.w * 4)
  const wing = (d: number) => `M${x2} ${y2}L${Math.round(x2 - head * Math.cos(a + d))} ${Math.round(y2 - head * Math.sin(a + d))}`
  return `${line}${wing(0.5)}${wing(-0.5)}`
}

/** Points along a shape's outline, so the eraser finds it like a drawn line. */
export function shapeOutline(s: BoardShape): number[] {
  const { x1, y1, x2, y2 } = s
  if (s.kind === 'rect') return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1]
  if (s.kind !== 'ellipse') return [x1, y1, x2, y2]
  const [cx, cy, rx, ry] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2]
  return Array.from({ length: 25 }, (_, i) => [cx + rx * Math.cos((i / 24) * 2 * Math.PI), cy + ry * Math.sin((i / 24) * 2 * Math.PI)]).flat()
}

/** Whether the eraser at (x, y) touches this line or shape. */
export const touchesInk = (it: BoardInk, x: number, y: number, r: number) =>
  nearStroke(it.t === 'stroke' ? it : { id: it.id, t: 'stroke', tool: 'pen', w: it.w, pts: shapeOutline(it) }, x, y, r)

export type Rect = { x: number; y: number; w: number; h: number }

/** The box around a line or shape. */
export function inkBox(it: BoardInk): Rect {
  const p = it.t === 'stroke' ? it.pts : [it.x1, it.y1, it.x2, it.y2]
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i + 1 < p.length; i += 2) {
    x0 = Math.min(x0, p[i])
    x1 = Math.max(x1, p[i])
    y0 = Math.min(y0, p[i + 1])
    y1 = Math.max(y1, p[i + 1])
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Lines and shapes drawn on a picture or an ayah: their middle lies on it. They move and resize with it. */
export function inkOn(r: Rect, ink: BoardInk[]): BoardInk[] {
  return ink.filter((it) => {
    const b = inkBox(it)
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h
  })
}

/** A line or shape moved by (dx, dy) and grown r times around (ox, oy), as its picture was. */
export function fitInk<T extends BoardInk>(it: T, ox: number, oy: number, dx: number, dy: number, r = 1): T {
  const fx = (x: number) => Math.round(ox + dx + (x - ox) * r)
  const fy = (y: number) => Math.round(oy + dy + (y - oy) * r)
  if (it.t === 'stroke') return { ...it, pts: it.pts.map((v, i) => (i % 2 ? fy(v) : fx(v))), w: Math.max(2, Math.round(it.w * r)) }
  return { ...it, x1: fx(it.x1), y1: fy(it.y1), x2: fx(it.x2), y2: fy(it.y2), w: Math.max(2, Math.round(it.w * r)) }
}

/** Distance from a point to a stroke (its nearest segment), to erase by touching it. */
export function nearStroke(s: BoardStroke, x: number, y: number, r: number): boolean {
  const p = s.pts
  if (p.length === 2) return Math.hypot(p[0] - x, p[1] - y) <= r + s.w / 2
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [x1, y1, x2, y2] = [p[i], p[i + 1], p[i + 2], p[i + 3]]
    const dx = x2 - x1
    const dy = y2 - y1
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len)) : 0
    if (Math.hypot(x1 + t * dx - x, y1 + t * dy - y) <= r + s.w / 2) return true
  }
  return false
}

/** A smooth SVG path through the points (quadratic curves between midpoints). */
export function strokePath(pts: number[]): string {
  if (pts.length < 2) return ''
  if (pts.length === 2) return `M${pts[0]} ${pts[1]}l0.1 0`
  let d = `M${pts[0]} ${pts[1]}`
  for (let i = 2; i + 3 < pts.length; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2
    const my = (pts[i + 1] + pts[i + 3]) / 2
    d += `Q${pts[i]} ${pts[i + 1]} ${mx} ${my}`
  }
  return `${d}L${pts[pts.length - 2]} ${pts[pts.length - 1]}`
}
