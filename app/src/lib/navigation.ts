import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'

/** Back to the page the teacher came from; `fallback` when the app was opened right here. */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => {
    // The browser history index is exact; without one (tests), use the entry key.
    const idx = (window.history.state as { idx?: number } | null)?.idx
    const canGoBack = typeof idx === 'number' ? idx > 0 : key !== 'default'
    if (canGoBack) navigate(-1)
    else navigate(fallback, { replace: true })
  }
}

/** State that comes back when the teacher returns to this page (filters, the chosen tab…). */
export function useEntryState<T>(name: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { key } = useLocation()
  const id = `noor-entry:${key}:${name}`
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = key === 'default' ? null : sessionStorage.getItem(id)
      if (saved !== null) return JSON.parse(saved) as T
    } catch {
      // start fresh
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  useEffect(() => {
    if (key === 'default') return
    try {
      sessionStorage.setItem(id, JSON.stringify(value))
    } catch {
      // not remembered
    }
  }, [id, key, value])
  return [value, setValue]
}

const scrolls = new Map<string, number>()

/** Going back returns to the same place in the list; a new page starts at the top (unless it replaced this one with `state: { stay: true }`). */
export function useScrollMemory() {
  const { key, pathname, state } = useLocation()
  const stay = useNavigationType() === 'REPLACE' && !!(state as { stay?: boolean } | null)?.stay
  useEffect(() => {
    if (stay) scrolls.set(key, window.scrollY)
    const wanted = scrolls.get(key) ?? 0
    let tries = 0
    let frame = 0
    const restore = () => {
      // Wait for the list to be drawn before scrolling to a place inside it.
      const ready = document.documentElement.scrollHeight >= wanted + window.innerHeight
      if (ready || tries++ > 30) window.scrollTo(0, wanted)
      else frame = requestAnimationFrame(restore)
    }
    if (!stay) frame = requestAnimationFrame(restore)
    const onScroll = () => scrolls.set(key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [key, pathname, stay])
}
