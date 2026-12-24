import { useEffect, useMemo, useRef, useState } from 'react'
import { ayahCount, surahName } from '../domain/quran'
import { recentSurahs, rememberSurah, searchSurahs } from '../domain/surahSearch'
import { toArabicDigits } from '../lib/format'

const label = (n: number) => `${toArabicDigits(n)}. ${surahName(n)}`

/**
 * Picks a surah: a tap opens a search (a name, part of one, another name like «عم», or its number), with the surahs
 * picked last on this device on top. Takes the place of a long list of 114.
 */
export function SurahPicker({
  value,
  onChange,
  ariaLabel = 'السورة',
  placeholder = 'اختر السورة',
  className = '',
}: {
  value?: number
  onChange: (n: number) => void
  ariaLabel?: string
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`surah-pick ${className}`} aria-label={ariaLabel} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={value ? '' : 'is-empty'}>{value ? label(value) : placeholder}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <SurahSearch
          title={ariaLabel}
          onClose={() => setOpen(false)}
          onPick={(n) => {
            rememberSurah(n)
            onChange(n)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

function SurahSearch({ title, onPick, onClose }: { title: string; onPick: (n: number) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [recent] = useState(recentSurahs)
  const found = useMemo(() => searchSurahs(q), [q])
  useEffect(() => {
    input.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  return (
    <div className="sheet-overlay surah-overlay" onClick={onClose}>
      <div className="sheet-body surah-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          className="surah-search"
          type="search"
          aria-label="دوّر على سورة"
          placeholder="اكتب اسم السورة أو رقمها"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && found[0]) {
              e.preventDefault()
              onPick(found[0])
            }
          }}
        />
        {!q.trim() && recent.length > 0 && (
          <div className="surah-recent" role="group" aria-label="آخر اختياراتك">
            {recent.map((n) => (
              <button key={n} type="button" className="chip" onClick={() => onPick(n)}>
                {surahName(n)}
              </button>
            ))}
          </div>
        )}
        <ul className="surah-results" role="listbox" aria-label="السور">
          {found.map((n) => (
            <li key={n}>
              <button type="button" role="option" aria-selected={false} onClick={() => onPick(n)}>
                <span>{label(n)}</span>
                <small>{toArabicDigits(ayahCount(n))} آية</small>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="surah-none">مفيش سورة بالاسم ده.</li>}
        </ul>
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </div>
  )
}
