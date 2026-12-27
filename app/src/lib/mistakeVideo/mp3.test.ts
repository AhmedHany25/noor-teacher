import { describe, expect, it } from 'vitest'
import { byteRange, firstFrame, frameAt, id3Size, mp3Layout, timeAt } from './mp3'

/** A frame header: MPEG-1 Layer III, 44.1 kHz, mono, at the given bitrate index (1: 32 kbps, 4: 56 kbps). */
const header = (bitrate: number, padding = 0) => [0xff, 0xfb, (bitrate << 4) | (padding << 1), 0xc4]

/** An «Info» frame (constant bitrate, 56 kbps: 182 bytes) followed by a 32 kbps frame, as the children's files start. */
function head(tag = 'Info'): Uint8Array {
  const b = new Uint8Array(400)
  b.set(header(4), 0)
  b.set([...tag].map((c) => c.charCodeAt(0)), 21)
  b.set(header(1), 182)
  b.set(header(1), 286)
  return b
}

describe('reading part of a long MP3', () => {
  it('reads frame headers and the ID3 tag', () => {
    expect(frameAt(new Uint8Array(header(1)), 0)).toEqual({ length: 104, bitrate: 32000, sampleRate: 44100, samples: 1152 })
    expect(frameAt(new Uint8Array(header(1, 1)), 0)?.length).toBe(105)
    // MPEG-2, 64 kbps, 22.05 kHz.
    expect(frameAt(new Uint8Array([0xff, 0xf3, 0x80, 0xc4]), 0)).toEqual({ length: 208, bitrate: 64000, sampleRate: 22050, samples: 576 })
    expect(frameAt(new Uint8Array([0xff, 0x00, 0x10, 0xc4]), 0)).toBeNull()
    expect(id3Size(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0x4e]))).toBe(88)
    expect(id3Size(new Uint8Array(header(1)))).toBe(0)
  })

  it('finds where the sound starts after the «Info» frame, and the bytes of a few seconds', () => {
    const layout = mp3Layout(head(), 88)
    expect(layout).toMatchObject({ audioFirst: 270, frameSeconds: 1152 / 44100, delay: 1105 / 44100 })
    expect(layout?.frameBytes).toBeCloseTo(104.49, 2)
    if (!layout) return
    const [a, b] = byteRange(layout, 120.453, 141.289)
    // Half a second more on each side: 4000 bytes a second at 32 kbps.
    expect(a).toBeGreaterThan(270 + 119.9 * 4000)
    expect(a).toBeLessThan(270 + 120 * 4000)
    expect(b).toBeGreaterThan(270 + 141.7 * 4000)
    // The frame that starts at a byte begins at its frame's time, less the encoder's silence at the start.
    expect(timeAt(layout, 270 + Math.round(4611 * layout.frameBytes))).toBeCloseTo(4611 * (1152 / 44100) - 1105 / 44100, 6)
    // A file of changing bitrate cannot be read in parts.
    expect(mp3Layout(head('Xing'), 88)).toBeUndefined()
  })

  it('starts at the first frame that another frame follows', () => {
    const chunk = new Uint8Array(300)
    chunk.set([0xff, 0xfb, 0x10, 0xc4], 3) // a lone header-like byte run in the sound
    chunk.set(header(1), 40)
    chunk.set(header(1), 144)
    expect(firstFrame(chunk)).toBe(40)
    expect(firstFrame(new Uint8Array(50))).toBe(-1)
  })
})
