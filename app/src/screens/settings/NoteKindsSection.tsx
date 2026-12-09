import { useState, type CSSProperties } from 'react'
import { useData, useProfile } from '../../data/data'
import { BUILTIN_NOTES, NOTE_COLORS, type NoteKind } from '../../domain/tajweed'

/** The ready notes for mistakes and the colour each gives the word in the student's mushaf. */
export function NoteKindsSection() {
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const own = profile.noteKinds ?? []
  const [text, setText] = useState('')
  const [color, setColor] = useState(NOTE_COLORS[0])

  const save = (list: NoteKind[]) => repos.profile.patch({ noteKinds: list })
  // A built-in the teacher recoloured is kept among their own notes with the same words.
  const colorOf = (k: NoteKind) => own.find((o) => o.text === k.text)?.color ?? k.color

  function recolor(k: NoteKind, c: string) {
    save([...own.filter((o) => o.text !== k.text), { text: k.text, color: c }])
  }

  function add() {
    const t = text.trim()
    if (!t) return
    save([...own.filter((o) => o.text !== t), { text: t, color }])
    notify(`اتضافت «${t}»`)
    setText('')
  }

  const mine = own.filter((o) => !BUILTIN_NOTES.some((b) => b.text === o.text))
  const row = (k: NoteKind, removable: boolean) => (
    <li key={k.text} style={{ '--rule': colorOf(k) } as CSSProperties}>
      <span className="note-kind-name">{k.text}</span>
      <input type="color" aria-label={`لون «${k.text}»`} value={colorOf(k)} onChange={(e) => recolor(k, e.target.value)} />
      {removable && (
        <button type="button" className="btn btn-quiet btn-sm" aria-label={`امسح «${k.text}»`} onClick={() => save(own.filter((o) => o.text !== k.text))}>
          مسح
        </button>
      )}
    </li>
  )

  return (
    <section className="settings-block" aria-label="الملاحظات الجاهزة وألوانها" id="note-kinds">
      <h2 className="section-title">الملاحظات الجاهزة وألوانها</h2>
      <p className="field-hint">لما تختار ملاحظة من دول لغلطة في المصحف، الكلمة بتتلوّن بلونها في مصحف الطالب. الغلطة من غير ملاحظة بتفضل حمرا.</p>
      <ul className="note-kinds">
        {mine.map((k) => row(k, true))}
        {BUILTIN_NOTES.map((k) => row(k, false))}
      </ul>
      <div className="note-kind-add">
        <input aria-label="ملاحظة جديدة" placeholder="ملاحظة جديدة، مثلًا: الوقف هنا" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="design-colors" role="radiogroup" aria-label="لون الملاحظة الجديدة">
          {NOTE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              className="design-color"
              aria-label={`لون ${c}`}
              aria-checked={color === c}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        <button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={add}>
          إضافة
        </button>
      </div>
    </section>
  )
}
