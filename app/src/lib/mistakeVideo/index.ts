/**
 * Makes the mistakes video on the device: downloads each ayah's recording and its word timings, cuts the words,
 * puts the voice together, draws the frames and writes an MP4 (H.264 and AAC, what WhatsApp plays).
 * Loaded only when the teacher asks for a video, with the video library.
 */
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_LOW,
  QUALITY_MEDIUM,
} from 'mediabunny'
import {
  audioUrl,
  chapterUrl,
  LONG_AYAH,
  partsRead,
  readWindow,
  segmentsUrl,
  soundEnd,
  videoAyahs,
  videoPlan,
  videoVoice,
  wordPieces,
  type AyahClip,
  type Segment,
  type Span,
  type VideoLook,
  type VideoPlan,
  type VideoVoice,
} from '../../domain/mistakeVideo'
import { ayahWords, type QuranText } from '../../domain/mushaf'
import { firstName } from '../../domain/student'
import type { Mistake } from '../../domain/notes'
import { drawFrame, loadFrameFonts, VH, VW, type FrameText } from './frames'
import { byteRange, firstFrame, id3Size, mp3Layout, timeAt, type Mp3Layout } from './mp3'

/** `voice`: one of VIDEO_VOICES; `reps`: how many times each wrong word is said. */
export type VideoInput = { name: string; dateText: string; mistakes: Mistake[]; quran: QuranText; voice: string; reps: number; look?: VideoLook }
export type VideoProgress = { stage: 'voice' | 'video'; done: number; total: number }
export type VideoResult = { blob: Blob; duration: number; voice: string }

/** Why no video was made: no internet for the voice, or a device that cannot write a video. */
export class VideoError extends Error {
  readonly reason: 'offline' | 'unsupported' | 'empty'
  constructor(reason: 'offline' | 'unsupported' | 'empty') {
    super(reason)
    this.reason = reason
  }
}

const SR = 48000
const FPS = 15

async function get(url: string, signal?: AbortSignal, range?: [number, number]): Promise<Response> {
  let r: Response
  try {
    r = await fetch(url, { signal, headers: range ? { Range: `bytes=${range[0]}-${range[1]}` } : undefined })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new VideoError('offline')
  }
  if (!r.ok) throw new VideoError('offline')
  return r
}

/** Bytes `from`..`to` of a file; a server that sends the whole file instead is cut here. */
async function bytes(url: string, from: number, to: number, signal?: AbortSignal): Promise<Uint8Array> {
  const r = await get(url, signal, [from, to])
  const all = new Uint8Array(await r.arrayBuffer())
  return r.status === 206 ? all : all.slice(from, to + 1)
}

/** One ayah's sound and word timings (ms from its start), however the voice's recordings come. */
type AyahSound = { buffer: AudioBuffer; segments: Segment[] }

/** A surah's recording with its ayah and word timings, and how to read parts of it (asked for once a surah). */
type Chapter = { url: string; verses: Map<string, { from: number; to: number; segments: number[][] }>; layout?: Mp3Layout | null }

class Voice {
  private readonly chapters = new Map<number, Promise<Chapter>>()
  private readonly decoder = new OfflineAudioContext(1, 1, SR)
  private readonly voice: VideoVoice
  private readonly signal?: AbortSignal

  constructor(voice: VideoVoice, signal?: AbortSignal) {
    this.voice = voice
    this.signal = signal
  }

  async ayah(s: number, a: number): Promise<AyahSound> {
    if (this.voice.qc) {
      const data = (await (await get(segmentsUrl(this.voice.qc, s, a), this.signal)).json()) as { audio_files?: { url?: string; segments?: Segment[] }[] }
      const file = data.audio_files?.[0]
      if (!file?.url) throw new VideoError('offline')
      const buffer = await this.decoder.decodeAudioData(await (await get(audioUrl(file.url), this.signal)).arrayBuffer())
      return { buffer, segments: file.segments ?? [] }
    }
    const chapter = await this.chapter(s)
    const verse = chapter.verses.get(`${s}:${a}`)
    if (!verse) throw new VideoError('offline')
    const buffer = await this.cut(chapter, verse.from / 1000, verse.to / 1000)
    // The surah's timings are [position, start, end] from the start of the surah; here from the start of the ayah.
    const segments = verse.segments.filter((x) => x.length >= 3).map((x, i) => [i, x[0], x[1] - verse.from, x[2] - verse.from])
    return { buffer, segments }
  }

