import { useState } from 'react'
import { DEFAULT_PHRASES, LETTERS, ayahPieces, ayahRangeText } from '../../domain/board'
import { GHUNNA, NO_GHUNNA } from '../../domain/boardLessons'
import { BOARD_THEMES } from '../../domain/boardThemes'
import type { BoardLesson } from '../../domain/boardLessons'
import type { Student } from '../../domain/student'
import type { QuranText } from '../../domain/mushaf'
import { SURAHS } from '../../domain/surahs'
import { NOTE_COLORS, type NoteKind } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

/** `keep`: typed text, so the sheet (and the phone keyboard) stays open for the next words. */
export type NewText = { text: string; size: number; color?: string; bg?: string; keep?: boolean }

/** Buttons next to a typing field must not take the focus, or the phone keyboard closes. */
const keepFocus = { onPointerDown: (e: React.PointerEvent) => e.preventDefault(), onMouseDown: (e: React.MouseEvent) => e.preventDefault() }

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
  const [done, setDone] = useState('')
  const own = props.phrases
  const isOwnKind = (t: string) => props.ownKinds.some((k) => k.text.trim() === t)
  const addNew = () => {
    const t = newText.trim()
    if (!t) return
    if (adding === 'kind') props.onAddKind({ text: t, color: newColor })
    else if (!own.includes(t)) props.onSavePhrase(t)
    // The field stays open (with the keyboard) for the next one, until the teacher closes it.
    setNewText('')
    setDone(`اتضافت «${t}» ✓`)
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
          enterKeyHint="send"
          value={newText}
          onChange={(e) => (setNewText(e.target.value), setDone(''))}
          placeholder={what === 'kind' ? 'مثلًا: مد عارض للسكون' : 'مثلًا: شاطر يا بطل'}
          aria-label={what === 'kind' ? 'اسم الحكم' : 'الكلمة'}
        />
        {what === 'kind' &&
          NOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              {...keepFocus}
              className={`board-color${newColor === c ? ' on' : ''}`}
              style={{ background: c }}
              onClick={() => setNewColor(c)}
              aria-label="لون الحكم"
              aria-pressed={newColor === c}
            />
          ))}
        <button type="submit" {...keepFocus} className="btn btn-primary" disabled={!newText.trim()}>
          أضف
        </button>
        <button type="button" className="btn" onClick={() => (setAdding(null), setDone(''))}>
          خلاص
        </button>
        {done && <small className="board-done">{done}</small>}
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
            if (!free.trim()) return
            props.onPick({ text: free.trim(), size: 52, keep: true })
            setDone(`اتحطت «${free.trim()}» على السبورة ✓`)
            setFree('')
          }}
        >
          <input autoFocus enterKeyHint="send" value={free} onChange={(e) => (setFree(e.target.value), setDone(''))} placeholder="اكتب الكلام" aria-label="كلام حر" />
          <button type="submit" {...keepFocus} className="btn btn-primary" disabled={!free.trim()}>
            حطه
          </button>
          <button
            type="button"
            {...keepFocus}
            className="btn"
            disabled={!free.trim() || own.includes(free.trim())}
            onClick={() => {
              props.onSavePhrase(free.trim())
              setFree('')
            }}
          >
            احفظه في الجاهز
          </button>
          {done && <small className="board-done">{done}</small>}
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
/** Words of one ayah coloured in the sheet, and whether only those are shown (`from`…`until`). */
export type AyahWords = { marks: { w: number; c: string }[]; from?: number; until?: number }
const WORD_COLORS = [GHUNNA, NO_GHUNNA, '#e11d48', '#ea580c']

