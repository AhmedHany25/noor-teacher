import { useState } from 'react'
import { DEFAULT_PHRASES, LETTERS, ayahRangeText } from '../../domain/board'
import type { QuranText } from '../../domain/mushaf'
import { SURAHS } from '../../domain/surahs'
import type { NoteKind } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

export type NewText = { text: string; size: number; color?: string; bg?: string }

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="board-sheet-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="board-sheet" role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="board-x" onClick={onClose} aria-label="اقفل">
            ✕
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

/** Ready text with one tap, so the keyboard never shows on the shared screen. */
export function TextSheet(props: {
  kinds: NoteKind[]
  phrases: string[]
  onPick: (t: NewText) => void
  onSavePhrase: (text: string) => void
  onRemovePhrase: (text: string) => void
  onClose: () => void
}) {
  const [free, setFree] = useState('')
  const [typing, setTyping] = useState(false)
  const own = props.phrases
  return (
    <Sheet title="حط كلام على السبورة" onClose={props.onClose}>
      <h3>أحكام</h3>
      <div className="board-chips">
        {props.kinds.map((k) => (
          <button
            key={k.text}
            type="button"
            style={{ color: k.color, background: `${k.color}1f`, borderColor: `${k.color}55` }}
            onClick={() => props.onPick({ text: k.text, size: 46, color: k.color, bg: `${k.color}1f` })}
          >
            {k.text}
          </button>
        ))}
      </div>
      <h3>كلمات</h3>
      <div className="board-chips">
        {[...DEFAULT_PHRASES, ...own].map((p, i) => (
          <span key={`${p}${i}`} className="board-chip-own">
            <button type="button" onClick={() => props.onPick({ text: p, size: 52 })}>
              {p}
            </button>
            {i >= DEFAULT_PHRASES.length && (
              <button type="button" className="board-chip-del" aria-label={`امسح «${p}» من الجاهز`} onClick={() => props.onRemovePhrase(p)}>
                ✕
              </button>
            )}
          </span>
        ))}
      </div>
      <h3>حروف</h3>
      <div className="board-letters">
        {LETTERS.map((l) => (
          <button key={l} type="button" onClick={() => props.onPick({ text: l, size: 130 })}>
            {l}
          </button>
        ))}
      </div>
      {typing ? (
        <form
          className="board-free"
          onSubmit={(e) => {
            e.preventDefault()
            if (free.trim()) props.onPick({ text: free.trim(), size: 52 })
          }}
        >
          <input autoFocus value={free} onChange={(e) => setFree(e.target.value)} placeholder="اكتب الكلام" aria-label="كلام حر" />
          <button type="submit" className="btn btn-primary" disabled={!free.trim()}>
            حطه
          </button>
          <button
            type="button"
            className="btn"
            disabled={!free.trim() || own.includes(free.trim())}
            onClick={() => {
              props.onSavePhrase(free.trim())
              setFree('')
            }}
          >
            احفظه في الجاهز
          </button>
        </form>
      ) : (
        <button type="button" className="board-type-btn" onClick={() => setTyping(true)}>
          ⌨️ كتابة حرة
          <small>الكيبورد هيظهر. الأحسن تكتب قبل الحصة وتحفظ في الجاهز</small>
        </button>
      )}
    </Sheet>
  )
}

let lastPick = { s: 1, a: 1, to: 1 }

/** An ayah (or a few) in the mushaf font, picked with lists instead of typing. */
export function AyahSheet({ quran, onPick, onClose }: { quran?: QuranText; onPick: (s: number, a: number, to: number) => void; onClose: () => void }) {
  const [s, setS] = useState(lastPick.s)
  const [a, setA] = useState(lastPick.a)
  const [to, setTo] = useState(lastPick.to)
  const count = SURAHS[s - 1][1]
  const last = Math.min(count, a + 9)
  const preview = quran ? ayahRangeText(quran, s, a, to) : '…'
  return (
    <Sheet title="حط آية" onClose={onClose}>
      <div className="board-ayah-pick">
        <label>
          السورة
          <select
            value={s}
            onChange={(e) => {
              setS(+e.target.value)
              setA(1)
              setTo(1)
            }}
          >
            {SURAHS.map(([name], i) => (
              <option key={name} value={i + 1}>
                {toArabicDigits(i + 1)}. {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          من آية
          <select
            value={a}
            onChange={(e) => {
              setA(+e.target.value)
              setTo(+e.target.value)
            }}
          >
            {Array.from({ length: count }, (_, i) => (
              <option key={i} value={i + 1}>
                {toArabicDigits(i + 1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          لحد آية
          <select value={to} onChange={(e) => setTo(+e.target.value)}>
            {Array.from({ length: last - a + 1 }, (_, i) => (
              <option key={i} value={a + i}>
                {toArabicDigits(a + i)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="board-ayah-preview">{preview}</p>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!quran}
        onClick={() => {
          lastPick = { s, a, to }
          onPick(s, a, to)
        }}
      >
        حط على السبورة
      </button>
    </Sheet>
  )
}
