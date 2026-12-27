/**
 * Reading a few seconds out of a long MP3 without downloading all of it. The children's recordings come as one
 * file per surah (البقرة is 60 MB), so the video asks the server for the bytes of one ayah only. That works for a
 * constant-bitrate MP3: each frame has the same length, so a time is a byte offset, and the first whole frame in
 * the bytes received tells exactly which time they start at.
 */

/** One MPEG audio frame (Layer III). */
export type Mp3Frame = { length: number; bitrate: number; sampleRate: number; samples: number }

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const RATES = [44100, 48000, 32000]

/** The frame whose header starts at `p`, or null when there is none there. */
export function frameAt(b: Uint8Array, p: number): Mp3Frame | null {
  if (p + 4 > b.length || b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0) return null
  const version = (b[p + 1] >> 3) & 3 // 3: MPEG-1, 2: MPEG-2, 0: MPEG-2.5
  const layer = (b[p + 1] >> 1) & 3 // 1: Layer III
  if (version === 1 || layer !== 1) return null
  const bi = b[p + 2] >> 4
  const ri = (b[p + 2] >> 2) & 3
  if (bi === 0 || bi === 15 || ri === 3) return null
  const v1 = version === 3
  const bitrate = (v1 ? BITRATES_V1 : BITRATES_V2)[bi] * 1000
  const sampleRate = RATES[ri] / (v1 ? 1 : version === 2 ? 2 : 4)
  const padding = (b[p + 2] >> 1) & 1
  return { length: Math.floor(((v1 ? 144 : 72) * bitrate) / sampleRate) + padding, bitrate, sampleRate, samples: v1 ? 1152 : 576 }
}

/** The size of the ID3 tag at the start of the file (0 when there is none). */
export function id3Size(b: Uint8Array): number {
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0
  const footer = b[5] & 0x10 ? 10 : 0
  return 10 + footer + (((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f))
}

/**
 * Where the sound of the file starts and how long each frame is. `head` holds the file's bytes from `offset`
 * (where its ID3 tag ends). Undefined when the bitrate is not constant (a «Xing» frame) or nothing is found.
 * `delay`: the encoder's silence at the start, which players skip, so times match the surah's timings.
 */
export type Mp3Layout = { audioFirst: number; frameBytes: number; frameSeconds: number; delay: number }

export function mp3Layout(head: Uint8Array, offset: number): Mp3Layout | undefined {
  const first = frameAt(head, 0)
  if (!first) return undefined
  const tag = String.fromCharCode(...head.subarray(0, Math.min(head.length, first.length)))
  if (tag.includes('Xing')) return undefined
  const info = tag.includes('Info')
  const at = info ? first.length : 0
  // The frame after the «Info» frame: that one's header can show another bitrate.
  const audio = frameAt(head, at)
  if (!audio) return undefined
  return {
    audioFirst: offset + at,
    frameBytes: ((audio.samples / 8) * audio.bitrate) / audio.sampleRate,
    frameSeconds: audio.samples / audio.sampleRate,
    delay: info ? (576 + 529) / audio.sampleRate : 0,
  }
}

/** The bytes to ask for to hear `from`..`to` seconds, with `pad` seconds more on each side. */
export function byteRange(layout: Mp3Layout, from: number, to: number, pad = 0.5): [number, number] {
  const k0 = Math.max(0, Math.floor((from - pad) / layout.frameSeconds))
  const k1 = Math.ceil((to + pad) / layout.frameSeconds)
  return [Math.max(layout.audioFirst, layout.audioFirst + Math.floor(k0 * layout.frameBytes) - 4), layout.audioFirst + Math.ceil(k1 * layout.frameBytes)]
}

/** The first frame in `chunk` that another frame follows (a lone 0xFF byte in the sound is not a frame). */
export function firstFrame(chunk: Uint8Array): number {
  for (let p = 0; p + 4 <= chunk.length; p++) {
    const f = frameAt(chunk, p)
    if (f && frameAt(chunk, p + f.length)) return p
  }
  return -1
}

/** The time (seconds) in the played file where the frame starting at byte `at` begins. */
export function timeAt(layout: Mp3Layout, at: number): number {
  return Math.round((at - layout.audioFirst) / layout.frameBytes) * layout.frameSeconds - layout.delay
}