  private chapter(s: number): Promise<Chapter> {
    const qdc = this.voice.qdc ?? 0
    let c = this.chapters.get(s)
    if (!c) {
      c = (async () => {
        type Data = { audio_files?: { audio_url?: string; verse_timings?: { verse_key: string; timestamp_from: number; timestamp_to: number; segments?: number[][] }[] }[] }
        const data = (await (await get(chapterUrl(qdc, s), this.signal)).json()) as Data
        const file = data.audio_files?.[0]
        if (!file?.audio_url) throw new VideoError('offline')
        const verses = new Map((file.verse_timings ?? []).map((v) => [v.verse_key, { from: v.timestamp_from, to: v.timestamp_to, segments: v.segments ?? [] }]))
        return { url: file.audio_url, verses }
      })()
      this.chapters.set(s, c)
    }
    return c
  }

  /** `from`..`to` seconds of the surah's recording, asking only for those bytes when the file allows it. */
  private async cut(chapter: Chapter, from: number, to: number): Promise<AudioBuffer> {
    if (chapter.layout === undefined) {
      const start = id3Size(await bytes(chapter.url, 0, 9, this.signal))
      chapter.layout = mp3Layout(await bytes(chapter.url, start, start + 4095, this.signal), start) ?? null
    }
    if (!chapter.layout) {
      // Not a constant bitrate: the whole file, cut here.
      const all = await this.decoder.decodeAudioData(await (await get(chapter.url, this.signal)).arrayBuffer())
      return slice(all, from, to)
    }
    const [a, b] = byteRange(chapter.layout, from, to)
    const chunk = await bytes(chapter.url, a, b, this.signal)
    const p = firstFrame(chunk)
    if (p < 0) throw new VideoError('offline')
    const decoded = await this.decoder.decodeAudioData(chunk.slice(p).buffer)
    const start = timeAt(chapter.layout, a + p)
    return slice(decoded, from - start, to - start)
  }
}

/** `from`..`to` seconds of a recording, as its own recording. */
function slice(buffer: AudioBuffer, from: number, to: number): AudioBuffer {
  const a = Math.max(0, Math.round(from * buffer.sampleRate))
  const b = Math.min(buffer.length, Math.round(to * buffer.sampleRate))
  const out = new AudioBuffer({ length: Math.max(1, b - a), numberOfChannels: 1, sampleRate: buffer.sampleRate })
  out.copyToChannel(buffer.getChannelData(0).subarray(a, b), 0)
  return out
}

/** The whole voice of the video: each cue cut from its ayah's recording, with short fades so no cut clicks. */
async function mix(plan: VideoPlan, buffers: AudioBuffer[]): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(plan.duration * SR), SR)
  const fade = 0.02
  for (const c of plan.cues) {
    const src = ctx.createBufferSource()
    src.buffer = buffers[c.ayah]
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, c.at)
    gain.gain.linearRampToValueAtTime(1, c.at + fade)
    gain.gain.setValueAtTime(1, c.at + c.duration - fade)
    gain.gain.linearRampToValueAtTime(0, c.at + c.duration)
    src.connect(gain).connect(ctx.destination)
    src.start(c.at, c.offset, c.duration)
  }
  return ctx.startRendering()
}

function piece(voice: AudioBuffer, from: number, length: number): AudioBuffer {
  const out = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: SR })
  out.copyToChannel(voice.getChannelData(0).subarray(from, from + length), 0)
  return out
}

