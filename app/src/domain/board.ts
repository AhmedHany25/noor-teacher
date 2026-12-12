/**
 * The teaching whiteboard: pages of items in a fixed coordinate space 1000 units wide × 1600, fitted to the screen. Saved per student (or one general board) in users/{uid}/boards/{id}.
 */
import { ayahText, type QuranText } from './mushaf'
import { toArabicDigits } from '../lib/format'

export const BOARD_W = 1000
/** Every board has the same shape (a tall phone page), so it looks the same when opened again. */
export const BOARD_H = 1600

export type BoardStroke = { id: string; t: 'stroke'; tool: 'pen' | 'hl'; color: string; w: number; /** x0,y0,x1,y1… rounded */ pts: number[] }
export type BoardText = { id: string; t: 'text'; x: number; y: number; w: number; text: string; color: string; size: number; bg?: string }
export type BoardAyah = { id: string; t: 'ayah'; x: number; y: number; w: number; s: number; a: number; /** last ayah of a range */ to?: number; size: number }
export type BoardImage = { id: string; t: 'image'; x: number; y: number; w: number; h: number; src: string }
export type BoardItem = BoardStroke | BoardText | BoardAyah | BoardImage
export type BoardPage = { items: BoardItem[]; bg?: 'lines' | 'grid' }

export type Board = { id: string; pages: BoardPage[]; updatedAt: number }
export type BoardInput = Omit<Board, 'id'>

export const PEN_COLORS = ['#1f2937', '#e5484d', '#2563eb', '#1f9d55'] as const
export const HL_COLOR = 'rgba(250, 204, 21, 0.45)'

/** Ready words besides the tajweed notes; the teacher adds their own. */
export const DEFAULT_PHRASES = ['أحسنت', 'ركّز هنا', 'راجع ده', 'تمام ✓', 'غلط ✗', 'كمّل']

export const LETTERS = 'ء ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ة ى'.split(' ')

/** Firestore keeps a document under 1 MB: warn before that. */
export const BOARD_MAX_BYTES = 900_000

export const boardSize = (pages: BoardPage[]) => JSON.stringify(pages).length

/** Ayahs a…to as shown on the board, each followed by its number, without the opening basmala. */
export const ayahRangeText = (q: QuranText, s: number, a: number, to = a) =>
  Array.from({ length: to - a + 1 }, (_, i) => `${ayahText(q, s, a + i)} ﴿${toArabicDigits(a + i)}﴾`).join(' ')

let n = 0
export const itemId = () => `${Date.now().toString(36)}${(n++).toString(36)}`

/** The board's id: the student's, or the shared one. */
export const boardIdFor = (studentId?: string | null) => studentId || 'general'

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
