import { useEffect, useState, type CSSProperties } from 'react'
import type { Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { SURAHS } from '../../domain/surahs'
import type { NoteKind } from '../../domain/tajweed'
import { toArabicDigits } from '../../lib/format'

type Passage = { s: number; from: number; to: number }

/** The lesson's passage in this surah: from ayah … to ayah …; the mushaf opens on it and dims the rest. */
export function PassageField({ s, passage, onSave }: { s: number; passage: Passage | undefined; onSave: (p: Passage | undefined) => void }) {
  const here = passage?.s === s ? passage : undefined
  const [from, setFrom] = useState(here ? String(here.from) : '')
  const [to, setTo] = useState(here ? String(here.to) : '')
  const max = SURAHS[s - 1][1]
  const f = Number(from)
  const t = Number(to || from)
  const ok = Number.isInteger(f) && Number.isInteger(t) && f >= 1 && t >= f && t <= max
  const changed = !here || here.from !== f || here.to !== t
  return (
    <div className="passage-field" role="group" aria-label="مقطع الحصة">
      <span>مقطع الحصة في {surahName(s)}: من آية</span>
      <input type="number" inputMode="numeric" min={1} max={max} aria-label="من آية" value={from} onChange={(e) => setFrom(e.target.value)} />
      <span>لـ</span>
      <input type="number" inputMode="numeric" min={1} max={max} aria-label="إلى آية" value={to} placeholder={from} onChange={(e) => setTo(e.target.value)} />
      <button type="button" className="btn btn-quiet btn-sm" disabled={!ok || !changed} onClick={() => onSave({ s, from: f, to: t })}>
        {here ? 'تعديل' : 'حدّد'}
      </button>
      {passage && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => onSave(undefined)}>
          شيل المقطع{passage.s !== s ? ` (${surahName(passage.s)} ${toArabicDigits(passage.from)}–${toArabicDigits(passage.to)})` : ''}
        </button>
      )}
    </div>
  )
}

/** The ready notes beside a long-pressed word: one tap marks the mistake with that note. */
export function WordNotes({
  pop,
  kinds,
  marked,
  onPick,
  onRepeat,
  repeatText,
  onClose,
}: {
  pop: { x: number; y: number }
  kinds: NoteKind[]
  marked: Mistake | undefined
  /** A note's words; '' for a mistake with no note; null takes the mistake off. */
  onPick: (text: string | null) => void
  /** Marks the word «repeated» (or takes that off), marking it as a mistake too if it was not. */
  onRepeat: () => void
  /** The repeated mark's words, from the teacher's setting. */
  repeatText: string
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const width = Math.min(320, window.innerWidth - 16)
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, pop.x - width / 2))
  const below = pop.y + 8
  const top = below + 300 > window.innerHeight ? Math.max(8, pop.y - 340) : below
  return (
    <>
      <button type="button" className="word-notes-backdrop" aria-label="إغلاق" onClick={onClose} />
      <div className="word-notes card" role="dialog" aria-label="ملاحظة الكلمة" style={{ left, top, width }}>
        <div className="word-notes-list">
          {kinds.map((k) => (
            <button
              key={k.text}
              type="button"
              className="fix-pick"
              style={{ '--rule': k.color } as CSSProperties}
              aria-pressed={marked?.note?.trim() === k.text}
              onClick={() => onPick(k.text)}
            >
              {k.text}
            </button>
          ))}
        </div>
        <button type="button" className={`word-repeat${marked?.repeated ? ' is-on' : ''}`} aria-pressed={!!marked?.repeated} onClick={onRepeat}>
          {marked?.repeated ? `✓ ${repeatText}` : repeatText}
        </button>
        <div className="word-notes-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => onPick('')}>
            {marked ? 'من غير ملاحظة' : 'غلطة من غير ملاحظة'}
          </button>
          {marked && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => onPick(null)}>
              شيل الغلطة
            </button>
          )}
        </div>
      </div>
    </>
  )
}