export async function makeMistakeVideo(input: VideoInput, onProgress: (p: VideoProgress) => void, signal?: AbortSignal): Promise<VideoResult> {
  const ayahs = videoAyahs(input.mistakes)
  if (!ayahs.length) throw new VideoError('empty')
  // A device that cannot write the video says so before anything is downloaded.
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') throw new VideoError('unsupported')
  const videoCodec = await getFirstEncodableVideoCodec(['avc'], { width: VW, height: VH, frameRate: FPS })
  const audioCodec = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 1, sampleRate: SR })
  if (!videoCodec || !audioCodec) throw new VideoError('unsupported')

  const chosen = videoVoice(input.voice)
  const sounds = new Voice(chosen, signal)
  const buffers: AudioBuffer[] = []
  const clips: AyahClip[] = []
  const words = ayahs.map((ay) => ayahWords(input.quran, ay.s, ay.a))
  for (const [i, ay] of ayahs.entries()) {
    onProgress({ stage: 'voice', done: i, total: ayahs.length })
    const { buffer, segments } = await sounds.ayah(ay.s, ay.a)
    buffers.push(buffer)
    const end = soundEnd(buffer.getChannelData(0), buffer.sampleRate)
    const n = words[i].length
    const pieces = (from: number, to: number) => wordPieces(segments, n, from, to, end, chosen.kids)
    // A long ayah (آية الدَّين takes minutes) is read and shown only around its wrong words: with the children,
    // the parts they repeat that hold them.
    let window: { from: number; to: number } | undefined
    let read: Span[] | undefined
    if (end > LONG_AYAH && !ay.whole && ay.words.length) {
      if (chosen.kids) ({ window, read } = partsRead(segments, end, ay) ?? {})
      else {
        window = readWindow(n, ay)
        read = pieces(window.from, window.to)
      }
    }
    if (window && read) ayahs[i] = { ...ay, window }
    clips.push({ duration: end, spans: ay.words.map((w) => pieces(w.from, w.to)), read })
  }
  onProgress({ stage: 'voice', done: ayahs.length, total: ayahs.length })
  const plan = videoPlan(ayahs, clips, input.reps)
  const voice = await mix(plan, buffers)

  const text: FrameText = {
    name: input.name,
    firstName: firstName(input.name),
    dateText: input.dateText,
    reciter: chosen.name,
    kids: !!chosen.kids,
    look: input.look ?? 'green',
    count: input.mistakes.length,
    ayahs,
    words,
  }
  await loadFrameFonts()
  const canvas = document.createElement('canvas')
  canvas.width = VW
  canvas.height = VH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new VideoError('unsupported')

  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const video = new CanvasSource(canvas, { codec: videoCodec, quality: QUALITY_LOW, keyFrameInterval: 2 })
  const audio = new AudioBufferSource({ codec: audioCodec, quality: QUALITY_MEDIUM })
  output.addVideoTrack(video, { frameRate: FPS })
  output.addAudioTrack(audio)
  await output.start()
  const frames = Math.ceil(plan.duration * FPS)
  const samples = voice.length
  let sent = 0
  try {
    for (let f = 0; f < frames; f++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const t = f / FPS
      // The voice goes a second ahead of the pictures, so the two stay together in the file.
      while (sent < samples && sent < (t + 1) * SR) {
        const len = Math.min(SR, samples - sent)
        await audio.add(piece(voice, sent, len))
        sent += len
      }
      drawFrame(ctx, t, plan, text)
      await video.add(t, 1 / FPS)
      if (f % FPS === 0) onProgress({ stage: 'video', done: f, total: frames })
    }
    while (sent < samples) {
      const len = Math.min(SR, samples - sent)
      await audio.add(piece(voice, sent, len))
      sent += len
    }
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(() => undefined)
    throw e
  }
  onProgress({ stage: 'video', done: frames, total: frames })
  if (!target.buffer) throw new VideoError('unsupported')
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), duration: plan.duration, voice: chosen.name }
}
