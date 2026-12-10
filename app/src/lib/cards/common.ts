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
  /** What to say about today, by the number of mistakes («أحسنت، بارك الله فيك»…). */
  compare?: string
  /** «sad»: many mistakes, the line turns red and a sad face sits above it. */
  mood?: Mood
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

/** How the lesson went, by the number of mistakes: what the picture says, and its mood. */
export type Mood = 'perfect' | 'good' | 'ok' | 'sad'

/** The teacher's words for each mood (settings), with defaults. */
export type Verdicts = {
  perfect: string
  good: string
  ok: string
  sad: string
  /** Up to this many mistakes is «good»; one more is «ok»; more is «sad». */ goodMax: number
  sadFace: boolean
}

export const DEFAULT_VERDICTS: Verdicts = {
  perfect: 'اللهم بارك، مفيش ولا غلطة النهارده',
  good: 'أحسنت، بارك الله فيك',
  ok: 'أحسنت، بس فيه أحسن من كده',
  sad: 'ركّز على المواضع دي، ومحتاجين تركيز أكتر من كده',
  goodMax: 2,
  sadFace: true,
}

export function verdictFor(mistakes: number, v: Partial<Verdicts> = {}): { mood: Mood; text: string } {
  const all = { ...DEFAULT_VERDICTS, ...v }
  const mood: Mood = mistakes === 0 ? 'perfect' : mistakes <= all.goodMax ? 'good' : mistakes === all.goodMax + 1 ? 'ok' : 'sad'
  return { mood, text: all[mood].trim() || DEFAULT_VERDICTS[mood] }
}

/** A round cartoon face: sad with a tear (a lesson with many mistakes), or a big happy grin. */
export function face(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, mood: 'sad' | 'happy') {
  ctx.save()
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r)
  g.addColorStop(0, mood === 'sad' ? '#ffe68a' : '#fff07a')
  g.addColorStop(1, mood === 'sad' ? '#f2b632' : '#ffc21a')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160, 100, 0, 0.45)'
  ctx.lineWidth = r * 0.05
  ctx.stroke()
  ctx.fillStyle = '#4a3410'
  ctx.strokeStyle = '#4a3410'
  ctx.lineCap = 'round'
  ctx.lineWidth = r * 0.08
  if (mood === 'sad') {
    // Brows sloping up in the middle, small eyes, a frown and a tear.
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(cx + s * r * 0.55, cy - r * 0.38)
      ctx.lineTo(cx + s * r * 0.18, cy - r * 0.5)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(cx + s * r * 0.35, cy - r * 0.15, r * 0.09, r * 0.13, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(cx, cy + r * 0.62, r * 0.36, Math.PI * 1.2, Math.PI * 1.8)
    ctx.stroke()
    ctx.fillStyle = '#5ab4f0'
    ctx.beginPath()
    ctx.moveTo(cx + r * 0.38, cy)
    ctx.quadraticCurveTo(cx + r * 0.52, cy + r * 0.28, cx + r * 0.38, cy + r * 0.36)
    ctx.quadraticCurveTo(cx + r * 0.24, cy + r * 0.28, cx + r * 0.38, cy)
    ctx.fill()
  } else {
    // Closed happy eyes, rosy cheeks and a wide open smile.
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(cx + s * r * 0.35, cy - r * 0.12, r * 0.14, Math.PI * 1.1, Math.PI * 1.9)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255, 120, 120, 0.45)'
      ctx.beginPath()
      ctx.ellipse(cx + s * r * 0.58, cy + r * 0.18, r * 0.14, r * 0.09, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#7a2a1a'
    ctx.beginPath()
    ctx.arc(cx, cy + r * 0.15, r * 0.45, 0.1, Math.PI - 0.1)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ff7a7a'
    ctx.beginPath()
    ctx.ellipse(cx, cy + r * 0.47, r * 0.2, r * 0.1, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
