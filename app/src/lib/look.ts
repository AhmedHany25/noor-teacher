/**
 * How the app looks on this device: the new glass design over a sky (default) or the classic one.
 * Per device, like the light/dark theme; index.html reads the same keys before the first paint.
 */
import { useEffect, useState } from 'react'

export type Design = 'glass' | 'classic'
export type Sky = 'dusk' | 'night' | 'garden' | 'sea' | 'rose' | 'desert' | 'photo'
export type Accent = 'teal' | 'blue' | 'violet' | 'rose' | 'leaf' | 'amber'

export const DESIGN_KEY = 'noor-design'
export const SKY_KEY = 'noor-sky'
export const SKY_PHOTO_KEY = 'noor-sky-photo'
export const GLASS_KEY = 'noor-glass'
export const BOLD_KEY = 'noor-bold'
export const ACCENT_KEY = 'noor-accent'
export const TEXT_KEY = 'noor-text'
/** How solid the cards are, in percent: low shows more of the sky, high reads easier. */
export const GLASS_MIN = 35
export const GLASS_MAX = 95
export const GLASS_DEFAULT = 72
/** Fired on window when the look changes, so the backdrop can redraw. */
export const LOOK_EVENT = 'noor-look'

export const SKIES: { id: Sky; label: string; top: string }[] = [
  { id: 'dusk', label: 'سما المغرب', top: '#1b1f45' },
  { id: 'night', label: 'ليل', top: '#141a33' },
  { id: 'garden', label: 'أخضر', top: '#0c2b27' },
  { id: 'sea', label: 'البحر', top: '#06223a' },
  { id: 'rose', label: 'وردي', top: '#2a1533' },
  { id: 'desert', label: 'صحرا', top: '#2b1a12' },
  { id: 'photo', label: 'صورة من عندك', top: '#141a33' },
]

/** The colour of buttons, links and what is done; gold stays for what needs the teacher now. */
export const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: 'teal', label: 'تركواز', color: '#36c9ad' },
  { id: 'blue', label: 'أزرق', color: '#5aa9f5' },
  { id: 'violet', label: 'بنفسجي', color: '#a58cf5' },
  { id: 'rose', label: 'بمبي', color: '#f28bb0' },
  { id: 'leaf', label: 'أخضر', color: '#7fcf6a' },
  { id: 'amber', label: 'برتقالي', color: '#f5a25a' },
]

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export const getDesign = (): Design => (read(DESIGN_KEY) === 'classic' ? 'classic' : 'glass')

export function getSky(): Sky {
  const s = read(SKY_KEY)
  if (s === 'photo') return read(SKY_PHOTO_KEY) ? 'photo' : 'dusk'
  return SKIES.some((k) => k.id === s) ? (s as Sky) : 'dusk'
}

export const getSkyPhoto = (): string | null => read(SKY_PHOTO_KEY)

export function getGlass(): number {
  const n = Number(read(GLASS_KEY))
  return Number.isFinite(n) && n >= GLASS_MIN && n <= GLASS_MAX ? n : GLASS_DEFAULT
}

export function getAccent(): Accent {
  const a = read(ACCENT_KEY)
  return ACCENTS.some((k) => k.id === a) ? (a as Accent) : 'teal'
}

export function setAccent(a: Accent) {
  write(ACCENT_KEY, a === 'teal' ? null : a)
  applyLook()
}

export const getBold = (): boolean => read(BOLD_KEY) === '1'

/** The size of all text and icons on this device; small by default so phones show more. */
export type TextSize = 'xs' | 's' | 'm' | 'l' | 'xl'
export const TEXT_SIZES: { id: TextSize; label: string; px: number }[] = [
  { id: 'xs', label: 'صغير جدًا', px: 13 },
  { id: 's', label: 'صغير', px: 14 },
  { id: 'm', label: 'متوسط', px: 15 },
  { id: 'l', label: 'كبير', px: 16 },
  { id: 'xl', label: 'كبير جدًا', px: 18 },
]
export const TEXT_DEFAULT: TextSize = 's'
export function getTextSize(): TextSize {
  const t = read(TEXT_KEY)
  return TEXT_SIZES.some((k) => k.id === t) ? (t as TextSize) : TEXT_DEFAULT
}
export function setTextSize(t: TextSize) {
  write(TEXT_KEY, t === TEXT_DEFAULT ? null : t)
  applyLook()
}

export function setGlass(n: number) {
  write(GLASS_KEY, n === GLASS_DEFAULT ? null : String(Math.round(n)))
  applyLook()
}

export function setBold(on: boolean) {
  write(BOLD_KEY, on ? '1' : null)
  applyLook()
}

export function applyLook() {
  const root = document.documentElement
  const design = getDesign()
  root.setAttribute('data-design', design)
  root.setAttribute('data-sky', getSky())
  root.style.setProperty('--glass-alpha', String(getGlass() / 100))
  root.toggleAttribute('data-bold', getBold())
  root.setAttribute('data-accent', getAccent())
  root.style.fontSize = `${TEXT_SIZES.find((k) => k.id === getTextSize())!.px}px`
  if (design === 'glass') {
    const top = SKIES.find((k) => k.id === getSky())?.top ?? '#141a33'
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = top))
  }
  window.dispatchEvent(new Event(LOOK_EVENT))
}

export function setDesign(d: Design) {
  write(DESIGN_KEY, d === 'glass' ? null : d)
  applyLook()
}

export function setSky(s: Sky) {
  write(SKY_KEY, s === 'dusk' ? null : s)
  applyLook()
}

/** Keeps the teacher's own picture on this device. False when it does not fit in storage. */
export function setSkyPhoto(dataUrl: string): boolean {
  if (!write(SKY_PHOTO_KEY, dataUrl)) return false
  write(SKY_KEY, 'photo')
  applyLook()
  return true
}

/** Shrinks a picked image to a light JPEG (longest side 1400px) so it fits in local storage. */
export async function photoToDataUrl(file: File, max = 1400): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('الصورة دي مش هتنفع. جرّب صورة تانية.'))
      i.src = url
    })
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.78)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The current design, following changes made in Settings. */
export function useDesign(): Design {
  const [design, set] = useState(getDesign)
  useEffect(() => {
    const update = () => set(getDesign())
    window.addEventListener(LOOK_EVENT, update)
    return () => window.removeEventListener(LOOK_EVENT, update)
  }, [])
  return design
}
