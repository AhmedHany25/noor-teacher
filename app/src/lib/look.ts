/**
 * How the app looks on this device: one of three looks (each with light and dark), text size and weight.
 * Per device, like the light/dark theme; index.html reads the same keys before the first paint.
 */
import { getFont, saveFont, type FontId } from './fonts'
import { useEffect, useState } from 'react'

export type Look = 'classic' | 'night' | 'paper'

export const LOOK_KEY = 'noor-look'
export const BOLD_KEY = 'noor-bold'
export const TEXT_KEY = 'noor-text'
/** Fired on window when the look changes. */
export const LOOK_EVENT = 'noor-look'

/** The swatches show the look's header, action colour and page colour. */
export const LOOKS: { id: Look; label: string; hint: string; swatches: string[] }[] = [
  { id: 'classic', label: 'الكلاسيكي', hint: 'شريط أخضر بالنجوم وخط دهبي', swatches: ['#0a6b54', '#e9b949', '#f3f5f1'] },
  { id: 'night', label: 'ليلة', hint: 'سما الليل والمآذن فوق', swatches: ['#28285a', '#127a68', '#f4f5f8'] },
  { id: 'paper', label: 'ورق المصحف', hint: 'ورق كريمي وإطار دهبي', swatches: ['#f8f3e7', '#1d5c47', '#b88a2e'] },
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

export function getLook(): Look {
  const l = read(LOOK_KEY)
  return LOOKS.some((k) => k.id === l) ? (l as Look) : 'classic'
}

export function setLook(l: Look) {
  write(LOOK_KEY, l === 'classic' ? null : l)
  applyLook()
}

export const getBold = (): boolean => read(BOLD_KEY) === '1'

export function setBold(on: boolean) {
  write(BOLD_KEY, on ? '1' : null)
  applyLook()
}

/** The size of all text and icons on this device; small by default so phones show more. */
export type TextSize = 'xs' | 's' | 'm' | 'l' | 'xl'
/** How much larger the chosen font is set, so every font reads at about the same size (see lib/fonts). */
export const fontScale = () => getFont().scale

/** The app's font: the CSS variables, the size, the mistakes picture; its files are fetched if needed. */
export function setFont(id: FontId) {
  saveFont(id)
  applyLook()
}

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

export function applyLook() {
  const root = document.documentElement
  root.setAttribute('data-look', getLook())
  root.toggleAttribute('data-bold', getBold())
  const font = getFont()
  void font.load()
  root.style.setProperty('--font-ui', font.family)
  root.style.setProperty('--font-display', font.family)
  root.style.fontSize = `${TEXT_SIZES.find((k) => k.id === getTextSize())!.px * font.scale}px`
  window.dispatchEvent(new Event(LOOK_EVENT))
}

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

/** The current look, following changes made in Settings. */
export function useLook(): Look {
  const [look, set] = useState(getLook)
  useEffect(() => {
    const update = () => set(getLook())
    window.addEventListener(LOOK_EVENT, update)
    return () => window.removeEventListener(LOOK_EVENT, update)
  }, [])
  return look
}
