/** What every lesson picture shares: its input, the two colour moods, drawing helpers and rendering to PNG. */
import '@fontsource/amiri-quran/arabic-400.css'
import type { Mistake } from '../../domain/notes'
import { toArabicDigits } from '../format'

/** Playful: bright colours and stickers for young students. Calm: quieter colours for older ones. */
export type Tone = 'playful' | 'calm'

export type CardInput = {
  name: string
  dateText: string
  mistakes: Mistake[]
  reviewSurahs: number[]
  tone: Tone
  /** The text of a marked word. */
  wordOf?: (s: number, a: number, w: number) => string | undefined
  /** The words of a whole ayah, for the mushaf design. */
  ayahOf?: (s: number, a: number) => string[]
  /** The change since the last lesson, e.g. «الحصة اللي فاتت ٦ مواضع، النهارده ٣…». */
  compare?: string
  /** From the teacher's own design: heading and closing line (names already filled in), main colour, stickers. */
  title?: string
  closing?: string
  color?: string
  stickers?: boolean
  /** The photo design: the loaded background, where the writing sits, and a panel behind it. */
  image?: HTMLImageElement
  place?: 'top' | 'middle' | 'bottom'
  panel?: boolean
}

export type Palette = {
  paper: string
  ink: string
  muted: string
  mark: string
  good: string
  highlight: string
  gold: string
  sticker: string
  tapes: string[]
  stickers: boolean
}

export const PALETTES: Record<Tone, Palette> = {
  playful: {
    paper: '#fffaf0',
    ink: '#23305a',
    muted: '#6b6f86',
    mark: '#e0524d',
    good: '#1f9a6a',
    highlight: 'rgba(255, 230, 80, 0.6)',
    gold: '#f2b632',
    sticker: '#ffd34d',
    tapes: ['rgba(255, 196, 92, 0.55)', 'rgba(120, 200, 180, 0.55)', 'rgba(240, 140, 170, 0.5)', 'rgba(130, 170, 240, 0.5)'],
    stickers: true,
  },
  calm: {
    paper: '#fbfaf6',
    ink: '#1f2a44',
    muted: '#5d6475',
    mark: '#b5483f',
    good: '#2f6f62',
    highlight: 'rgba(214, 180, 90, 0.32)',
    gold: '#b8954a',
    sticker: '#e9dcc0',
    tapes: ['rgba(47, 111, 98, 0.16)', 'rgba(184, 149, 74, 0.22)'],
    stickers: false,
  },
}

/** The colours for this picture: the mood's, with the design's own colour and sticker choice on top. */
export function paletteFor(input: CardInput): Palette {
  const P = PALETTES[input.tone]
  return { ...P, ...(input.color ? { mark: input.color, gold: input.color } : {}), stickers: input.stickers ?? P.stickers }
}

export const W = 1080
export const UI = "'Cairo', 'Segoe UI', sans-serif"
export const QURAN = "'Amiri Quran', 'Amiri', serif"

export const places = (n: number) => (n === 1 ? 'موضع واحد' : n === 2 ? 'موضعين' : `${toArabicDigits(n)} ${n <= 10 ? 'مواضع' : 'موضعًا'}`)

/** Without emoji in the calm mood. */
export const plain = (text: string, tone: Tone) => (tone === 'calm' ? text.replace(/\s*\p{Extended_Pictographic}️?/gu, '').trim() : text)

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}

/** A loose hand-drawn ring around a word. */
export function ring(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 64; i++) {
    const t = (i / 60) * Math.PI * 2 - 0.4
    const wobble = 1 + Math.sin(t * 3) * 0.03
    const x = cx + Math.cos(t) * rx * wobble
    const y = cy + Math.sin(t) * ry * wobble
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.restore()
}

export function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r
    const t = (i / 10) * Math.PI * 2 - Math.PI / 2
    ctx.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function centered(ctx: CanvasRenderingContext2D, text: string, y: number, font: string, color: string) {
  ctx.save()
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.fillText(text, W / 2, y)
  ctx.restore()
}

/** Draws the page twice: once to measure its height, once to paint it. */
export type Layout = (ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number) => number

export async function render(layout: Layout, input: CardInput, minHeight = 900): Promise<Blob | null> {
  await Promise.all([`800 40px ${UI}`, `600 30px ${UI}`, `64px ${QURAN}`].map((f) => document.fonts?.load(f).catch(() => undefined)))
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  canvas.width = W
  canvas.height = 10
  const prep = () => {
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'alphabetic'
  }
  prep()
  const height = Math.max(minHeight, Math.ceil(layout(ctx, input, false, 0)))
  canvas.height = height
  prep()
  layout(ctx, input, true, height)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}
