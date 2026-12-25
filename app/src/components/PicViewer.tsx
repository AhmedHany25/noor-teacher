import { useEffect, useRef, useState } from 'react'
import { surahName } from '../domain/quran'
import type { PicSlide } from '../domain/tafsirPics'
import { toArabicDigits } from '../lib/format'

/**
 * The illustrated tafsir on the whole screen, one picture at a time: arrows, a swipe or the keyboard move on,
 * the ayah is named under it, with the teacher's words where they wrote some. Good for sharing on Zoom.
 */
export function PicViewer({ slides, start = 0, onClose }: { slides: PicSlide[]; start?: number; onClose: () => void }) {
  const [i, setI] = useState(Math.min(start, slides.length - 1))
  const touch = useRef<number | null>(null)
  const go = (d: number) => setI((x) => Math.min(slides.length - 1, Math.max(0, x + d)))
  useEffect(() => {
    // Right to left: the next picture is to the left.
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') go(1)
      else if (e.key === 'ArrowRight') go(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
    // go only uses the setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose])
  const x = slides[i]
  if (!x) return null
  const name = `${surahName(x.s)}، آية ${toArabicDigits(x.a)}${x.parts > 1 ? ` (${toArabicDigits(x.part)} من ${toArabicDigits(x.parts)})` : ''}`
  return (
    <div className="pic-viewer" role="dialog" aria-label="التفسير المصوّر">
      <div className="pic-top">
        <span>
          {name}
          <small>
            صورة {toArabicDigits(i + 1)} من {toArabicDigits(slides.length)}
          </small>
        </span>
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          اقفل
        </button>
      </div>
      <div
        className="pic-stage"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return
          const dx = e.changedTouches[0].clientX - touch.current
          touch.current = null
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
        }}
      >
        {x.src ? <img src={x.src} alt={`التفسير المصوّر: ${name}`} /> : <p className="pic-only-text">{x.text}</p>}
      </div>
      {x.src && x.text && <p className="pic-text">{x.text}</p>}
      <div className="pic-nav">
        <button type="button" className="btn btn-quiet" disabled={i === 0} onClick={() => go(-1)}>
          اللي قبلها
        </button>
        <button type="button" className="btn btn-primary" disabled={i === slides.length - 1} onClick={() => go(1)}>
          اللي بعدها
        </button>
      </div>
    </div>
  )
}
