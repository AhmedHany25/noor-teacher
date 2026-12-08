/**
 * The lesson's mistakes drawn as a page from a child's notebook, to send to the student as a picture:
 * lined paper, a sticker with the number of places, each surah with its words highlighted and circled,
 * the right reading in green, and a stamp for a whole surah to review.
 */
import '@fontsource/amiri-quran/arabic-400.css'
import { sortMistakes, type Mistake, type MistakeType } from '../domain/notes'
import { surahName } from '../domain/quran'
import { toArabicDigits } from './format'

export type CardInput = {
  name: string
  dateText: string
  mistakes: Mistake[]
  reviewSurahs: number[]
  wordOf?: (s: number, a: number, w: number) => string | undefined
}

const W = 1080
const PAD = 70
const RIGHT = W - 130 // text starts left of the red margin line (Arabic notebook: margin on the right)
const LINE = 66
const INK = '#23305a'
const TYPE_COLOR: Record<MistakeType, string> = { hifz: '#e0524d', tajweed: '#f0a030', pronunciation: '#8a68d6' }
const TAPES = ['rgba(255, 196, 92, 0.55)', 'rgba(120, 200, 180, 0.55)', 'rgba(240, 140, 170, 0.5)', 'rgba(130, 170, 240, 0.5)']
const UI = "'Cairo', 'Segoe UI', sans-serif"
const QURAN = "'Amiri Quran', 'Amiri', serif"

