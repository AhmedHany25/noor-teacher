import { useState } from 'react'
import { DEFAULT_PHRASES, LETTERS, ayahRangeText } from '../../domain/board'
import { BOARD_THEMES } from '../../domain/boardThemes'
import type { Student } from '../../domain/student'
import type { QuranText } from '../../domain/mushaf'
import { SURAHS } from '../../domain/surahs'
import { NOTE_COLORS, type NoteKind } from '../../domain/tajweed'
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
  /** The teacher's own rules (also used in the mushaf), which can be removed here. */
  ownKinds: NoteKind[]
  phrases: string[]
  onPick: (t: NewText) => void
  onAddKind: (k: NoteKind) => void
  onRemoveKind: (text: string) => void
  onSavePhrase: (text: string) => void
  onRemovePhrase: (text: string) => void
  onClose: () => void
}) {
  const [free, setFree] = useState('')
  const [typing, setTyping] = useState(false)
  const [adding, setAdding] = useState<'kind' | 'word' | null>(null)
  const [newText, setNewText] = useState('')
  const [newColor, setNewColor] = useState(NOTE_COLORS[0])
  const own = props.phrases
  const isOwnKind = (t: string) => props.ownKinds.some((k) => k.text.trim() === t)
  const addNew = () => {
    const t = newText.trim()
    if (!t) return
    if (adding === 'kind') props.onAddKind({ text: t, color: newColor })
    else if (!own.includes(t)) props.onSavePhrase(t)
    setNewText('')
    setAdding(null)
  }
  const addForm = (what: 'kind' | 'word') =>
    adding === what && (
      <form
        className="board-add"
        onSubmit={(e) => {
          e.preventDefault()
          addNew()
        }}
      >
        <input
          autoFocus
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder={what === 'kind' ? 'مثلًا: مد عارض للسكون' : 'مثلًا: شاطر يا بطل'}
          aria-label={what === 'kind' ? 'اسم الحكم' : 'الكلمة'}
        />
        {what === 'kind' &&
          NOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`board-color${newColor === c ? ' on' : ''}`}
              style={{ background: c }}
              onClick={() => setNewColor(c)}
              aria-label="لون الحكم"
              aria-pressed={newColor === c}
            />
          ))}
        <button type="submit" className="btn btn-primary" disabled={!newText.trim()}>
          أضف
        </button>
        <button type="button" className="btn" onClick={() => setAdding(null)}>
          إلغاء
        </button>
      </form>
    )
  return (
    <Sheet title="حط كلام على السبورة" onClose={props.onClose}>
      <h3>أحكام</h3>
      <div className="board-chips">
        {props.kinds.map((k) => (
          <span key={k.text} className="board-chip-own">
            <button
              type="button"
              style={{ color: k.color, background: `${k.color}1f`, borderColor: `${k.color}55` }}
              onClick={() => props.onPick({ text: k.text, size: 46, color: k.color, bg: `${k.color}1f` })}
            >
              {k.text}
            </button>
            {isOwnKind(k.text.trim()) && (
              <button type="button" className="board-chip-del" aria-label={`امسح حكم «${k.text}»`} onClick={() => props.onRemoveKind(k.text.trim())}>
                ✕
              </button>
            )}
          </span>
        ))}
        <button type="button" className="board-plus" onClick={() => setAdding('kind')}>
          ＋ حكم
        </button>
      </div>
      {addForm('kind')}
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
        <button type="button" className="board-plus" onClick={() => setAdding('word')}>
          ＋ كلمة
        </button>
      </div>
      {addForm('word')}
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

/** The board's looks, the calm ones and the ones for children, each shown as a small page. */
export function ThemeSheet({ current, onPick, onClose }: { current: string; onPick: (id: string) => void; onClose: () => void }) {
  const group = (kids: boolean) => (
    <div className="board-themes">
      {BOARD_THEMES.filter((t) => !!t.kids === kids).map((t) => (
        <button key={t.id} type="button" className={`board-theme${t.id === current ? ' on' : ''}`} onClick={() => onPick(t.id)} aria-pressed={t.id === current}>
          <span className="board-theme-paper">
            <span className="board-theme-mini" style={{ background: t.paper, boxShadow: t.frame }}>
              <b style={{ color: t.pens[0] }}>أ ب ت</b>
              <span className="board-theme-pens">
                {t.pens.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              {t.deco?.map((d) => (
                <span key={d.e + d.x} className="board-deco" style={{ left: d.x, top: d.y, fontSize: d.s }}>
                  {d.e}
                </span>
              ))}
            </span>
          </span>
          {t.name}
        </button>
      ))}
    </div>
  )
  return (
    <Sheet title="شكل السبورة" onClose={onClose}>
      <h3>هادية</h3>
      {group(false)}
      <h3>للأطفال 🎈</h3>
      {group(true)}
      <p className="board-sheet-note">ألوان القلم بتتغير مع الشكل، واللي اتكتب بيتلوّن بيها لوحده.</p>
    </Sheet>
  )
}

/** Switch to another student's board, or the shared one, without leaving the board. */
export function StudentSheet(props: { students: Student[]; current: string | null; withBoards: string[]; onPick: (id: string | null) => void; onClose: () => void }) {
  const list = [...props.students].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  return (
    <Sheet title="سبورة مين؟" onClose={props.onClose}>
      <div className="board-people">
        <button type="button" className={props.current === null ? 'on' : ''} onClick={() => props.onPick(null)}>
          <b>🧑‍🏫</b> السبورة العامة
          {props.withBoards.includes('general') && <small>فيها شرح</small>}
        </button>
        {list.map((s) => (
          <button key={s.id} type="button" className={props.current === s.id ? 'on' : ''} onClick={() => props.onPick(s.id)}>
            <b>{s.name.trim().charAt(0)}</b> {s.name}
            {props.withBoards.includes(s.id) && <small>فيها شرح</small>}
          </button>
        ))}
      </div>
      <p className="board-sheet-note">كل طالب ليه سبورة بتتحفظ معاه، وترجع لها في الحصة الجاية.</p>
    </Sheet>
  )
}
