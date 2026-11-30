import { useState } from 'react'

/** A page's look, remembered on this device (the phone and the computer can differ). The first view is the default. */
export function useSavedView<T extends string>(key: string, views: { id: T }[]): [T, (v: T) => void] {
  const [view, setView] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return (views.find((v) => v.id === saved) ?? views[0]).id
    } catch {
      return views[0].id
    }
  })
  return [
    view,
    (v) => {
      setView(v)
      try {
        localStorage.setItem(key, v)
      } catch {
        // Private mode: the choice lasts until the page closes.
      }
    },
  ]
}
