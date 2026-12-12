import { useEffect, useState } from 'react'
import { useCardDesigns, useData, useProfile } from '../../data/data'
import type { Mistake } from '../../domain/notes'
import { CARD_STYLES, levelFor, levelsFrom, studentCard, type CardLevel, type CardStyle, type FaceKind } from '../../lib/cards'
import { toArabicDigits } from '../../lib/format'

const sample = (n: number): Mistake[] => Array.from({ length: n }, (_, i) => ({ s: 112, a: (i % 4) + 1, w: 1, type: 'hifz' as const }))

const FACES: { id: FaceKind; label: string }[] = [
  { id: 'happy', label: '😄 طفل فرحان' },
  { id: 'sad', label: '😢 وش زعلان' },
  { id: 'none', label: 'من غير وش' },
]

/** Words for the range a level covers: «مفيش ولا غلطة», «غلطة لـ ٢», «أكتر من ٦». */
function rangeLabel(levels: CardLevel[], i: number): string {
  const from = i === 0 ? 0 : levels[i - 1].upTo + 1
  const to = levels[i].upTo
  const n = (x: number) => toArabicDigits(x)
  if (i === levels.length - 1 && i > 0) return `أكتر من ${n(levels[i - 1].upTo)} غلطات`
  if (to === 0) return 'مفيش ولا غلطة (شهادة النجوم)'
  if (from === 1 && to === 2) return 'غلطة أو غلطتين'
  if (from === to) return to === 1 ? 'غلطة واحدة' : `${n(to)} غلطات`
  return `من ${n(from)} لـ ${n(to)} غلطات`
}

/**
 * The levels of the mistakes picture by today's number of mistakes: for each, the words, the emoji and
 * the face at the top of the picture, with a preview; levels can be added, changed and removed.
 */
export function CardVerdictsSection() {
  const { repos } = useData()
  const { profile } = useProfile()
  const levels = levelsFrom(profile.cardVerdicts)
  const { items: designs } = useCardDesigns()
  const choices = [
    { id: '', label: 'تصميم الطالب (اللي مختاره له)' },
    ...CARD_STYLES.filter((x) => x.id !== 'stars').map((x) => ({ id: x.id, label: x.label })),
    ...designs.filter((x) => x.base !== 'stars').map((x) => ({ id: x.id, label: `${x.name} (تصميمك)` })),
  ]
  const save = (next: CardLevel[]) => repos.profile.patch({ cardVerdicts: { ...profile.cardVerdicts, levels: [...next].sort((a, b) => a.upTo - b.upTo) } })
  const change = (i: number, patch: Partial<CardLevel>) => save(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const [preview, setPreview] = useState<{ n: number; url: string }>()

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview])

  async function show(n: number) {
    const v = levelFor(n, { levels })
    const own = designs.find((x) => x.id === v.design)
    const blob = await studentCard(own ?? ((v.design as CardStyle) || 'notebook'), {
      name: 'يوسف',
      dateText: 'النهارده',
      mistakes: sample(n),
      reviewSurahs: [],
      tone: 'playful',
      compare: v.compare,
      mood: v.mood,
      emoji: v.emoji,
      face: v.face,
    })
    if (blob) setPreview({ n, url: URL.createObjectURL(blob) })
  }

  /** A new level splitting the last one: up to one more than the level before it. */
  function add() {
    const last = levels[levels.length - 1]
    const before = levels[levels.length - 2]?.upTo ?? -1
    const upTo = before + 1 < last.upTo ? before + 1 : last.upTo
    save([...levels.slice(0, -1), { upTo, text: '', emoji: '⭐', face: 'none' }, { ...last, upTo: Math.max(last.upTo, upTo + 1) }])
  }

  return (
    <section className="card settings-section card-verdicts" aria-label="صورة الأخطاء">
      <h2 className="lesson-section-title">صورة الأخطاء: الكلام والإيموجي</h2>
      <p className="field-hint">حسب عدد غلطات النهارده: التصميم، والإيموجي والوش في أول الصورة (في التصميمات اللي مفيهاش رسمة)، والجملة تحت العنوان.</p>
      {levels.map((l, i) => {
        const last = i === levels.length - 1
        const min = i === 0 ? 0 : levels[i - 1].upTo + 1
        return (
          <div key={i} className="level-row">
            <div className="level-head">
              <b>{rangeLabel(levels, i)}</b>
              {!last && i > 0 && (
                <label className="level-upto">
                  لحد
                  <input
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={levels[i + 1].upTo - 1}
                    value={l.upTo}
                    aria-label={`المستوى ${toArabicDigits(i + 1)} لحد كام غلطة`}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (v >= min && v < levels[i + 1].upTo) change(i, { upTo: v })
                    }}
                  />
                  غلطة
                </label>
              )}
            </div>
            <label className="field">
              <span className="field-label">الإيموجي</span>
              <input aria-label={`إيموجي ${rangeLabel(levels, i)}`} value={l.emoji} onChange={(e) => change(i, { emoji: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">الجملة</span>
              <input aria-label={`جملة ${rangeLabel(levels, i)}`} value={l.text} onChange={(e) => change(i, { text: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">التصميم</span>
              <select aria-label={`تصميم ${rangeLabel(levels, i)}`} value={l.design ?? ''} onChange={(e) => change(i, { design: e.target.value })}>
                {choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id === '' && i === 0 ? 'شهادة النجوم' : c.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="level-foot">
              <select aria-label={`وش ${rangeLabel(levels, i)}`} value={l.face} onChange={(e) => change(i, { face: e.target.value as FaceKind })}>
                {FACES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <button type="button" className="link-btn" onClick={() => void show(last && i > 0 ? levels[i - 1].upTo + 2 : l.upTo)}>
                شوف الشكل
              </button>
              {i > 0 && levels.length > 2 && (
                <button
                  type="button"
                  className="link-btn danger"
                  onClick={() => save(levels.filter((_, j) => j !== i).map((x, j, all) => (j === all.length - 1 ? { ...x, upTo: Math.max(x.upTo, 999) } : x)))}
                >
                  حذف
                </button>
              )}
            </div>
          </div>
        )
      })}
      <button type="button" className="btn" onClick={add}>
        ＋ مستوى جديد
      </button>
      {profile.cardVerdicts?.levels && (
        <button
          type="button"
          className="link-btn"
          onClick={() => repos.profile.patch({ cardVerdicts: Object.fromEntries(Object.entries(profile.cardVerdicts ?? {}).filter(([k]) => k !== 'levels')) })}
        >
          رجّع المستويات الأصلية
        </button>
      )}
      {preview && <img className="verdict-preview" src={preview.url} alt={`شكل الصورة بـ ${toArabicDigits(preview.n)} غلطة`} />}
    </section>
  )
}
