/**
 * The mistakes video for the parents: for each ayah with a mistake the sheikh reads the ayah, then each wrong
 * word (or words read together) as many times as the teacher chose, then the ayah again. The words are cut from
 * the same recording of the ayah, by quran.com's word timings, so the ayah and the word are in one voice.
 * This file plans the order and the timing; lib/mistakeVideo fetches the voice, draws the frames and makes the MP4.
 */
import { toArabicDigits } from '../lib/format'
import { mistakeWords, sortMistakes, type Mistake } from './notes'
import { savedReciter } from './recitation'
import { plainNote } from './tajweed'

/**
 * The voices the video can use: those with word timings, so a word can be cut from the ayah's own recording.
 * `qc`: quran.com's recording ayah by ayah; `qdc`: a whole-surah recording with the timings of each ayah and word.
 * `kids`: children repeat each ayah after the sheikh, so each word is cut twice, from him and then from them.
 */
export type VideoVoice = { id: string; name: string; qc?: number; qdc?: number; kids?: boolean }

export const VIDEO_VOICES: VideoVoice[] = [
  { id: 'Husary_Muallim_128kbps', name: 'الحصري (المصحف المعلّم)', qc: 12 },
  { id: 'Minshawy_Teacher_128kbps', name: 'المنشاوي مع الأطفال (المصحف المعلّم)', qdc: 168, kids: true },
  { id: 'Husary_128kbps', name: 'الحصري (مرتّل)', qc: 6 },
  { id: 'Minshawy_Murattal_128kbps', name: 'المنشاوي (مرتّل)', qc: 9 },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'عبد الباسط (مرتّل)', qc: 2 },
  { id: 'Alafasy_128kbps', name: 'مشاري العفاسي', qc: 7 },
]

export function videoVoice(id: string): VideoVoice {
  return VIDEO_VOICES.find((v) => v.id === id) ?? VIDEO_VOICES[0]
}

/**
 * How the video looks: deep green with a gold line, like the app, or a blue sky with clouds and stars for young
 * children. Kept for each student; the first time young children (or a student with no age) get the blue.
 */
export type VideoLook = 'green' | 'blue'

export const VIDEO_LOOKS: { id: VideoLook; name: string }[] = [
  { id: 'blue', name: 'ألوان الأطفال' },
  { id: 'green', name: 'الأخضر' },
]

export function videoLookFor(student: { videoLook?: string; age?: number; cardTone?: 'playful' | 'calm' }): VideoLook {
  if (student.videoLook === 'green' || student.videoLook === 'blue') return student.videoLook
  if (student.cardTone) return student.cardTone === 'calm' ? 'green' : 'blue'
  return student.age && student.age >= 13 ? 'green' : 'blue'
}

/** How many times each wrong word is said: 1 to 10, three unless the teacher chose. */
export const REPS = { min: 1, max: 10, normal: 3 }

export type VideoChoice = { voice: string; reps: number }

const KEY = 'noor-mistake-video'
/** The voice and the repeats last chosen on this device; the first time, the reciter of the mushaf if the video has it. */
export function savedVideoChoice(): VideoChoice {
  let saved: Partial<VideoChoice> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VideoChoice>
  } catch {
    // Nothing saved, or private mode.
  }
  const voice = typeof saved.voice === 'string' && VIDEO_VOICES.some((v) => v.id === saved.voice) ? saved.voice : videoVoice(savedReciter()).id
  const reps = typeof saved.reps === 'number' && saved.reps >= REPS.min && saved.reps <= REPS.max ? Math.round(saved.reps) : REPS.normal
  return { voice, reps }
}
export function saveVideoChoice(choice: VideoChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // Private mode: the choice lasts this visit only.
  }
}

/** The name to call the child by in the video: the first word, or two for «عبد الرحمن», «أبو بكر». */
export function firstName(name: string): string {
  const [first = name, second] = name.trim().split(/\s+/)
  return second && /^(عبد|أبو|ابو)$/.test(first) ? `${first} ${second}` : first
}

