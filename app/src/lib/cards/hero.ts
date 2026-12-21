/**
 * «مفكرة البطل»: a purple spiral notebook with a cheering child holding a gold, silver or bronze medal and
 * cup on the right, and the lesson written on the lined paper beside him, like a page of his notebook.
 */
import { noteText } from '../../domain/tajweed'
import { phraseOf, sortMistakes } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { drawMark, fitFont, markHeight, noteLine, paletteFor, places, plain, QURAN, reviewLines, ring, star, UI, W, wrap, type CardInput } from './common'

export type Medal = 'gold' | 'silver' | 'bronze'

/** The lined paper inside the picture, as parts of its width and height (the child takes the rest). */
const AREA = { left: 0.075, right: 0.715, top: 0.135, bottom: 0.87 }
const IMG_W = 1199
const IMG_H = 1312
const BASE_H = Math.round((W * IMG_H) / IMG_W)

/** Writes (or measures) the page from `top`; returns where it ends. */
function writing(ctx: CanvasRenderingContext2D, input: CardInput, top: number, paint: boolean): number {
  const { name, dateText, wordOf, tone, compare } = input
  const P = paletteFor(input)
  const t = (x: string) => plain(x, tone)
  const R = Math.round(W * AREA.right)
  const L = Math.round(W * AREA.left)
  const mistakes = sortMistakes(input.mistakes)
  const text = (s: string, x: number, yy: number, font: string, color: string, align: CanvasTextAlign = 'right') => {
    if (!paint) return
    ctx.save()
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(s, x, yy)
    ctx.restore()
  }
  if (paint) drawMark(ctx, input, (L + R) / 2, top - 30)
  let y = top + 60 + markHeight(input)

  text(input.title || `مفكرة ${name}`, R, y, `800 58px ${UI}`, P.ink)
  y += 50
  text(dateText, R, y, `600 28px ${UI}`, P.muted)
  y += 64
  if (compare) {
    ctx.font = `800 32px ${UI}`
    for (const line of wrap(ctx, t(compare), R - L)) {
      text(line, R, y, `800 32px ${UI}`, input.mood === 'sad' ? P.mark : P.good)
      y += 46
    }
    y += 10
  }
  if (mistakes.length) {
    text(t(`ركّز على ${places(mistakes.length)} ✏️`), R, y, `800 36px ${UI}`, P.ink)
    y += 70
  } else {
    // Nothing to fix: a big «ممتاز» and stars fill the page.
    const mid = (L + R) / 2
    y += 90
    text(t('ممتاز 🏆'), mid, y, `900 120px ${UI}`, '#e0524d', 'center')
    y += 110
    text(`يا بطل يا ${name}`, mid, y, `800 54px ${UI}`, P.ink, 'center')
    y += 80
    if (paint) for (let i = 0; i < 5; i++) star(ctx, mid - 160 + i * 80, y, i === 2 ? 36 : 26, '#ffc21a')
    y += 90
  }

  let surah = 0
  mistakes.forEach((m, i) => {
    if (m.s !== surah) {
      surah = m.s
      if (paint) {
        ctx.save()
        ctx.font = `800 34px ${UI}`
        const label = `سورة ${surahName(m.s)}`
        const w = ctx.measureText(label).width
        ctx.fillStyle = 'rgba(255, 214, 110, 0.6)'
        ctx.fillRect(R - w - 24, y - 40, w + 30, 54)
        ctx.fillStyle = P.ink
        ctx.textAlign = 'right'
        ctx.fillText(label, R - 8, y)
        ctx.restore()
      }
      y += 80
    }
    // Number, ayah, then the word circled.
    if (paint) {
      ctx.save()
      ctx.fillStyle = P.mark
      ctx.beginPath()
      ctx.arc(R - 24, y - 12, 24, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      text(toArabicDigits(i + 1), R - 24, y - 2, `800 26px ${UI}`, '#fff', 'center')
      text(`آية ${toArabicDigits(m.a)}`, R - 64, y, `700 28px ${UI}`, P.muted)
    }
    const word = phraseOf(m, wordOf)
    if (word && paint) {
      ctx.save()
      const x = R - 190
      ctx.font = fitFont(ctx, word, x - L - 36, 58, (px) => `${px}px ${QURAN}`)
      ctx.textAlign = 'right'
      const ww = ctx.measureText(word).width
      ctx.fillStyle = P.highlight
      ctx.fillRect(x - ww - 6, y - 44, ww + 12, 46)
      ctx.fillStyle = P.ink
      ctx.fillText(word, x, y + 4)
      ctx.restore()
      ring(ctx, x - ww / 2, y - 14, ww / 2 + 30, 48, P.mark)
    }
    y += 64
    const fix = noteLine(input, m, noteText(m))
    if (fix) {
      ctx.font = `700 28px ${UI}`
      for (const line of wrap(ctx, fix, R - L - 60)) {
        text(line, R - 60, y, `700 28px ${UI}`, P.good)
        y += 40
      }
    }
    y += 26
  })

  for (const line of reviewLines(input)) {
    text(
      line,
      R,
      y,
      fitFont(ctx, line, R - L, 30, (px) => `800 ${px}px ${UI}`),
      P.mark,
    )
    y += 54
  }

  y += 20
  text(t(input.closing || (mistakes.length ? `بارك الله فيك يا ${name} 🌟` : 'كمّل كده، ربنا يزيدك حفظًا وإتقانًا 🌟')), (L + R) / 2, y, `800 38px ${UI}`, P.ink, 'center')
  y += 50
  if (mistakes.length) text('راجع المواضع دي، وفي الحصة الجاية هتبقى أحسن بإذن الله', (L + R) / 2, y, `600 23px ${UI}`, P.muted, 'center')
  return y + 10
}

export function heroCard(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const top = Math.round(BASE_H * AREA.top)
  const end = writing(ctx, input, top, false)
  // A long list stretches the page down; the writing stays inside the lines.
  const total = Math.max(BASE_H, Math.round(end / AREA.bottom))
  if (!paint) return total
  if (input.image) ctx.drawImage(input.image, 0, 0, W, height)
  else {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, W, height)
  }
  writing(ctx, input, top, true)
  return total
}
