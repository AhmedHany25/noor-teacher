/**
 * The star certificate, only for a lesson with no mistakes at all: confetti, a gold frame, a trophy,
 * a ribbon that says «ممتاز 🏆», and «اللهم بارك، مفيش ولا غلطة النهارده». Made to feel like a win.
 */
import { drawMark, markHeight, UI, W, centered, face, fitFont, paletteFor, plain, reviewLines, star, type CardInput } from './common'

const CONFETTI = ['#ff5d73', '#ffd34d', '#4cc9f0', '#7bd389', '#b388ff', '#ff9f43']

/** The same scattered confetti on every drawing (no random flicker between measure and paint). */
function confetti(ctx: CanvasRenderingContext2D, height: number) {
  let seed = 7
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  for (let i = 0; i < 90; i++) {
    const x = 40 + rnd() * (W - 80)
    const y = 40 + rnd() * (height - 80)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rnd() * Math.PI)
    ctx.fillStyle = CONFETTI[i % CONFETTI.length]
    ctx.globalAlpha = 0.75
    if (i % 3 === 0) {
      ctx.beginPath()
      ctx.arc(0, 0, 7, 0, Math.PI * 2)
      ctx.fill()
    } else ctx.fillRect(-10, -4, 20, 8)
    ctx.restore()
  }
}

function trophy(ctx: CanvasRenderingContext2D, cx: number, top: number) {
  ctx.save()
  const g = ctx.createLinearGradient(cx - 120, 0, cx + 120, 0)
  g.addColorStop(0, '#e9a800')
  g.addColorStop(0.45, '#ffe066')
  g.addColorStop(1, '#d48f00')
  ctx.fillStyle = g
  ctx.strokeStyle = '#b07400'
  ctx.lineWidth = 5
  // Handles.
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(cx + s * 105, top + 70, 42, 0, Math.PI * 2)
    ctx.lineWidth = 16
    ctx.strokeStyle = '#e9a800'
    ctx.stroke()
  }
  // Cup.
  ctx.lineWidth = 5
  ctx.strokeStyle = '#b07400'
  ctx.beginPath()
  ctx.moveTo(cx - 110, top)
  ctx.lineTo(cx + 110, top)
  ctx.quadraticCurveTo(cx + 105, top + 150, cx, top + 175)
  ctx.quadraticCurveTo(cx - 105, top + 150, cx - 110, top)
  ctx.fill()
  ctx.stroke()
  // Stem and base.
  ctx.fillRect(cx - 18, top + 170, 36, 50)
  ctx.beginPath()
  ctx.roundRect(cx - 80, top + 215, 160, 40, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#7a4b00'
  ctx.beginPath()
  ctx.roundRect(cx - 100, top + 252, 200, 30, 8)
  ctx.fill()
  star(ctx, cx, top + 80, 46, '#fff8d6')
  // Shine.
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.beginPath()
  ctx.ellipse(cx - 60, top + 55, 14, 40, 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function stars(ctx: CanvasRenderingContext2D, input: CardInput, paint: boolean, height: number): number {
  const { name, dateText, tone } = input
  const P = paletteFor(input)
  const t = (x: string) => plain(x, tone)

  const top = markHeight(input)
  if (paint) {
    const g = ctx.createRadialGradient(W / 2, 330, 80, W / 2, 330, W)
    g.addColorStop(0, '#fff6c9')
    g.addColorStop(1, tone === 'playful' ? '#ffe9f0' : '#f7f3e8')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, height)
    if (P.stickers) confetti(ctx, height)
    ctx.strokeStyle = P.gold
    ctx.lineWidth = 12
    ctx.strokeRect(26, 26, W - 52, height - 52)
    ctx.lineWidth = 3
    ctx.strokeRect(48, 48, W - 96, height - 96)
    for (const [x, y] of [
      [48, 48],
      [W - 48, 48],
      [48, height - 48],
      [W - 48, height - 48],
    ])
      star(ctx, x, y, 28, P.gold)
    drawMark(ctx, input, W / 2, 60)
  }
  // Everything below moves down to make room for the emoji.
  ctx.translate(0, top)
  if (paint) {
    // Sun rays behind the trophy.
    ctx.save()
    ctx.translate(W / 2, 330)
    for (let i = 0; i < 24; i++) {
      ctx.rotate((Math.PI * 2) / 24)
      ctx.fillStyle = i % 2 ? 'rgba(255, 211, 77, 0.22)' : 'rgba(255, 255, 255, 0)'
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(-60, -620)
      ctx.lineTo(60, -620)
      ctx.fill()
    }
    ctx.restore()
    trophy(ctx, W / 2, 190)
    face(ctx, W / 2 - 250, 330, 60, 'happy')
    face(ctx, W / 2 + 250, 330, 60, 'happy')
  }

  let y = 560
  // The ribbon with «ممتاز».
  if (paint) {
    ctx.save()
    ctx.fillStyle = '#e0524d'
    ctx.beginPath()
    ctx.moveTo(W / 2 - 330, y - 70)
    ctx.lineTo(W / 2 + 330, y - 70)
    ctx.lineTo(W / 2 + 300, y - 5)
    ctx.lineTo(W / 2 + 330, y + 60)
    ctx.lineTo(W / 2 - 330, y + 60)
    ctx.lineTo(W / 2 - 300, y - 5)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    centered(ctx, t('ممتاز 🏆'), y + 26, `900 84px ${UI}`, '#fff')
  }
  y += 150
  if (paint) {
    centered(ctx, input.title || `يا بطل يا ${name}`, y, `800 60px ${UI}`, P.ink)
    centered(ctx, t(`${input.compare || 'اللهم بارك، مفيش ولا غلطة النهارده'} ✨`), y + 75, `800 42px ${UI}`, '#1f9a6a')
    centered(ctx, dateText, y + 130, `600 30px ${UI}`, P.muted)
  }
  y += 190

  for (const line of reviewLines(input)) {
    if (paint) {
      ctx.fillStyle = '#2f6f62'
      ctx.beginPath()
      ctx.roundRect(140, y, W - 280, 76, 38)
      ctx.fill()
      centered(
        ctx,
        line,
        y + 50,
        fitFont(ctx, line, W - 340, 34, (px) => `800 ${px}px ${UI}`),
        '#fff',
      )
    }
    y += 96
  }

  y += 40
  if (paint) {
    for (let i = 0; i < 5; i++) star(ctx, W / 2 - 200 + i * 100, y, i === 2 ? 44 : 32, '#ffc21a')
    centered(ctx, input.closing || 'كمّل كده، ربنا يزيدك حفظًا وإتقانًا', y + 90, `800 38px ${UI}`, P.ink)
  }
  return y + 170 + top
}
