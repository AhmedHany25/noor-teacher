/**
 * The notebook design: a page from a child's notebook with lined paper, a sticker with the number of
 * places, each surah on a strip of tape, the words highlighted and circled, and notes in green.
 */
import { noteText } from '../../domain/tajweed'
import { phraseOf, sortMistakes } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { drawMark, markHeight, noteLine, paletteFor, W, UI, QURAN, fitFont, places, plain, reviewLines, ring, star, wrap, type CardInput } from './common'

const PAD = 70
const RIGHT = W - 130 // text starts left of the red margin line (Arabic notebook: margin on the right)
const LINE = 66

/** Lays out (and, when `paint`, draws) the page; returns its height. */
export function notebook(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, wordOf, tone, compare } = input
  const P = paletteFor(input)
  const INK = P.ink
  const t = (x: string) => plain(x, tone)
  const mistakes = sortMistakes(input.mistakes)
  // The emoji row takes two lines of the paper, so the writing stays on the lines.
  const top = markHeight(input) ? LINE * 2 : 0

  if (paint) {
    // Paper, lines, margin and binder holes.
    ctx.fillStyle = P.paper
    ctx.fillRect(0, 0, W, height)
    ctx.strokeStyle = 'rgba(90, 140, 220, 0.28)'
    ctx.lineWidth = 2
    for (let y = 250 + top; y < height - 20; y += LINE) {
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

  if (paint) drawMark(ctx, { ...input }, W / 2 - 40, 10)
  ctx.translate(0, top)

  // Title and date.
  let y = 120
  if (paint) {
    ctx.fillStyle = INK
    ctx.font = `800 60px ${UI}`
    ctx.fillText(input.title || `مفكرة ${name}`, RIGHT, y)
    ctx.font = `600 32px ${UI}`
    ctx.fillStyle = P.muted
    ctx.fillText(dateText, RIGHT, y + 56)
  }

  // The sticker with the number of places.
  const sad = input.mood === 'sad'
  if (paint && mistakes.length) {
    ctx.save()
    ctx.translate(PAD + 105, 125)
    ctx.rotate(-0.12)
    ctx.fillStyle = P.sticker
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
      ctx.fillText(t(`ركّز على ${places(mistakes.length)} ✏️`), RIGHT, y - 16)
    }
    y += LINE
    if (compare) {
      ctx.font = `700 30px ${UI}`
      for (const line of wrap(ctx, t(compare), RIGHT - PAD)) {
        if (paint) {
          ctx.fillStyle = sad ? P.mark : P.good
          ctx.fillText(line, RIGHT, y - 20)
        }
        y += LINE * 0.8
      }
    }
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
        ctx.fillStyle = P.tapes[tape % P.tapes.length]
        ctx.fillRect(-w / 2 - 20, -30, w + 40, 58)
        ctx.restore()
        ctx.fillStyle = INK
        ctx.fillText(label, RIGHT, y - 16)
      }
      tape++
      y += LINE
    }

    n++
    const color = P.mark
    const word = phraseOf(m, wordOf)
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
      ctx.fillStyle = P.muted
      ctx.font = `700 30px ${UI}`
      const ayah = `آية ${toArabicDigits(m.a)}`
      ctx.fillText(ayah, RIGHT - 70, rowY)
      if (word) {
        const x = RIGHT - 70 - ctx.measureText(ayah).width - 40
        ctx.font = fitFont(ctx, word, x - PAD - 40, 64, (px) => `${px}px ${QURAN}`)
        const ww = ctx.measureText(word).width
        ctx.fillStyle = P.highlight
        ctx.fillRect(x - ww - 12, rowY - 44, ww + 24, 44)
        ctx.fillStyle = INK
        ctx.fillText(word, x, rowY + 4)
        ring(ctx, x - ww / 2, rowY - 18, ww / 2 + 30, 50, color)
      }
    }
    y += LINE * 1.6
    const fix = noteLine(input, m, noteText(m))
    if (fix) {
      ctx.font = `700 30px ${UI}`
      for (const line of wrap(ctx, fix, RIGHT - PAD - 70)) {
        if (paint) {
          ctx.fillStyle = P.good
          ctx.fillText(line, RIGHT - 70, y - 14)
        }
        y += LINE * 0.8
      }
    }
  }

  // Whole surahs and passages to review, as rubber stamps.
  for (const label of reviewLines(input)) {
    y += 30
    if (paint) {
      ctx.font = fitFont(ctx, label, W - 200, 38, (px) => `800 ${px}px ${UI}`)
      const w = ctx.measureText(label).width
      ctx.save()
      ctx.translate(W / 2, y + 10)
      ctx.rotate(-0.04)
      ctx.strokeStyle = P.mark
      ctx.lineWidth = 5
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.roundRect(-w / 2 - 34, -50, w + 68, 92, 18)
      ctx.stroke()
      ctx.fillStyle = P.mark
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
    ctx.fillText(input.closing || t(`بارك الله فيك يا ${name} 🌟`), W / 2, y)
    ctx.font = `600 30px ${UI}`
    ctx.fillStyle = P.muted
    ctx.fillText(sad ? 'راجعها كويس، وفي الحصة الجاية هتبقى أحسن بإذن الله 💪' : 'راجع المواضع دي، وفي الحصة الجاية هتبقى أحسن بإذن الله', W / 2, y + 52)
    ctx.textAlign = 'right'
    if (P.stickers) star(ctx, PAD + 30, y - 10, 30, '#ffd34d')
    if (P.stickers) star(ctx, W - 140, y - 20, 22, '#ff9fb8')
    if (P.stickers) star(ctx, PAD + 20, y + 75, 18, '#8fd3c1')
  }
  return y + 120 + top
}
