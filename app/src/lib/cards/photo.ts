/**
 * The teacher's own picture as the background (made in Canva, a photo, anything), with the mistakes
 * written on it at the top, middle or bottom, on a light panel so they read on any picture.
 */
import { noteText } from '../../domain/tajweed'
import { phraseOf, sortMistakes } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { drawMark, fitFont, markHeight, noteLine, paletteFor, QURAN, UI, W, places, plain, reviewLines, wrap, type CardInput } from './common'

const MARGIN = 60
const INNER = 50

/** Draws (or measures) the writing inside a box starting at `top`; returns its height. */
function writing(ctx: CanvasRenderingContext2D, input: CardInput, top: number, paint: boolean): number {
  const { name, dateText, wordOf, tone, compare } = input
  const P = paletteFor(input)
  const t = (x: string) => plain(x, tone)
  const R = W - MARGIN - INNER
  const L = MARGIN + INNER
  const mid = W / 2
  const mistakes = sortMistakes(input.mistakes)
  if (paint) drawMark(ctx, input, mid, top + INNER - 20)
  let y = top + INNER + 50 + markHeight(input)

  const center = (text: string, font: string, color: string) => {
    if (!paint) return
    ctx.save()
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.fillText(text, mid, y)
    ctx.restore()
  }

  center(input.title || `مراجعة ${name}`, `800 56px ${UI}`, P.ink)
  y += 48
  center(dateText, `600 28px ${UI}`, P.muted)
  y += 60
  if (compare) {
    ctx.font = `800 32px ${UI}`
    for (const line of wrap(ctx, t(compare), R - L)) {
      center(line, `800 32px ${UI}`, input.mood === 'sad' ? P.mark : P.good)
      y += 46
    }
    y += 10
  }
  if (mistakes.length) {
    center(`نركّز على ${places(mistakes.length)}`, `800 36px ${UI}`, P.mark)
    y += 70
  }

  for (const m of mistakes) {
    const word = phraseOf(m, wordOf)
    if (paint) {
      ctx.font = `700 26px ${UI}`
      ctx.fillStyle = P.muted
      ctx.textAlign = 'right'
      ctx.fillText(`${surahName(m.s)} · آية ${toArabicDigits(m.a)}`, R, y)
      if (word) {
        ctx.font = fitFont(ctx, word, (R - L) * 0.6, 54, (px) => `${px}px ${QURAN}`)
        ctx.textAlign = 'left'
        const w = ctx.measureText(word).width
        ctx.fillStyle = P.highlight
        ctx.fillRect(L - 8, y - 42, w + 16, 40)
        ctx.fillStyle = P.ink
        ctx.fillText(word, L, y + 2)
        ctx.fillStyle = P.mark
        ctx.fillRect(L - 4, y + 16, w + 8, 4)
        ctx.textAlign = 'right'
      }
    }
    y += 64
    const fix = noteLine(input, m, noteText(m))
    if (fix) {
      ctx.font = `700 26px ${UI}`
      for (const line of wrap(ctx, fix, R - L)) {
        if (paint) {
          ctx.fillStyle = P.good
          ctx.textAlign = 'right'
          ctx.fillText(line, R, y - 14)
        }
        y += 38
      }
    }
    y += 12
  }

  for (const line of reviewLines(input)) {
    center(
      line,
      fitFont(ctx, line, R - L, 32, (px) => `800 ${px}px ${UI}`),
      P.mark,
    )
    y += 56
  }

  y += 20
  center(input.closing || `بارك الله فيك يا ${name}`, `800 34px ${UI}`, P.ink)
  return y + INNER - top
}

export function photoCard(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const img = input.image
  const imgH = img ? Math.round((W * img.naturalHeight) / img.naturalWidth) : 1350
  const boxH = writing(ctx, input, 0, false)
  const total = Math.max(imgH, boxH + MARGIN * 2)
  if (!paint) return total

  // The picture covers the whole page, centred.
  if (img) {
    const scale = Math.max(W / img.naturalWidth, height / img.naturalHeight)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    ctx.drawImage(img, (W - w) / 2, (height - h) / 2, w, h)
  } else {
    ctx.fillStyle = PALETTE_FALLBACK
    ctx.fillRect(0, 0, W, height)
  }

  const place = input.place ?? 'middle'
  const top = place === 'top' ? MARGIN : place === 'bottom' ? height - boxH - MARGIN : (height - boxH) / 2
  if (input.panel ?? true) {
    ctx.save()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)'
    ctx.shadowBlur = 24
    ctx.beginPath()
    ctx.roundRect(MARGIN, top, W - MARGIN * 2, boxH, 32)
    ctx.fill()
    ctx.restore()
  }
  writing(ctx, input, top, true)
  return total
}

const PALETTE_FALLBACK = '#f4efe3'
