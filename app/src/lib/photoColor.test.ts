import { describe, expect, it } from 'vitest'
import { coloursFrom, contrast, mainColour } from './photoColor'

const pixels = (...cs: [number, number, number, number][]) => new Uint8ClampedArray(cs.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat()))

describe('photo colours', () => {
  it('finds the main colour, ignoring greys, near-black and near-white', () => {
    const c = mainColour(pixels([30, 90, 200, 50], [240, 240, 240, 200], [10, 10, 10, 200], [200, 60, 40, 10]))
    const [r, , b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
    expect(b).toBeGreaterThan(r)
    expect(mainColour(pixels([128, 128, 128, 100]))).toBe('#4a6b60')
  })

  it('makes every colour readable in light and dark', () => {
    for (const c of ['#ffe066', '#a0d8ff', '#1a1a40', '#ff3366', '#4a6b60']) {
      const x = coloursFrom(c)
      expect(contrast(x.light, '#ffffff')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(x.dark, '#0b1411')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(x.dark, '#14231e')).toBeGreaterThanOrEqual(4.5)
    }
  })
})