const placesText = (n: number) => (n === 1 ? 'موضع واحد' : n === 2 ? 'موضعين' : `${toArabicDigits(n)} ${n <= 10 ? 'مواضع' : 'موضعًا'}`)

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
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
function ring(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string) {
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

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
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

/** Lays out (and, when `paint`, draws) the page; returns its height. */
function layout(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, reviewSurahs, wordOf } = input
  const mistakes = sortMistakes(input.mistakes)
  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'

  if (paint) {
    // Paper, lines, margin and binder holes.
    ctx.fillStyle = '#fffaf0'
    ctx.fillRect(0, 0, W, height)
    ctx.strokeStyle = 'rgba(90, 140, 220, 0.28)'
    ctx.lineWidth = 2
    for (let y = 250; y < height - 20; y += LINE) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(225, 80, 80, 0.55)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(W - 105, 0)
    ctx.lineTo(W - 105, height)
    ctx.stroke()
    ctx.fillStyle = '#e9e1cf'
    for (let y = 120; y < height - 60; y += 180) {
      ctx.beginPath()
      ctx.arc(W - 52, y, 17, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Title and date.
  let y = 120
  if (paint) {
    ctx.fillStyle = INK
    ctx.font = `800 60px ${UI}`
    ctx.fillText(`مفكرة ${name}`, RIGHT, y)
    ctx.font = `600 32px ${UI}`
    ctx.fillStyle = '#6b6f86'
    ctx.fillText(dateText, RIGHT, y + 56)
  }

  // The sticker with the number of places.
  if (paint && mistakes.length) {
    ctx.save()
    ctx.translate(PAD + 105, 125)
    ctx.rotate(-0.12)
    ctx.fillStyle = '#ffd34d'
    ctx.beginPath()
    ctx.arc(0, 0, 100, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 8
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.font = `800 64px ${UI}`
    ctx.fillText(toArabicDigits(mistakes.length), 0, 14)
    ctx.font = `700 26px ${UI}`
    ctx.fillText(mistakes.length === 1 ? 'موضع' : mistakes.length === 2 ? 'موضعين' : 'مواضع', 0, 52)
    ctx.restore()
    ctx.textAlign = 'right'
  }

  y = 250 + LINE
  if (mistakes.length) {
    if (paint) {
      ctx.fillStyle = INK
      ctx.font = `700 36px ${UI}`
      ctx.fillText(`ركّز على ${placesText(mistakes.length)} ✏️`, RIGHT, y - 16)
    }
    y += LINE
  }

  let surah = 0
  let tape = 0
  let n = 0
  for (const m of mistakes) {
    if (m.s !== surah) {
      surah = m.s
      y += 40
      if (paint) {
        ctx.font = `800 40px ${UI}`
        const label = `سورة ${surahName(m.s)}`
        const w = ctx.measureText(label).width
        ctx.save()
        ctx.translate(RIGHT - w / 2 - 6, y - 30)
        ctx.rotate(tape % 2 ? 0.02 : -0.02)
        ctx.fillStyle = TAPES[tape % TAPES.length]
        ctx.fillRect(-w / 2 - 20, -30, w + 40, 58)
        ctx.restore()
        ctx.fillStyle = INK
        ctx.fillText(label, RIGHT, y - 16)
      }
      tape++
      y += LINE
    }

    n++
    const color = TYPE_COLOR[m.type]
    const word = m.w !== undefined ? wordOf?.(m.s, m.a, m.w) : undefined
    const rowY = y + 30
    if (paint) {
      // Number bubble, then «آية ٥», then the word highlighted and circled.
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(RIGHT - 26, rowY - 16, 26, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.font = `800 28px ${UI}`
      ctx.fillText(toArabicDigits(n), RIGHT - 26, rowY - 6)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#6b6f86'
      ctx.font = `700 30px ${UI}`
      const ayah = `آية ${toArabicDigits(m.a)}`
      ctx.fillText(ayah, RIGHT - 70, rowY)
      if (word) {
        const x = RIGHT - 70 - ctx.measureText(ayah).width - 40
        ctx.font = `64px ${QURAN}`
        const ww = ctx.measureText(word).width
        ctx.fillStyle = 'rgba(255, 230, 80, 0.6)'
        ctx.fillRect(x - ww - 12, rowY - 44, ww + 24, 44)
        ctx.fillStyle = INK
        ctx.fillText(word, x, rowY + 4)
        ring(ctx, x - ww / 2, rowY - 18, ww / 2 + 30, 50, color)
      }
    }
    y += LINE * 1.6
    const fix = m.note?.trim()
    if (fix) {
      ctx.font = `700 30px ${UI}`
      for (const line of wrap(ctx, `📝 ملاحظة: ${fix}`, RIGHT - PAD - 70)) {
        if (paint) {
          ctx.fillStyle = '#1f9a6a'
          ctx.fillText(line, RIGHT - 70, y - 14)
        }
        y += LINE * 0.8
      }
    }
  }

  // Whole surahs to review, as rubber stamps.
  for (const s of reviewSurahs) {
    y += 30
    if (paint) {
      ctx.font = `800 38px ${UI}`
      const label = `🔁 سورة ${surahName(s)} كلها تحتاج مراجعة`
      const w = ctx.measureText(label).width
      ctx.save()
      ctx.translate(W / 2, y + 10)
      ctx.rotate(-0.04)
      ctx.strokeStyle = '#d0473f'
      ctx.lineWidth = 5
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.roundRect(-w / 2 - 34, -50, w + 68, 92, 18)
      ctx.stroke()
      ctx.fillStyle = '#d0473f'
      ctx.textAlign = 'center'
      ctx.fillText(label, 0, 12)
      ctx.restore()
      ctx.textAlign = 'right'
    }
    y += 120
  }

  // Kind words and stars at the bottom.
  y += 50
  if (paint) {
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.font = `800 40px ${UI}`
    ctx.fillText(`بارك الله فيك يا ${name} 🌟`, W / 2, y)
    ctx.font = `600 30px ${UI}`
    ctx.fillStyle = '#6b6f86'
    ctx.fillText('راجع المواضع دي، وفي الحصة الجاية هتبقى أحسن بإذن الله', W / 2, y + 52)
    ctx.textAlign = 'right'
    star(ctx, PAD + 30, y - 10, 30, '#ffd34d')
    star(ctx, W - 140, y - 20, 22, '#ff9fb8')
    star(ctx, PAD + 20, y + 75, 18, '#8fd3c1')
  }
  return y + 120
}

/** Draws the card and returns it as a PNG, or null where the browser cannot draw. */
export async function mistakeCard(input: CardInput): Promise<Blob | null> {
  await Promise.all([`800 40px ${UI}`, `600 30px ${UI}`, `64px ${QURAN}`].map((f) => document.fonts?.load(f).catch(() => undefined)))
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  canvas.width = W
  canvas.height = 10
  const height = Math.max(900, layout(ctx, input, false, 0))
  canvas.height = height
  layout(ctx, input, true, height)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}
