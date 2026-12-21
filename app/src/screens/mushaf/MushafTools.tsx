import { useEffect, useState, type CSSProperties } from 'react'
import { passageLabel, type Mistake, type Passage, type ReviewItem } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { SURAHS } from '../../domain/surahs'
import type { NoteKind } from '../../domain/tajweed'
import { longDate, toArabicDigits } from '../../lib/format'

/** What earlier lessons left to review: a tap opens the place; then it is ticked off, or asked for again. */
export function DueReview({
  items,
  stateOf,
  onSet,
  onGo,
}: {
  items: ReviewItem[]
  stateOf: (x: ReviewItem) => 'done' | 'again' | undefined
  onSet: (x: ReviewItem, to: 'done' | 'again' | undefined) => void
  onGo: (x: ReviewItem) => void
}) {
  return (
    <section className="due-review" aria-label="مطلوب مراجعته من قبل كده">
      <h2>مطلوب مراجعته من قبل كده</h2>
      <ul>
        {items.map((x) => {
          const state = stateOf(x)
          return (
            <li key={x.key} className={state === 'done' ? 'is-done' : ''}>
              <button type="button" className="due-place" onClick={() => onGo(x)}>
                <b>{x.text}</b>
                <span>من حصة {longDate(x.since)}</span>
              </button>
              <button
                type="button"
                className="due-btn"
                aria-label={`راجعها: ${x.text}`}
                aria-pressed={state === 'done'}
                onClick={() => onSet(x, state === 'done' ? undefined : 'done')}
              >
                راجعها
              </button>
              <button
                type="button"
                className="due-btn"
                aria-label={`لسه: ${x.text}`}
                aria-pressed={state === 'again'}
                onClick={() => onSet(x, state === 'again' ? undefined : 'again')}
              >
                لسه
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** What the student should review again: the whole surah, or parts of it. Goes to the parent's message and picture. */
export function ReviewField({ s, whole, passages, onChange }: { s: number; whole: number[]; passages: Passage[]; onChange: (whole: number[], passages: Passage[]) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const max = SURAHS[s - 1][1]
  const f = Number(from)
  const t = Number(to || from)
  const ok = Number.isInteger(f) && Number.isInteger(t) && f >= 1 && t >= f && t <= max
  const on = whole.includes(s)
  const same = (x: Passage, y: Passage) => x.s === y.s && x.from === y.from && x.to === y.to
  function add() {
    const p = { s, from: f, to: t }
    // A part of the surah replaces «the whole surah».
    onChange(
      whole.filter((x) => x !== s),
      [...passages.filter((x) => !same(x, p)), p].sort((x, y) => x.s - y.s || x.from - y.from),
    )
    setFrom('')
    setTo('')
  }
  return (
    <div className="review-field" role="group" aria-label="محتاج مراجعة">
      <h3>محتاج مراجعة</h3>
      <button
        type="button"
        className="review-whole"
        aria-pressed={on}
        onClick={() => onChange(on ? whole.filter((x) => x !== s) : [...whole, s], on ? passages : passages.filter((p) => p.s !== s))}
      >
        سورة {surahName(s)} كلها تحتاج مراجعة
      </button>
      <div className="review-part">
        <span>أو من آية</span>
        <input type="number" inputMode="numeric" min={1} max={max} aria-label="مراجعة من آية" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>لآية</span>
        <input type="number" inputMode="numeric" min={1} max={max} aria-label="مراجعة لآية" value={to} placeholder={from} onChange={(e) => setTo(e.target.value)} />
        <button type="button" className="btn btn-quiet btn-sm" disabled={!ok} onClick={add}>
          ضيف المقطع
        </button>
      </div>
      {(passages.length > 0 || whole.some((x) => x !== s)) && (
        <ul className="review-list" aria-label="المطلوب مراجعته">
          {whole
            .filter((x) => x !== s)
            .map((x) => (
              <li key={x}>
                <span>سورة {surahName(x)} كلها</span>
                <button
                  type="button"
                  aria-label={`شيل سورة ${surahName(x)}`}
                  onClick={() =>
                    onChange(
                      whole.filter((y) => y !== x),
                      passages,
                    )
                  }
                >
                  ×
                </button>
              </li>
            ))}
          {passages.map((p) => (
            <li key={`${p.s}-${p.from}-${p.to}`}>
              <span>{passageLabel(p)}</span>
              <button
                type="button"
                aria-label={`شيل ${passageLabel(p)}`}
                onClick={() =>
                  onChange(
                    whole,
                    passages.filter((x) => !same(x, p)),
                  )
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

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
  phrase,
  before,
  after,
  onJoin,
  onSplit,
  onPick,
  onRepeat,
  repeatText,
  onClose,
}: {
  pop: { x: number; y: number }
  kinds: NoteKind[]
  marked: Mistake | undefined
  /** The word (or joined words) the mistake is on, and the words on either side of it. */
  phrase: string
  before?: string
  after?: string
  /** Takes the word before or after into this mistake, so it counts once. */
  onJoin: (side: 'before' | 'after') => void
  /** Leaves the mistake on the pressed word only. */
  onSplit: () => void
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
  const top = below + 400 > window.innerHeight ? Math.max(8, Math.min(pop.y - 450, window.innerHeight - 410)) : below
  return (
    <>
      <button type="button" className="word-notes-backdrop" aria-label="إغلاق" onClick={onClose} />
      <div className="word-notes card" role="dialog" aria-label="ملاحظة الكلمة" style={{ left, top, width }}>
        <p className="word-notes-word quran-text">{phrase}</p>
        <div className="word-join" role="group" aria-label="غلطة واحدة على كلمتين">
          {before && (
            <button type="button" onClick={() => onJoin('before')}>
              ضمّ اللي قبلها <b className="quran-text">{before}</b>
            </button>
          )}
          {after && (
            <button type="button" onClick={() => onJoin('after')}>
              ضمّ اللي بعدها <b className="quran-text">{after}</b>
            </button>
          )}
          {marked?.w2 !== undefined && (
            <button type="button" onClick={onSplit}>
              افصل الكلمات
            </button>
          )}
        </div>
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
