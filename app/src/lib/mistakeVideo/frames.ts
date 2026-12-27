/**
 * The frames of the mistakes video, drawn on a phone-shaped canvas: the start, each ayah with its wrong words
 * marked in red, each word big while the sheikh repeats it, and the end. Two looks: deep green with a gold line,
 * like the app, and a blue sky with clouds for young children. Every frame lays its writing out from the top
 * down, so nothing is drawn over anything else however long the name, the ayah or the notes are.
 */
import { sceneAt, timesText, type Scene, type VideoAyah, type VideoLook, type VideoPlan } from '../../domain/mistakeVideo'
import type { Word } from '../../domain/mushaf'
import { surahName } from '../../domain/quran'
import { places } from '../cards/common'
import { toArabicDigits } from '../format'
import { getFont } from '../fonts'

export const VW = 720
export const VH = 1280
const QURAN = "'Amiri Quran', 'Amiri', serif"

/**
 * A look's colours. `sky`: the blue sky with clouds (in a strip of their own at the top, so the header line
 * starts lower: `headerY`, and the ayah card no higher than `top`); `wordCard`: a card behind the big word.
 */
type Theme = {
  bg: [string, string]
  headerY: number
  top: number
  topLine?: string
  sky: boolean
  accent: string
  accentInk: string
  paper: string
  ink: string
  muted: string
  mark: string
  highlight: string
  good: string
  word: string
  wordCard?: string
  title: string
  soft: string
  faint: string
  note: string
  pill: string
}

const THEMES: Record<VideoLook, Theme> = {
  green: {
    bg: ['#0a6b54', '#0a6b54'],
    headerY: 92,
    top: 150,
    topLine: '#e3b448',
    sky: false,
    accent: '#e3b448',
    accentInk: '#23305a',
    paper: '#fffaf0',
    ink: '#23305a',
    muted: '#6b6f86',
    mark: '#d23f39',
    highlight: 'rgba(255, 222, 89, 0.7)',
    good: '#1f7a56',
    word: '#ffe27a',
    title: '#ffffff',
    soft: 'rgba(255, 255, 255, 0.85)',
    faint: 'rgba(255, 255, 255, 0.28)',
    note: '#c9f0de',
    pill: 'rgba(255, 255, 255, 0.16)',
  },
  // White writing on this blue reads at 4:1 at the top and more lower down.
  blue: {
    bg: ['#2a80d0', '#1b62ab'],
    headerY: 140,
    top: 190,
    sky: true,
    accent: '#ffd23f',
    accentInk: '#17447a',
    paper: '#ffffff',
    ink: '#23305a',
    muted: '#5b6585',
    mark: '#d9480f',
    highlight: 'rgba(255, 210, 63, 0.6)',
    good: '#2b7a3d',
    word: '#e8590c',
    wordCard: '#ffffff',
    title: '#ffffff',
    soft: 'rgba(255, 255, 255, 0.95)',
    faint: 'rgba(255, 255, 255, 0.35)',
    note: '#fff3bf',
    pill: 'rgba(255, 255, 255, 0.2)',
  },
}

/** What the frames say: names, the ayahs with their words, the voice, and the look. */
export type FrameText = {
  name: string
  firstName: string
  dateText: string
  reciter: string
  /** The children repeat after the sheikh. */
  kids: boolean
  count: number
  ayahs: VideoAyah[]
  words: Word[][]
  look: VideoLook
}

let UI = getFont().family

/** Loads the app's font and the mushaf font before the first frame, so no frame is drawn in a fallback font. */
export async function loadFrameFonts(): Promise<void> {
  UI = getFont().family
  await getFont()
    .load()
    .catch(() => undefined)
  await Promise.all([`700 40px ${UI}`, `400 30px ${UI}`, `80px ${QURAN}`].map((f) => document.fonts?.load(f, 'ٱلْمُعْصِرَٰتِ').catch(() => undefined)))
}

