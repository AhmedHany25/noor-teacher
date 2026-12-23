import { useEffect, useState } from 'react'
import { muyassarUrl, plainTafsir } from '../domain/recitation'
import { surahName } from '../domain/quran'
import { toArabicDigits } from '../lib/format'

/** The ayah's meaning from التفسير الميسّر (quran.com), to help write a short meaning; one tap copies it. */
export function Muyassar({ s, a, onUse }: { s: number; a: number; onUse?: (text: string) => void }) {
  const [state, setState] = useState<{ key: string; text?: string; failed?: boolean }>({ key: '' })
  const key = `${s}:${a}`
  useEffect(() => {
    let off = false
    fetch(muyassarUrl(s, a))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { tafsir?: { text?: string } }) => !off && setState({ key, text: plainTafsir(j.tafsir?.text ?? '') }))
      .catch(() => !off && setState({ key, failed: true }))
    return () => {
      off = true
    }
  }, [s, a, key])
  const now = state.key === key ? state : { key }
  return (
    <div className="muyassar" aria-live="polite">
      <span className="field-hint">
        التفسير الميسّر: {surahName(s)} {toArabicDigits(a)}
      </span>
      <p>{now.failed ? 'مقدرتش أجيب التفسير. اتأكد من النت.' : (now.text ?? 'بيحمّل…')}</p>
      {onUse && now.text && (
        <button type="button" className="btn btn-quiet" onClick={() => onUse(now.text!)}>
          حطه في المعنى وعدّله
        </button>
      )}
    </div>
  )
}
