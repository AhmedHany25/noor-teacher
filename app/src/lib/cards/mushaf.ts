/**
 * The mini mushaf: each ayah with a mistake written out whole in the mushaf script inside a framed page,
 * the wrong words marked in place, so the student sees and memorises them where they belong.
 */
import { noteText } from '../../domain/tajweed'
import { sortMistakes, type Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { drawMark, markHeight, noteLine, paletteFor, QURAN, UI, W, centered, places, plain, wrap, type CardInput } from './common'

const L = 110
const R = W - 110
const FONT = 50
const LINE = 96

export function mushafCard(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, reviewSurahs, wordOf, ayahOf, tone, compare } = input
  const P = paletteFor(input)
  const t = (x: string) => plain(x, tone)
  const green = input.color || (tone === 'playful' ? '#1d7a5f' : '#2f5f55')

  if (paint) {
    ctx.fillStyle = '#fdf6e3'
    ctx.fillRect(0, 0, W, height)
    // A mushaf page frame: green band, gold lines, small ornaments in the corners.
    ctx.strokeStyle = green
    ctx.lineWidth = 18
    ctx.strokeRect(30, 30, W - 60, height - 60)
    ctx.strokeStyle = P.gold
    ctx.lineWidth = 4
    ctx.strokeRect(52, 52, W - 104, height - 104)
    ctx.lineWidth = 2
    ctx.strokeRect(62, 62, W - 124, height - 124)
    for (const [x, y] of [
      [62, 62],
      [W - 62, 62],
      [62, height - 62],
      [W - 62, height - 62],
    ]) {
      ctx.fillStyle = P.gold
      ctx.beginPath()
      ctx.arc(x, y, 14, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const top = markHeight(input)
  if (paint) drawMark(ctx, input, W / 2, 80)
  ctx.translate(0, top)
  let y = 150
  if (paint) {
    centered(ctx, input.title || `مراجعة ${name}`, y, `800 54px ${UI}`, green)
    centered(ctx, dateText, y + 48, `600 28px ${UI}`, P.muted)
  }
  y += 100
  if (input.mistakes.length && paint) centered(ctx, `${places(input.mistakes.length)} محتاجة تركيز، متعلّم عليها في مكانها`, y, `700 30px ${UI}`, P.ink)
  if (input.mistakes.length) y += 50
  if (compare) {
    ctx.font = `800 32px ${UI}`
    for (const line of wrap(ctx, t(compare), R - L)) {
      if (paint) centered(ctx, line, y, `800 32px ${UI}`, input.mood === 'sad' ? P.mark : P.good)
      y += 46
    }
  }

  // Group the mistakes by surah, then by ayah.
  const bySurah = new Map<number, Map<number, Mistake[]>>()
  for (const m of sortMistakes(input.mistakes)) {
    const ayahs = bySurah.get(m.s) ?? new Map<number, Mistake[]>()
    ayahs.set(m.a, [...(ayahs.get(m.a) ?? []), m])
    bySurah.set(m.s, ayahs)
  }

  for (const [s, ayahs] of bySurah) {
    y += 40
    if (paint) {
      // The surah name in a framed band, like the head of a surah in the mushaf.
      ctx.fillStyle = tone === 'playful' ? 'rgba(29, 122, 95, 0.12)' : 'rgba(47, 95, 85, 0.1)'
      ctx.strokeStyle = P.gold
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.roundRect(W / 2 - 230, y - 52, 460, 72, 36)
      ctx.fill()
      ctx.stroke()
      centered(ctx, `سورة ${surahName(s)}`, y - 4, `44px ${QURAN}`, green)
    }
    y += 70

    for (const [a, list] of ayahs) {
      const marked = new Set(list.map((m) => m.w).filter((w): w is number => w !== undefined))
      const words = ayahOf?.(s, a) ?? []
      ctx.font = `${FONT}px ${QURAN}`
      const space = ctx.measureText(' ').width
      let x = R
      y += LINE * 0.7
      const flow = (text: string, mark: boolean) => {
        const w = ctx.measureText(text).width
        if (x - w < L) {
          x = R
          y += LINE
        }
        if (paint) {
          if (mark) {
            ctx.fillStyle = 'rgba(224, 82, 77, 0.16)'
            ctx.beginPath()
            ctx.roundRect(x - w - 8, y - FONT - 4, w + 16, FONT + 34, 10)
            ctx.fill()
            ctx.fillStyle = P.mark
            ctx.fillRect(x - w - 4, y + 22, w + 8, 5)
          }
          ctx.fillStyle = mark ? P.mark : P.ink
          ctx.fillText(text, x, y)
        }
        x -= w + space
      }
      if (words.length) words.forEach((w, i) => flow(w, marked.has(i)))
      else for (const m of list) flow(m.w !== undefined ? (wordOf?.(m.s, m.a, m.w) ?? `آية ${toArabicDigits(a)}`) : `آية ${toArabicDigits(a)}`, true)
      flow(`﴿${toArabicDigits(a)}﴾`, false)
      y += LINE * 0.55

      // Notes on this ayah's words, under it.
      ctx.font = `700 28px ${UI}`
      for (const m of list) {
        const fix = noteText(m)
        const word = m.w !== undefined ? wordOf?.(m.s, m.a, m.w) : undefined
        const text = noteLine(input, m, fix ? `${word ? `«${word}»: ` : ''}${fix}` : undefined)
        if (!text) continue
        for (const line of wrap(ctx, text, R - L)) {
          if (paint) {
            ctx.fillStyle = P.good
            ctx.fillText(line, R, y)
          }
          y += 42
        }
      }
      y += 20
    }
  }

  for (const s of reviewSurahs) {
    y += 40
    if (paint) {
      ctx.strokeStyle = P.mark
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.roundRect(L + 20, y - 50, R - L - 40, 76, 16)
      ctx.stroke()
      centered(ctx, t(`🔁 سورة ${surahName(s)} كلها تحتاج مراجعة`), y, `800 34px ${UI}`, P.mark)
    }
    y += 60
  }

  if (input.closing) {
    y += 60
    if (paint) centered(ctx, input.closing, y, `800 36px ${UI}`, P.ink)
  }
  y += 80
  // «ورتل القرآن ترتيلا» (المزمل ٤), taken from the mushaf text itself so it is exact.
  const tartil = ayahOf?.(73, 4).slice(-3).join(' ')
  if (paint && tartil) centered(ctx, `﴿ ${tartil} ﴾`, y, `46px ${QURAN}`, green)
  return y + 110 + top
}
