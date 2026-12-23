/**
 * A background photo for this device: kept full size in the browser's file storage (IndexedDB, not the
 * small text storage that forced the old version to shrink it), sized to this screen's real pixels,
 * shown in the page headers or faintly behind the pages, never under the text itself.
 */
import { useEffect, useState } from 'react'
import { coloursFrom, mainColour, type PhotoColours } from './photoColor'

export type PhotoMode = 'header' | 'page'
export type PhotoSettings = { mode: PhotoMode; colours: boolean; main: string; w: number; h: number }

const KEY = 'noor-photo'
const DB = 'noor-media'
const STORE = 'files'
export const PHOTO_EVENT = 'noor-photo'

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const req = run(d.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

export function getPhotoSettings(): PhotoSettings | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PhotoSettings | null
    return s && (s.mode === 'header' || s.mode === 'page') ? s : null
  } catch {
    return null
  }
}

/** The longest side the photo needs on this screen: its real pixels, between 1600 and 3200. */
export function targetSide() {
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  return Math.round(Math.min(3200, Math.max(1600, Math.max(screen.width, screen.height) * dpr)))
}

/** Reads the photo (turned the right way up), sizes it for the screen without ever enlarging it, and finds its colour. */
export async function preparePhoto(file: File): Promise<{ blob: Blob; main: string; w: number; h: number }> {
  if (!file.type.startsWith('image/')) throw new Error('اختار صورة (JPG أو PNG أو WebP).')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('الصورة دي مش هتنفع. جرّب صورة تانية.')
  }
  const scale = Math.min(1, targetSide() / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, 0, 0, w, h)
  const small = document.createElement('canvas')
  small.width = 48
  small.height = 48
  const sg = small.getContext('2d')!
  sg.drawImage(bmp, 0, 0, 48, 48)
  const main = mainColour(sg.getImageData(0, 0, 48, 48).data)
  bmp.close()
  const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.92))
  const blob = (await encode('image/webp')) ?? (await encode('image/jpeg'))
  if (!blob) throw new Error('ماعرفتش أحفظ الصورة. جرّب صورة تانية.')
  return { blob, main, w, h }
}

export async function savePhoto(p: { blob: Blob; main: string; w: number; h: number }, mode: PhotoMode, colours: boolean) {
  await tx('readwrite', (s) => s.put(p.blob, 'bg'))
  localStorage.setItem(KEY, JSON.stringify({ mode, colours, main: p.main, w: p.w, h: p.h } satisfies PhotoSettings))
  await applyPhoto()
}

export async function updatePhotoSettings(change: Partial<Pick<PhotoSettings, 'mode' | 'colours'>>) {
  const s = getPhotoSettings()
  if (!s) return
  localStorage.setItem(KEY, JSON.stringify({ ...s, ...change }))
  await applyPhoto()
}

export async function removePhoto() {
  localStorage.removeItem(KEY)
  try {
    await tx('readwrite', (s) => s.delete('bg'))
  } catch {
    // nothing stored
  }
  await applyPhoto()
}

let url = ''
const VARS: [keyof PhotoColours, string][] = [
  ['light', '--pa'],
  ['lightStrong', '--pa-strong'],
  ['lightSoft', '--pa-soft'],
  ['band', '--pa-band'],
  ['dark', '--pad'],
  ['darkStrong', '--pad-strong'],
  ['darkSoft', '--pad-soft'],
  ['darkBand', '--pad-band'],
]

/** Puts the saved photo (and its colours, if chosen) on the page; removes them when there is none. */
export async function applyPhoto() {
  const root = document.documentElement
  const s = getPhotoSettings()
  let blob: Blob | undefined
  if (s) {
    try {
      blob = await tx<Blob | undefined>('readonly', (st) => st.get('bg'))
    } catch {
      blob = undefined
    }
  }
  if (url) URL.revokeObjectURL(url)
  url = ''
  if (!s || !blob) {
    root.removeAttribute('data-photo')
    root.removeAttribute('data-photo-colours')
    root.style.removeProperty('--photo')
    for (const [, v] of VARS) root.style.removeProperty(v)
  } else {
    url = URL.createObjectURL(blob)
    root.style.setProperty('--photo', `url("${url}")`)
    root.setAttribute('data-photo', s.mode)
    if (s.colours) {
      const c = coloursFrom(s.main)
      for (const [k, v] of VARS) root.style.setProperty(v, c[k])
      root.setAttribute('data-photo-colours', '')
    } else {
      root.removeAttribute('data-photo-colours')
    }
  }
  window.dispatchEvent(new Event(PHOTO_EVENT))
}

/** The saved photo's settings, following changes. */
export function usePhoto(): PhotoSettings | null {
  const [s, set] = useState(getPhotoSettings)
  useEffect(() => {
    const update = () => set(getPhotoSettings())
    window.addEventListener(PHOTO_EVENT, update)
    return () => window.removeEventListener(PHOTO_EVENT, update)
  }, [])
  return s
}

/** The photo on screen now (an object URL), for a preview. */
export const photoUrl = () => url
