import { useEffect, useState } from 'react'
import { useData, useProfile } from '../../data/data'
import type { Mistake } from '../../domain/notes'
import { DEFAULT_VERDICTS, studentCard, verdictFor, type Verdicts } from '../../lib/cards'
import { toArabicDigits } from '../../lib/format'

const sample = (n: number): Mistake[] => Array.from({ length: n }, (_, i) => ({ s: 112, a: (i % 4) + 1, w: 1, type: 'hifz' as const }))

/** What the mistakes picture says for each number of mistakes, the sad face, and a preview of each. */
export function CardVerdictsSection() {
  const { repos } = useData()
  const { profile } = useProfile()
  const v: Verdicts = { ...DEFAULT_VERDICTS, ...profile.cardVerdicts }
  const save = (patch: Partial<Verdicts>) => repos.profile.patch({ cardVerdicts: { ...profile.cardVerdicts, ...patch } })
  const [preview, setPreview] = useState<{ n: number; url: string }>()

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview])

  async function show(n: number) {
    const verdict = verdictFor(n, v)
    const blob = await studentCard('notebook', {
      name: 'يوسف',
      dateText: 'النهارده',
      mistakes: sample(n),
      reviewSurahs: [],
      tone: 'playful',
      compare: verdict.text,
      mood: verdict.mood === 'sad' && !v.sadFace ? 'ok' : verdict.mood,
    })
    if (blob) setPreview({ n, url: URL.createObjectURL(blob) })
  }

  const rows: { key: 'perfect' | 'good' | 'ok' | 'sad'; label: string; n: number }[] = [
    { key: 'perfect', label: 'مفيش ولا غلطة (شهادة النجوم)', n: 0 },
    { key: 'good', label: v.goodMax === 1 ? 'غلطة واحدة' : `من غلطة لـ ${toArabicDigits(v.goodMax)} غلطات`, n: v.goodMax },
    { key: 'ok', label: `${toArabicDigits(v.goodMax + 1)} غلطات`, n: v.goodMax + 1 },
    { key: 'sad', label: `أكتر من ${toArabicDigits(v.goodMax + 1)} غلطات`, n: v.goodMax + 3 },
  ]

  return (
    <section className="card settings-section card-verdicts" aria-label="كلام صورة الأخطاء">
      <h2 className="lesson-section-title">كلام صورة الأخطاء</h2>
      <p className="field-hint">الصورة بتكتب الجملة دي حسب عدد غلطات النهارده بس.</p>
      <label className="field">
        <span className="field-label">«أحسنت» لحد كام غلطة؟</span>
        <select aria-label="أحسنت لحد كام غلطة" value={v.goodMax} onChange={(e) => save({ goodMax: Number(e.target.value) })}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {toArabicDigits(n)}
            </option>
          ))}
        </select>
      </label>
      {rows.map((r) => (
        <div key={r.key} className="verdict-row">
          <label className="field">
            <span className="field-label">{r.label}</span>
            <input aria-label={r.label} value={v[r.key]} onChange={(e) => save({ [r.key]: e.target.value })} />
          </label>
          <button type="button" className="link-btn" onClick={() => void show(r.n)}>
            شوف الشكل
          </button>
        </div>
      ))}
      <label className="check">
        <input type="checkbox" checked={v.sadFace} onChange={(e) => save({ sadFace: e.target.checked })} />
        وش زعلان في أول الصورة لما الغلطات تكتر
      </label>
      {profile.cardVerdicts && (
        <button type="button" className="link-btn" onClick={() => repos.profile.patch({ cardVerdicts: {} })}>
          رجّع الكلام الأصلي
        </button>
      )}
      {preview && <img className="verdict-preview" src={preview.url} alt={`شكل الصورة بـ ${toArabicDigits(preview.n)} غلطة`} />}
    </section>
  )
}