const ui = (px: number, bold = false) => `${bold ? 700 : 400} ${px}px ${UI}`
const quran = (px: number) => `${px}px ${QURAN}`
const sizeOf = (font: string) => parseInt(font.split(' ')[1], 10)

/** The biggest font up to `px` that keeps `text` on one line inside `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, px: number, font: (px: number) => string, min = 20): number {
  ctx.font = font(px)
  const w = ctx.measureText(text).width
  const size = w > width ? Math.max(min, Math.floor((px * width) / w)) : px
  ctx.font = font(size)
  return size
}

/** Breaks a line of plain text into lines that fit `width` (in the current font). */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ').filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}

/** Writes `text` centred from baseline `y`, on as many lines as it needs; returns the baseline after the last. */
function centered(ctx: CanvasRenderingContext2D, text: string, y: number, font: string, color: string, width = VW - 96, lh = 1.35): number {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  const px = sizeOf(font)
  const ls = lines(ctx, text, width)
  ls.forEach((l, i) => ctx.fillText(l, VW / 2, y + i * px * lh))
  return y + ls.length * px * lh
}

function pillWidth(ctx: CanvasRenderingContext2D, text: string, font: string): number {
  ctx.font = font
  return ctx.measureText(text).width + sizeOf(font) * 1.4
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: 'left' | 'right' | 'center', font: string, bg: string, color: string) {
  const px = sizeOf(font)
  const w = pillWidth(ctx, text, font)
  const h = px * 1.7
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(left, y - h / 2, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.fillText(text, left + w / 2, y + px * 0.35)
}

const where = (ay: VideoAyah) => `سورة ${surahName(ay.s)}، آية ${toArabicDigits(ay.a)}`

/** The wrong words of an ayah as written (joined words together). */
const phrase = (words: Word[], from: number, to: number) =>
  words
    .slice(from, to + 1)
    .map((w) => w.text)
    .join(' ')

type Token = { text: string; marked: boolean }

const GAP: Token = { text: '…', marked: false }

/** The words that `keep` keeps, with «…» where words are left out. */
function withGaps(all: Token[], keep: (i: number) => boolean): Token[] {
  const out: Token[] = []
  let gap = false
  all.forEach((t, i) => {
    if (!keep(i)) gap = true
    else {
      if (gap) out.push(GAP)
      out.push(t)
      gap = false
    }
  })
  if (gap) out.push(GAP)
  return out
}

/**
 * The ayah's words to show: all of them, or the part of a long ayah that the sheikh reads (`window`). When that is
 * still too long for the frame, `around` words on each side of each wrong word, so wrong words far apart do not
 * bring the whole ayah in between.
 */
function tokens(words: Word[], ay: VideoAyah, around?: number): Token[] {
  const marked = (i: number) => ay.words.some((x) => x.from <= i && i <= x.to)
  const all = words.map((w, i) => ({ text: w.text + w.marks, marked: marked(i) }))
  const lo = ay.window?.from ?? 0
  const hi = ay.window?.to ?? all.length - 1
  if (around === undefined) return ay.window ? withGaps(all, (i) => lo <= i && i <= hi) : all
  // A whole ayah with no wrong word marked shows its beginning.
  const near = ay.words.length ? ay.words : [{ from: lo, to: lo }]
  return withGaps(all, (i) => lo <= i && i <= hi && near.some((x) => x.from - around <= i && i <= x.to + around))
}

/**
 * Lays the ayah out right to left in lines no taller than `height` all together (a line is twice the font
 * size): the whole ayah if it fits, else fewer words around the mistake, in a smaller font if need be.
 */
function layout(ctx: CanvasRenderingContext2D, words: Word[], ay: VideoAyah, width: number, height: number) {
  for (const around of [undefined, 14, 8, 4, 1]) {
    const list = tokens(words, ay, around)
    for (let px = 56; px >= 36; px -= 4) {
      ctx.font = quran(px)
      const space = ctx.measureText(' ').width
      const rows: { items: (Token & { w: number })[]; width: number }[] = []
      for (const t of list) {
        const w = ctx.measureText(t.text).width
        const row = rows[rows.length - 1]
        if (row && row.width + space + w <= width) {
          row.items.push({ ...t, w })
          row.width += space + w
        } else rows.push({ items: [{ ...t, w }], width: w })
      }
      if ((rows.length <= 7 && rows.length * px * 2 <= height) || (px === 36 && around === 1)) return { rows, px, space }
    }
  }
  throw new Error('unreachable')
}

/** A soft white cloud: three puffs on a flat base. */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.beginPath()
  ctx.arc(x - 30 * s, y, 24 * s, 0, Math.PI * 2)
  ctx.arc(x, y - 12 * s, 32 * s, 0, Math.PI * 2)
  ctx.arc(x + 32 * s, y, 22 * s, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(x - 54 * s, y - 4 * s, 108 * s, 28 * s, 14 * s)
  ctx.fill()
}

function background(ctx: CanvasRenderingContext2D, th: Theme, t: number, duration: number) {
  const g = ctx.createLinearGradient(0, 0, 0, VH)
  g.addColorStop(0, th.bg[0])
  g.addColorStop(1, th.bg[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, VW, VH)
  if (th.topLine) {
    ctx.fillStyle = th.topLine
    ctx.fillRect(0, 0, VW, 10)
  }
  // Clouds in their own strip at the top (y 28 to 80), above the header line (from 102 down), so none is under writing.
  if (th.sky) {
    cloud(ctx, 150, 62, 0.55)
    cloud(ctx, VW - 170, 54, 0.45)
    cloud(ctx, VW / 2 + 20, 66, 0.32)
  }
  // How far the video has gone, filling from the right like the writing.
  const x0 = 48
  const x1 = VW - 48
  const y = VH - 54
  ctx.fillStyle = th.faint
  ctx.beginPath()
  ctx.roundRect(x0, y, x1 - x0, 10, 5)
  ctx.fill()
  const p = Math.min(1, Math.max(0, t / duration))
  if (p > 0) {
    ctx.fillStyle = th.accent
    ctx.beginPath()
    ctx.roundRect(x1 - (x1 - x0) * p, y, (x1 - x0) * p, 10, 5)
    ctx.fill()
  }
}

/** The line at the top of the ayah and word frames: whose mistakes, and which ayah of how many. */
function header(ctx: CanvasRenderingContext2D, th: Theme, text: FrameText, ayah: number) {
  const count = text.ayahs.length > 1 ? `${toArabicDigits(ayah + 1)} من ${toArabicDigits(text.ayahs.length)}` : ''
  const room = VW - 96 - (count ? pillWidth(ctx, count, ui(28, true)) + 24 : 0)
  fit(ctx, `أخطاء ${text.firstName}`, room, 32, (px) => ui(px, true), 20)
  ctx.fillStyle = th.soft
  ctx.textAlign = 'right'
  ctx.fillText(`أخطاء ${text.firstName}`, VW - 48, th.headerY)
  if (count) pill(ctx, count, 48, th.headerY - 10, 'left', ui(28, true), th.accent, th.accentInk)
}

function intro(ctx: CanvasRenderingContext2D, th: Theme, text: FrameText) {
  fit(ctx, `أخطاء ${text.name}`, VW - 96, 76, (px) => ui(px, true))
  ctx.fillStyle = th.title
  ctx.textAlign = 'center'
  ctx.fillText(`أخطاء ${text.name}`, VW / 2, 540)
  const after = centered(ctx, text.dateText, 610, ui(34), th.soft)
  pill(ctx, places(text.count), VW / 2, Math.max(720, after + 50), 'center', ui(34, true), th.pill, th.title)
  // «الحصري (المصحف المعلّم)» as «الحصري، المصحف المعلّم»: brackets come out reversed in right-to-left canvas text.
  centered(ctx, `بصوت ${text.reciter.replace(/\s*\(([^)]*)\)/, '، $1')}`, VH - 150, ui(28), th.soft)
}

/** The most lines of notes under an ayah; more end with «…». */
const NOTE_LINES = 6

function ayahFrame(ctx: CanvasRenderingContext2D, th: Theme, text: FrameText, scene: Extract<Scene, { kind: 'ayah' }>) {
  const ay = text.ayahs[scene.ayah]
  const words = text.words[scene.ayah]
  header(ctx, th, text, scene.ayah)
  const pad = 40
  const cardW = VW - 72
  // The notes under the ayah: the ayah as a whole, then each wrong word with what to take care of.
  ctx.font = ui(28)
  let notes = [
    ...(ay.whole ? ['الآية كلها محتاجة مراجعة', ...(ay.notes ?? [])] : []),
    ...ay.words.flatMap((x) => (x.note ? [`${phrase(words, x.from, x.to)}: ${x.note}`] : [])),
  ].flatMap((x) => lines(ctx, x, cardW - pad * 2))
  if (notes.length > NOTE_LINES) notes = [...notes.slice(0, NOTE_LINES - 1), `${notes[NOTE_LINES - 1]} …`]
  const notesH = notes.length ? 24 + notes.length * 40 : 0
  // The card and the line under it stay between the header and the progress line at the bottom.
  const top0 = th.top
  const captionRoom = 110
  const bottom = VH - 110
  const { rows, px, space } = layout(ctx, words, ay, cardW - pad * 2, bottom - captionRoom - top0 - 130 - notesH)
  const lh = px * 2
  const cardH = 100 + rows.length * lh + notesH + 30
  const top = Math.max(top0, Math.min((VH - cardH) / 2 - 40, bottom - captionRoom - cardH))
  ctx.fillStyle = th.paper
  ctx.beginPath()
  ctx.roundRect(36, top, cardW, cardH, 32)
  ctx.fill()
  if (ay.whole) {
    ctx.strokeStyle = th.accent
    ctx.lineWidth = 6
    ctx.stroke()
  }
  ctx.font = ui(30)
  ctx.fillStyle = th.muted
  ctx.textAlign = 'center'
  ctx.fillText(where(ay), VW / 2, top + 64)
  let y = top + 100 + px * 1.2
  for (const row of rows) {
    let x = VW / 2 + row.width / 2
    for (const item of row.items) {
      if (item.marked) {
        ctx.fillStyle = th.highlight
        ctx.beginPath()
        ctx.roundRect(x - item.w - 6, y - px * 1.05, item.w + 12, px * 1.5, 10)
        ctx.fill()
      }
      ctx.font = quran(px)
      ctx.fillStyle = item.marked ? th.mark : th.ink
      ctx.textAlign = 'right'
      ctx.fillText(item.text, x, y)
      x -= item.w + space
    }
    y += lh
  }
  ctx.font = ui(28)
  ctx.fillStyle = th.good
  ctx.textAlign = 'center'
  notes.forEach((l, i) => ctx.fillText(l, VW / 2, y - px * 0.6 + 24 + i * 40))
  const who = text.kids ? 'الشيخ والأطفال' : 'الشيخ'
  centered(ctx, scene.again ? `مرة تانية، اقرا مع ${who}` : `اسمع الآية من ${who}`, top + cardH + 70, ui(32), th.soft)
}

/** A five-pointed star. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const d = i % 2 ? r * 0.45 : r
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  ctx.closePath()
  ctx.fill()
}

function wordFrame(ctx: CanvasRenderingContext2D, th: Theme, text: FrameText, scene: Extract<Scene, { kind: 'word' }>, t: number, reps: number) {
  const ay = text.ayahs[scene.ayah]
  const w = ay.words[scene.word]
  const words = text.words[scene.ayah]
  header(ctx, th, text, scene.ayah)
  centered(ctx, where(ay), th.headerY + 238, ui(30), th.soft)
  // The word, big; words read together that do not fit go on two lines rather than smaller.
  const word = phrase(words, w.from, w.to)
  const width = VW - 150
  const px = fit(ctx, word, width, 150, quran, 64)
  const rows = ctx.measureText(word).width > width ? lines(ctx, word, width) : [word]
  // Each line measured with its marks (the shadda and the vowels above, the kasra below), so the card holds them
  // all and the lines stay centred on 600 together.
  const lh = px * 1.55
  ctx.font = quran(px)
  const m = rows.map((r) => ctx.measureText(r))
  const up = Math.max(...m.map((x) => x.actualBoundingBoxAscent))
  const down = Math.max(...m.map((x) => x.actualBoundingBoxDescent))
  const blockH = up + (rows.length - 1) * lh + down
  const first = 600 - blockH / 2 + up
  const pad = 30
  const cardTop = first - up - pad
  const cardBottom = first + (rows.length - 1) * lh + down + pad
  // The word comes in a little smaller and grows, so each repeat is seen as a new one.
  const k = Math.min(1, (t - scene.start) / 0.25)
  const scale = 0.9 + 0.1 * (1 - (1 - k) ** 3)
  ctx.save()
  ctx.translate(VW / 2, 600)
  ctx.scale(scale, scale)
  ctx.translate(-VW / 2, -600)
  if (th.wordCard) {
    const cw = Math.max(...m.map((x) => x.width)) + 80
    ctx.fillStyle = th.wordCard
    ctx.beginPath()
    ctx.roundRect(VW / 2 - cw / 2, cardTop, cw, cardBottom - cardTop, 36)
    ctx.fill()
  }
  ctx.fillStyle = th.word
  ctx.textAlign = 'center'
  rows.forEach((r, i) => ctx.fillText(r, VW / 2, first + i * lh))
  ctx.restore()
  // Below the word, each thing under the one before.
  const dots = Math.max(790, cardBottom + 60)
  if (reps <= 7) {
    // A mark for each time the word is said, lit as it is said (the first on the right): dots, or stars in the sky.
    for (let i = 0; i < reps; i++) {
      ctx.fillStyle = i < scene.rep ? th.accent : th.faint
      const x = VW / 2 + ((reps - 1) / 2 - i) * (th.sky ? 60 : 52)
      if (th.sky) star(ctx, x, dots, 22)
      else {
        ctx.beginPath()
        ctx.arc(x, dots, 15, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else pill(ctx, `${toArabicDigits(scene.rep)} من ${toArabicDigits(reps)}`, VW / 2, dots, 'center', ui(32, true), th.accent, th.accentInk)
  const after = centered(ctx, text.kids ? 'كرّرها مع الشيخ والأطفال' : 'كرّرها مع الشيخ', dots + 90, ui(34, true), th.title)
  if (w.note) centered(ctx, w.note, after + 26, ui(30), th.note)
}

function outro(ctx: CanvasRenderingContext2D, th: Theme, text: FrameText, reps: number) {
  fit(ctx, `ما شاء الله يا ${text.firstName}`, VW - 96, 64, (px) => ui(px, true))
  ctx.fillStyle = th.title
  ctx.textAlign = 'center'
  ctx.fillText(`ما شاء الله يا ${text.firstName}`, VW / 2, 560)
  ctx.fillStyle = th.accent
  ctx.fillRect(VW / 2 - 60, 600, 120, 6)
  centered(ctx, `كرّر كل كلمة ${timesText(reps)} قبل الحصة الجاية`, 680, ui(36), th.soft)
}

/** Draws the frame shown at `t` seconds. */
export function drawFrame(ctx: CanvasRenderingContext2D, t: number, plan: VideoPlan, text: FrameText) {
  const th = THEMES[text.look] ?? THEMES.green
  ctx.direction = 'rtl'
  ctx.textBaseline = 'alphabetic'
  background(ctx, th, t, plan.duration)
  const scene = sceneAt(plan, t)
  if (scene.kind === 'intro') intro(ctx, th, text)
  else if (scene.kind === 'ayah') ayahFrame(ctx, th, text, scene)
  else if (scene.kind === 'word') wordFrame(ctx, th, text, scene, t, plan.reps)
  else outro(ctx, th, text, plan.reps)
}