/** «مرة», «مرتين», «٣ مرات». */
export function timesText(n: number): string {
  if (n === 1) return 'مرة واحدة'
  if (n === 2) return 'مرتين'
  return `${toArabicDigits(n)} ${n <= 10 ? 'مرات' : 'مرة'}`
}

export const segmentsUrl = (qc: number, s: number, a: number) => `https://api.quran.com/api/v4/recitations/${qc}/by_ayah/${s}:${a}?fields=segments`
export const chapterUrl = (qdc: number, s: number) => `https://api.qurancdn.com/api/qdc/audio/reciters/${qdc}/audio_files?chapter=${s}&segments=true`

/** quran.com gives the recording as a full address, one without «https:», or a path on its own audio server. */
export function audioUrl(url: string): string {
  if (/^https?:\/\//.test(url)) return url
  if (url.startsWith('//')) return `https:${url}`
  return `https://verses.quran.com/${url.replace(/^\/+/, '')}`
}

/**
 * One ayah of the video with the words wrong in it (0-based, as in the mushaf); `whole`: the ayah itself was wrong,
 * with the notes written on that. `window`: the part of a long ayah that is read and shown, around its wrong words.
 */
export type VideoAyah = {
  s: number
  a: number
  words: { from: number; to: number; note?: string }[]
  whole: boolean
  notes?: string[]
  window?: { from: number; to: number }
}

/** The lesson's mistakes ayah by ayah, in mushaf order; mistakes on the same words count once, with all their notes. */
export function videoAyahs(mistakes: Mistake[]): VideoAyah[] {
  const out: VideoAyah[] = []
  const add = (to: string | undefined, note: string | undefined) => (!note || to?.split('، ').includes(note) ? to : to ? `${to}، ${note}` : note)
  for (const m of sortMistakes(mistakes)) {
    let ayah = out.find((x) => x.s === m.s && x.a === m.a)
    if (!ayah) out.push((ayah = { s: m.s, a: m.a, words: [], whole: false }))
    const note = plainNote(m)
    const ws = mistakeWords(m)
    if (!ws.length) {
      ayah.whole = true
      if (note && !ayah.notes?.includes(note)) ayah.notes = [...(ayah.notes ?? []), note]
      continue
    }
    const from = ws[0]
    const to = ws[ws.length - 1]
    const same = ayah.words.find((x) => x.from === from && x.to === to)
    if (same) same.note = add(same.note, note)
    else ayah.words.push({ from, to, note })
  }
  return out
}

/** An ayah longer than this (seconds) is read from a few words before its wrong words to a few after, not whole. */
export const LONG_AYAH = 25

/** The words of a long ayah that are read: `around` words on each side of its wrong words. */
export function readWindow(words: number, ay: VideoAyah, around = 8): { from: number; to: number } {
  const first = Math.min(...ay.words.map((x) => x.from))
  const last = Math.max(...ay.words.map((x) => x.to))
  return { from: Math.max(0, first - around), to: Math.min(words - 1, last + around) }
}

/** A place in a recording, in seconds. */
export type Span = { start: number; end: number }

/** quran.com's word timings: [index, position from 1, start ms, end ms]. */
export type Segment = number[]

/** Room kept before and after a cut word so its first and last letters are not clipped. */
const BEFORE = 0.03
const AFTER = 0.07

/**
 * Where the words `from`..`to` are in the ayah's recording. A word with no timing (quran.com misses a few) takes
 * the gap between its neighbours. Undefined when the recording has no timings at all.
 */
export function wordSpan(segments: Segment[], words: number, from: number, to: number, duration: number, begin = 0): Span | undefined {
  const at = new Map<number, [number, number]>()
  for (const x of segments) if (x.length >= 4 && x[3] > x[2]) at.set(x[1] - 1, [x[2] / 1000, x[3] / 1000])
  if (!at.size) return undefined
  const startOf = (w: number) => {
    const own = at.get(w)
    if (own) return own[0]
    for (let i = w - 1; i >= 0; i--) {
      const x = at.get(i)
      if (x) return x[1]
    }
    return begin
  }
  const endOf = (w: number) => {
    const own = at.get(w)
    if (own) return own[1]
    for (let i = w + 1; i < words; i++) {
      const x = at.get(i)
      if (x) return x[0]
    }
    return duration
  }
  const ms = (x: number) => Math.round(x * 1000) / 1000
  const start = ms(Math.max(0, startOf(from) - BEFORE))
  const end = ms(Math.min(duration, endOf(to) + AFTER))
  return end - start > 0.1 ? { start, end } : undefined
}

/** One reading of the ayah in its recording, and where it starts and ends (seconds). */
export type Reading = { segments: Segment[]; begin: number; end: number }

/**
 * The readings in a recording where children repeat after the sheikh: the word order starts again with each one
 * (him, them; in a long ayah, part by part). Each word is in two readings, his first.
 */
export function readings(segments: Segment[], duration: number): Reading[] {
  const groups: Segment[][] = []
  let last = Infinity
  for (const x of segments) {
    if (x.length < 4 || x[3] <= x[2]) continue
    if (x[1] <= last) groups.push([])
    groups[groups.length - 1].push(x)
    last = x[1]
  }
  return groups.map((g, i) => ({
    segments: g,
    begin: i ? Math.max(...groups[i - 1].map((x) => x[3])) / 1000 : 0,
    end: i < groups.length - 1 ? groups[i + 1][0][2] / 1000 : duration,
  }))
}

/**
 * Where the words `from`..`to` are, each piece played in turn for one repeat: one place, or with the children's
 * voices the sheikh's place and then theirs. Undefined when they could not be found.
 */
export function wordPieces(segments: Segment[], words: number, from: number, to: number, duration: number, kids = false): Span[] | undefined {
  if (!kids) {
    const one = wordSpan(segments, words, from, to, duration)
    return one && [one]
  }
  const out: Span[] = []
  for (const r of readings(segments, duration)) {
    const at = r.segments.map((x) => x[1] - 1)
    // Only the readings that hold these words.
    if (Math.min(...at) > from || Math.max(...at) < to) continue
    const one = wordSpan(r.segments, words, from, to, r.end, r.begin)
    if (one) out.push(one)
  }
  return out.length ? out : undefined
}

/**
 * A long ayah where children repeat after the sheikh is read part by part: he reads a part, they repeat it. Of a
 * long ayah the video reads only the parts with wrong words, him and then them, and shows those parts' words.
 */
export function partsRead(segments: Segment[], duration: number, ay: VideoAyah): { window: { from: number; to: number }; read: Span[] } | undefined {
  type Part = { from: number; to: number; start: number; end: number }
  const parts: Part[] = []
  const seen = new Set<number>()
  let reading = false
  for (const x of segments) {
    if (x.length < 4 || x[3] <= x[2]) continue
    const w = x[1] - 1
    const last = parts[parts.length - 1]
    // The first time a word is heard it is the sheikh's: a run of those is a part; the second time, the children's.
    if (!seen.has(w)) {
      seen.add(w)
      if (!reading || !last) parts.push({ from: w, to: w, start: x[2] / 1000, end: x[3] / 1000 })
      else Object.assign(last, { from: Math.min(last.from, w), to: Math.max(last.to, w), end: x[3] / 1000 })
      reading = true
    } else {
      reading = false
      if (last) last.end = x[3] / 1000
    }
  }
  const chosen = parts.filter((p) => ay.words.some((w) => p.from <= w.to && w.from <= p.to))
  if (!chosen.length) return undefined
  const ms = (x: number) => Math.round(x * 1000) / 1000
  return {
    window: { from: Math.min(...chosen.map((p) => p.from)), to: Math.max(...chosen.map((p) => p.to)) },
    read: chosen.map((p) => {
      const next = parts[parts.indexOf(p) + 1]
      return { start: ms(Math.max(0, p.start - BEFORE)), end: ms(Math.min(next ? next.start : duration, p.end + 0.15)) }
    }),
  }
}

/**
 * Where the sheikh stops reading: the last sound in the recording, with a breath after it. The teaching
 * recitations (المصحف المعلّم) leave seconds of silence after each ayah for the student to repeat.
 */
export function soundEnd(samples: Float32Array, sampleRate: number, threshold = 0.02): number {
  let i = samples.length - 1
  while (i > 0 && Math.abs(samples[i]) < threshold) i--
  if (i <= 0) return samples.length / sampleRate
  return Math.min(samples.length / sampleRate, Math.round((i / sampleRate + 0.35) * 1000) / 1000)
}

/** What is on screen from `start` to `end` (seconds). `ayah`/`word` point into the video's ayahs and their words. */
export type Scene =
  | { kind: 'intro'; start: number; end: number }
  | { kind: 'ayah'; start: number; end: number; ayah: number; again: boolean }
  | { kind: 'word'; start: number; end: number; ayah: number; word: number; rep: number }
  | { kind: 'outro'; start: number; end: number }

/** Play the recording of ayah `ayah` from `offset` for `duration` seconds, `at` seconds into the video. */
export type Cue = { ayah: number; at: number; offset: number; duration: number }

/** `reps`: how many times each word is said. */
export type VideoPlan = { scenes: Scene[]; cues: Cue[]; duration: number; reps: number }

/**
 * Each ayah's recording: its length; for each wrong word the pieces played for one repeat (undefined: could not
 * be cut); and the pieces read when not the whole ayah (a long one).
 */
export type AyahClip = { duration: number; spans: (Span[] | undefined)[]; read?: Span[] }

export const TIMING = { intro: 2.2, afterAyah: 0.7, betweenWords: 0.55, betweenPieces: 0.3, afterAyahGroup: 0.9, outro: 3.2 }

/** The order of the video: the start; for each ayah the ayah, its words `reps` times each, the ayah again; the end. */
export function videoPlan(ayahs: VideoAyah[], clips: AyahClip[], reps = REPS.normal): VideoPlan {
  const scenes: Scene[] = [{ kind: 'intro', start: 0, end: TIMING.intro }]
  const cues: Cue[] = []
  let t = TIMING.intro
  const play = (ayah: number, pieces: Span[]) =>
    pieces.forEach((p, k) => {
      if (k) t += TIMING.betweenPieces
      cues.push({ ayah, at: t, offset: p.start, duration: p.end - p.start })
      t += p.end - p.start
    })
  ayahs.forEach((ay, i) => {
    const clip = clips[i]
    const read = clip.read ?? [{ start: 0, end: clip.duration }]
    const readAyah = (again: boolean) => {
      const start = t
      play(i, read)
      t += TIMING.afterAyah
      scenes.push({ kind: 'ayah', start, end: t, ayah: i, again })
    }
    readAyah(false)
    // An ayah wrong as a whole, or one whose words could not be cut, is just read twice.
    ay.words.forEach((_, w) => {
      const pieces = clip.spans[w]
      if (!pieces) return
      for (let rep = 1; rep <= reps; rep++) {
        const start = t
        play(i, pieces)
        t += TIMING.betweenWords
        scenes.push({ kind: 'word', start, end: t, ayah: i, word: w, rep })
      }
    })
    readAyah(true)
    t += TIMING.afterAyahGroup
    // The pause after an ayah keeps the last thing shown on screen.
    scenes[scenes.length - 1].end = t
  })
  scenes.push({ kind: 'outro', start: t, end: t + TIMING.outro })
  return { scenes, cues, duration: t + TIMING.outro, reps }
}

/** The scene shown at `t` seconds. */
export function sceneAt(plan: VideoPlan, t: number): Scene {
  return plan.scenes.find((x) => t >= x.start && t < x.end) ?? plan.scenes[plan.scenes.length - 1]
}
