/**
 * The parents' picture: a tidy lesson report on white paper (attendance, new memorisation, review, rating,
 * homework, the places to focus on with notes, the change since last lesson). Quiet colours, no stickers.
 */
import { HOMEWORK_TEXT, RATING_TEXT, sortMistakes } from '../../domain/notes'
import { rangeText, surahName } from '../../domain/quran'
import { toArabicDigits } from '../format'
import { QURAN, UI, W, centered, places, plain, wrap, type CardInput } from './common'

const L = 80
const R = W - 80
const INK = '#1f2a44'
const MUTED = '#5d6475'
const GREEN = '#0f5e4f'
const GOLD = '#b8954a'
const RED = '#b5483f'

export function parentCard(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, reviewSurahs, wordOf, compare, note } = input
  const t = (x: string) => plain(x, 'calm')
  const mistakes = sortMistakes(input.mistakes)

  if (paint) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, height)
    ctx.fillStyle = GREEN
    ctx.fillRect(0, 0, W, 210)
    ctx.fillStyle = GOLD
    ctx.fillRect(0, 210, W, 8)
    centered(ctx, `تقرير حصة ${name}`, 105, `800 58px ${UI}`, '#ffffff')
    centered(ctx, dateText, 165, `600 32px ${UI}`, 'rgba(255, 255, 255, 0.85)')
  }

  let y = 300
  const row = (label: string, value: string) => {
    ctx.font = `700 32px ${UI}`
    const labelW = ctx.measureText(`${label}: `).width
    ctx.font = `600 32px ${UI}`
    const lines = wrap(ctx, value, R - L - labelW)
    if (paint) {
      ctx.font = `700 32px ${UI}`
      ctx.fillStyle = MUTED
      ctx.fillText(`${label}:`, R, y)
      ctx.font = `600 32px ${UI}`
      ctx.fillStyle = INK
      lines.forEach((line, i) => ctx.fillText(line, R - labelW, y + i * 46))
      ctx.strokeStyle = '#ece8df'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(L, y + (lines.length - 1) * 46 + 26)
      ctx.lineTo(R, y + (lines.length - 1) * 46 + 26)
      ctx.stroke()
    }
    y += lines.length * 46 + 34
  }

  row('الحضور', 'حضر')
  if (note?.memorized) row('الحفظ الجديد', rangeText(note.memorized))
  if (note?.reviewed) row('المراجعة', rangeText(note.reviewed))
  if (note?.rating) row('التقييم', RATING_TEXT[note.rating])
  if (note?.homeworkStatus) row('الواجب السابق', HOMEWORK_TEXT[note.homeworkStatus])

  if (mistakes.length) {
    y += 30
    if (paint) {
      ctx.fillStyle = 'rgba(184, 149, 74, 0.12)'
      ctx.fillRect(L, y - 48, R - L, 68)
      ctx.font = `800 36px ${UI}`
      ctx.fillStyle = GREEN
      ctx.fillText(`مواضع تحتاج تركيز: ${places(mistakes.length)}`, R - 20, y)
    }
    y += 70
    let surah = 0
    mistakes.forEach((m, i) => {
      if (m.s !== surah) {
        surah = m.s
        if (paint) {
          ctx.font = `800 32px ${UI}`
          ctx.fillStyle = INK
          ctx.fillText(`سورة ${surahName(m.s)}`, R, y)
        }
        y += 56
      }
      const word = m.w !== undefined ? wordOf?.(m.s, m.a, m.w) : undefined
      if (paint) {
        ctx.font = `700 30px ${UI}`
        ctx.fillStyle = MUTED
        const lead = `${toArabicDigits(i + 1)}. آية ${toArabicDigits(m.a)}`
        ctx.fillText(lead, R - 30, y)
        if (word) {
          const x = R - 30 - ctx.measureText(lead).width - 30
          ctx.font = `46px ${QURAN}`
          ctx.fillStyle = RED
          ctx.fillText(`«${word}»`, x, y + 4)
        }
      }
      y += 64
      const fix = m.note?.trim()
      if (fix) {
        ctx.font = `600 28px ${UI}`
        for (const line of wrap(ctx, `ملاحظة: ${fix}`, R - L - 60)) {
          if (paint) {
            ctx.fillStyle = GREEN
            ctx.fillText(line, R - 60, y - 6)
          }
          y += 44
        }
      }
      y += 18
    })
  }

  for (const s of reviewSurahs) {
    y += 20
    if (paint) {
      ctx.font = `800 32px ${UI}`
      ctx.fillStyle = RED
      ctx.fillText(`سورة ${surahName(s)} كاملة تحتاج مراجعة`, R, y)
    }
    y += 56
  }

  if (compare) {
    y += 20
    ctx.font = `700 30px ${UI}`
    for (const line of wrap(ctx, t(compare), R - L)) {
      if (paint) {
        ctx.fillStyle = GREEN
        ctx.fillText(line, R, y)
      }
      y += 44
    }
  }

  y += 20
  if (note?.homework) row('الواجب للحصة الجاية', note.homework)
  if (note?.note) row('ملاحظة المعلم', note.note)

  y += 50
  if (paint) {
    ctx.fillStyle = GOLD
    ctx.fillRect(L, y - 40, R - L, 3)
    centered(ctx, `بارك الله في ${name} وزاده حرصًا`, y + 20, `700 34px ${UI}`, INK)
  }
  return y + 100
}
