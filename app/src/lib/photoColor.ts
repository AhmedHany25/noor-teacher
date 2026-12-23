/** Colours from a background photo, made readable: pure functions, no DOM (tested on their own). */

type RGB = [number, number, number]

const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
export const parseHex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB

function lum([r, g, b]: RGB) {
  const ch = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}
/** WCAG contrast ratio of two colours. */
export function contrast(a: string, b: string) {
  const [x, y] = [lum(parseHex(a)), lum(parseHex(b))].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

function toHsl([r, g, b]: RGB): RGB {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h * 60, s, l]
}
function fromHsl([h, s, l]: RGB): RGB {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}
const withL = (c: string, l: number) => {
  const [h, s] = toHsl(parseHex(c))
  return hex(fromHsl([h, Math.min(s, 0.75), l]))
}

/**
 * The photo's main colour from its pixels (RGBA, as from a canvas): the most common hue among
 * coloured pixels, weighted by how colourful they are; grey photos give a calm green-grey.
 */
export function mainColour(px: Uint8ClampedArray): string {
  const buckets = new Map<number, { w: number; r: number; g: number; b: number }>()
  for (let i = 0; i < px.length; i += 4) {
    const c: RGB = [px[i], px[i + 1], px[i + 2]]
    const [h, s, l] = toHsl(c)
    if (s < 0.18 || l < 0.12 || l > 0.9) continue
    const w = s * (1 - Math.abs(l - 0.5))
    const key = Math.floor(h / 20)
    const x = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 }
    x.w += w
    x.r += c[0] * w
    x.g += c[1] * w
    x.b += c[2] * w
    buckets.set(key, x)
  }
  const best = [...buckets.values()].sort((a, b) => b.w - a.w)[0]
  if (!best || best.w < 2) return '#4a6b60'
  return hex([best.r / best.w, best.g / best.w, best.b / best.w])
}

export type PhotoColours = { light: string; lightStrong: string; lightSoft: string; band: string; dark: string; darkStrong: string; darkSoft: string; darkBand: string }

/**
 * App colours from the photo's colour, each checked for reading: white text on the light-theme
 * colour and dark text on the dark-theme colour at 4.5:1 at least (WCAG AA).
 */
export function coloursFrom(c: string): PhotoColours {
  let l = 0.42
  while (contrast(withL(c, l), '#ffffff') < 4.6 && l > 0.08) l -= 0.02
  let d = 0.6
  while ((contrast(withL(c, d), '#0b1411') < 4.6 || contrast(withL(c, d), '#14231e') < 4.6) && d < 0.92) d += 0.02
  return {
    light: withL(c, l),
    lightStrong: withL(c, Math.max(0.06, l - 0.08)),
    lightSoft: withL(c, 0.93),
    band: withL(c, Math.max(0.06, l - 0.04)),
    dark: withL(c, d),
    darkStrong: withL(c, Math.min(0.95, d + 0.1)),
    darkSoft: withL(c, 0.16),
    darkBand: withL(c, 0.2),
  }
}
