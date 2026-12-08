/**
 * The star certificate: praise first («أحسنت يا …») in a gold frame with a medal, then the places to
 * focus on as gentle cards. Meant to encourage, especially after a lesson with few mistakes.
 */
import { noteText } from '../../domain/tajweed'
import { sortMistakes } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { paletteFor, QURAN, UI, W, centered, places, plain, star, wrap, type CardInput } from './common'

const PAD = 90

export function stars(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, reviewSurahs, wordOf, tone, compare } = input
  const P = paletteFor(input)
  const t = (x: string) => plain(x, tone)
  const mistakes = sortMistakes(input.mistakes)

  if (paint) {
    // Cream paper with a soft glow, then a double gold frame.
    const g = ctx.createRadialGradient(W / 2, 220, 60, W / 2, 220, W)
    g.addColorStop(0, tone === 'playful' ? '#fff7dc' : '#fbf8f0')
    g.addColorStop(1, P.paper)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, height)
    ctx.strokeStyle = P.gold
    ctx.lineWidth = 10
    ctx.strokeRect(28, 28, W - 56, height - 56)
    ctx.lineWidth = 3
    ctx.strokeRect(48, 48, W - 96, height - 96)
    // Corners: stars for the young, small diamonds for the older.
    for (const [x, y] of [
      [48, 48],
      [W - 48, 48],
      [48, height - 48],
      [W - 48, height - 48],
    ]) {
      if (P.stickers) star(ctx, x, y, 26, P.gold)
      else {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = P.gold
        ctx.fillRect(-11, -11, 22, 22)
        ctx.restore()
      }
    }
    // The medal with its ribbons.
    ctx.fillStyle = tone === 'playful' ? '#e0524d' : '#2f6f62'
    ctx.beginPath()
    ctx.moveTo(W / 2 - 60, 190)
    ctx.lineTo(W / 2 - 90, 300)
    ctx.lineTo(W / 2 - 55, 280)
    ctx.lineTo(W / 2 - 30, 310)
    ctx.lineTo(W / 2, 200)
    ctx.moveTo(W / 2 + 60, 190)
    ctx.lineTo(W / 2 + 90, 300)
    ctx.lineTo(W / 2 + 55, 280)
    ctx.lineTo(W / 2 + 30, 310)
    ctx.lineTo(W / 2, 200)
    ctx.fill()
    ctx.fillStyle = P.gold
    ctx.beginPath()
    ctx.arc(W / 2, 170, 84, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(W / 2, 170, 66, 0, Math.PI * 2)
    ctx.stroke()
    star(ctx, W / 2, 174, 44, '#fff')
  }

  let y = 380
  if (paint) {
    centered(ctx, input.title || `أحسنت يا ${name}`, y, `800 68px ${UI}`, P.ink)
    centered(ctx, dateText, y + 52, `600 30px ${UI}`, P.muted)
  }
  y += 110
  if (compare) {
    ctx.font = `700 32px ${UI}`
    for (const line of wrap(ctx, t(compare), W - PAD * 2)) {
      if (paint) centered(ctx, line, y, `700 32px ${UI}`, P.good)
      y += 46
    }
  }

  if (mistakes.length) {
    y += 30
    if (paint) {
      ctx.strokeStyle = P.gold
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(PAD + 40, y - 12)
      ctx.lineTo(W / 2 - 230, y - 12)
      ctx.moveTo(W / 2 + 230, y - 12)
      ctx.lineTo(W - PAD - 40, y - 12)
      ctx.stroke()
      centered(ctx, `نركّز على ${places(mistakes.length)}`, y, `800 40px ${UI}`, P.ink)
    }
    y += 50
  }

  // Each place as a soft card: the word, where it is, and the note.
  for (const m of mistakes) {
    const word = m.w !== undefined ? wordOf?.(m.s, m.a, m.w) : undefined
    const fix = noteText(m)
    ctx.font = `700 28px ${UI}`
    const noteLines = fix ? wrap(ctx, t(`📝 ${fix}`), W - PAD * 2 - 80) : []
    const h = 118 + noteLines.length * 42
    if (paint) {
      ctx.fillStyle = tone === 'playful' ? 'rgba(255, 211, 77, 0.18)' : 'rgba(184, 149, 74, 0.1)'
      ctx.strokeStyle = tone === 'playful' ? 'rgba(242, 182, 50, 0.6)' : 'rgba(184, 149, 74, 0.45)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(PAD, y, W - PAD * 2, h, 24)
      ctx.fill()
      ctx.stroke()
      if (P.stickers) star(ctx, W - PAD - 44, y + 58, 20, P.gold)
      ctx.fillStyle = P.muted
      ctx.font = `700 28px ${UI}`
      ctx.fillText(`سورة ${surahName(m.s)} · آية ${toArabicDigits(m.a)}`, W - PAD - 80, y + 68)
      if (word) {
        ctx.fillStyle = P.ink
        ctx.textAlign = 'left'
        ctx.font = `58px ${QURAN}`
        ctx.fillText(word, PAD + 40, y + 76)
        ctx.textAlign = 'right'
      }
      ctx.font = `700 28px ${UI}`
      ctx.fillStyle = P.good
      noteLines.forEach((line, i) => ctx.fillText(line, W - PAD - 80, y + 112 + i * 42))
    }
    y += h + 18
  }

  for (const s of reviewSurahs) {
    if (paint) {
      ctx.fillStyle = tone === 'playful' ? '#e0524d' : '#2f6f62'
      ctx.beginPath()
      ctx.roundRect(PAD + 40, y, W - PAD * 2 - 80, 76, 38)
      ctx.fill()
      centered(ctx, t(`🔁 سورة ${surahName(s)} كلها تحتاج مراجعة`), y + 50, `800 34px ${UI}`, '#fff')
    }
    y += 96
  }

  y += 60
  if (paint) {
    centered(ctx, input.closing || 'بارك الله فيك وزادك حفظًا وإتقانًا', y, `800 38px ${UI}`, P.ink)
    if (P.stickers) for (let i = 0; i < 5; i++) star(ctx, W / 2 - 160 + i * 80, y + 60, i === 2 ? 30 : 22, P.gold)
    else centered(ctx, '— ✦ —', y + 60, `700 30px ${UI}`, P.gold)
  }
  return y + 150
}
