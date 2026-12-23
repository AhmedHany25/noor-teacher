import { useEffect, useState } from 'react'
import { TAFSIRS, tafsirOf, wordMeanings, type TafsirId, type WordMeaning } from '../domain/meanings'
import { surahName } from '../domain/quran'
import { toArabicDigits } from '../lib/format'

type View = TafsirId | 'words'
const VIEWS: [View, string][] = [
  ['mukhtasar', 'للأطفال: المختصر'],
  ['muyassar', 'الميسّر'],
  ['words', 'الكلمات الصعبة'],
]
const KEY = (young: boolean) => `noor-tafsir-${young ? 'kid' : 'big'}`
function savedView(young: boolean): View {
  const v = localStorage.getItem(KEY(young)) as View | null
  return v && VIEWS.some(([k]) => k === v) ? v : young ? 'mukhtasar' : 'muyassar'
}

/**
 * The ayah's meaning: المختصر (short and plain, for children), التفسير الميسّر, or its hard words.
 * A child starts on المختصر, an older student on الميسّر; the teacher's last pick is kept for each.
 */
export function Muyassar({ s, a, onUse, young = true }: { s: number; a: number; onUse?: (text: string) => void; young?: boolean }) {
  const [view, setView] = useState<View>(() => savedView(young))
  const [state, setState] = useState<{ key: string; text?: string; words?: WordMeaning[]; failed?: boolean }>({ key: '' })
  const key = `${view}:${s}:${a}`
  useEffect(() => {
    let off = false
    const p = view === 'words' ? wordMeanings(s, a, a).then((words) => ({ words })) : tafsirOf(view, s, a).then((text) => ({ text }))
    p.then((x) => !off && setState({ key, ...x })).catch(() => !off && setState({ key, failed: true }))
    return () => {
      off = true
    }
  }, [view, s, a, key])
  const now = state.key === key ? state : { key }
  const pick = (v: View) => {
    setView(v)
    localStorage.setItem(KEY(young), v)
  }
  return (
    <div className="muyassar" aria-live="polite">
      <div className="tf-views" role="group" aria-label={`تفسير ${surahName(s)} ${toArabicDigits(a)}`}>
        {VIEWS.map(([k, label]) => (
          <button key={k} type="button" className="ap-chip" aria-pressed={view === k} onClick={() => pick(k)}>
            {label}
          </button>
        ))}
      </div>
      <span className="field-hint">
        {surahName(s)} {toArabicDigits(a)}
        {view !== 'words' && `، ${TAFSIRS[view].hint}`}
      </span>
      {now.failed ? (
        <p>مقدرتش أجيب التفسير. اتأكد من النت.</p>
      ) : view === 'words' ? (
        now.words ? (
          now.words.length ? (
            <ul className="tf-words">
              {now.words.map((w) => (
                <li key={w.word}>
                  <b className="is-quran">{w.word}</b>: {w.meaning}
                </li>
              ))}
            </ul>
          ) : (
            <p>مفيش كلمات صعبة في الآية دي.</p>
          )
        ) : (
          <p>بيحمّل…</p>
        )
      ) : (
        <p>{now.text || (now.text === '' ? 'مفيش تفسير للآية دي.' : 'بيحمّل…')}</p>
      )}
      {onUse && view !== 'words' && now.text && (
        <button type="button" className="btn btn-quiet" onClick={() => onUse(now.text!)}>
          حطه في المعنى وعدّله
        </button>
      )}
    </div>
  )
}