export function AyahSheet({ quran, onPick, onClose }: { quran?: QuranText; onPick: (s: number, a: number, to: number, words?: AyahWords) => void; onClose: () => void }) {
  const [marks, setMarks] = useState<{ w: number; c: string }[]>([])
  const [color, setColor] = useState(GHUNNA)
  const [only, setOnly] = useState(false)
  const [s, setS] = useState(lastPick.s)
  const [a, setA] = useState(lastPick.a)
  const [to, setTo] = useState(lastPick.to)
  const count = SURAHS[s - 1][1]
  const last = Math.min(count, a + 9)
  const single = to === a
  const marked = marks.map((m) => m.w)
  const words: AyahWords | undefined = single && marks.length ? { marks, ...(only ? { from: Math.min(...marked), until: Math.max(...marked) } : {}) } : undefined
  const pieces = quran && single ? ayahPieces(quran, { s, a, ...words }).pieces : null
  const preview = !quran
    ? '…'
    : pieces
      ? pieces.map((p, i) => (
          <span key={i}>
            {i > 0 && ' '}
            {p.c ? (
              <span className="board-mark" style={{ background: `${p.c}26`, color: p.c }}>
                {p.text}
              </span>
            ) : (
              p.text
            )}
          </span>
        ))
      : ayahRangeText(quran, s, a, to)
  const allWords = quran && single ? ayahPieces(quran, { s, a }).pieces : []
  const toggle = (w: number) =>
    setMarks((list) => (list.some((m) => m.w === w && m.c === color) ? list.filter((m) => m.w !== w) : [...list.filter((m) => m.w !== w), { w, c: color }]))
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
              setMarks([])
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
              setMarks([])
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
          <select value={to} onChange={(e) => (setTo(+e.target.value), setMarks([]))}>
            {Array.from({ length: last - a + 1 }, (_, i) => (
              <option key={i} value={a + i}>
                {toArabicDigits(a + i)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="board-ayah-preview">{preview}</p>
      {single && allWords.length > 0 && (
        <div className="board-words">
          <h3>
            لوّن كلمات <small>(اختياري: دوس على الكلمة)</small>
          </h3>
          <div className="board-words-colors">
            {WORD_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`board-color${color === c ? ' on' : ''}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label="لون الكلمة"
                aria-pressed={color === c}
              />
            ))}
          </div>
          <div className="board-words-list">
            {allWords.map((wd, i) => {
              const m = marks.find((x) => x.w === i)
              return (
                <button key={i} type="button" onClick={() => toggle(i)} aria-pressed={!!m} style={m ? { background: `${m.c}26`, color: m.c, borderColor: m.c } : undefined}>
                  {wd.text}
                </button>
              )
            })}
          </div>
          {marks.length > 0 && (
            <label className="board-only">
              <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> اعرض الكلمات الملوّنة بس (مثال قصير)
            </label>
          )}
        </div>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={!quran}
        onClick={() => {
          lastPick = { s, a, to }
          onPick(s, a, to, words)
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

/** Ready lessons the teacher opens in one tap, then explains and writes on. */
export function LessonSheet({ lessons, onPick, onClose }: { lessons: BoardLesson[]; onPick: (l: BoardLesson) => void; onClose: () => void }) {
  return (
    <Sheet title="دروس وقوالب 📚" onClose={onClose}>
      {(['template', 'ready'] as const).map((kind) => (
        <div key={kind}>
          <h3>{kind === 'template' ? 'قوالب تملاها انت ✏️' : 'درس جاهز (مثال)'}</h3>
          <div className="board-people">
            {lessons
              .filter((l) => l.kind === kind)
              .map((l) => (
                <button key={l.id} type="button" className="board-lesson" onClick={() => onPick(l)}>
                  <b>{kind === 'template' ? '🧩' : '📘'}</b>
                  <span>
                    {l.title}
                    <small>{l.hint}</small>
                  </span>
                </button>
              ))}
          </div>
        </div>
      ))}
      <p className="board-sheet-note">الصفحات بتتحط بعد الصفحة اللي انت فيها. في القالب دوس على أي مربع متقطّع علشان تملاه، وبـ ✋ تحركه أو تكبّره أو تحذفه.</p>
    </Sheet>
  )
}
