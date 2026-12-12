import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useCardDesigns, useData, useProfile } from '../../data/data'
import { BASE_TEXT, DESIGN_COLORS, NAME_FIELD, PLACE_TEXT, validateDesign, type CardBase, type CardDesign, type CardDesignInput, type TextPlace } from '../../domain/cardDesign'
import { ayahWords } from '../../domain/mushaf'
import type { Mistake } from '../../domain/notes'
import { levelFor, studentCard } from '../../lib/cards'
import { photoToDataUrl } from '../../lib/look'
import { useGoBack } from '../../lib/navigation'
import { useQuran } from '../../lib/quranText'

const BASES: CardBase[] = ['notebook', 'stars', 'mushaf', 'photo']
const PLACES: TextPlace[] = ['top', 'middle', 'bottom']
const DEFAULT_TITLE: Record<CardBase, string> = { notebook: `مفكرة ${NAME_FIELD}`, stars: `أحسنت يا ${NAME_FIELD}`, mushaf: `مراجعة ${NAME_FIELD}`, photo: `مراجعة ${NAME_FIELD}` }
/** Sample mistakes for the preview: al-Fatiha. */
const SAMPLE: Mistake[] = [
  { s: 1, a: 4, w: 0, type: 'hifz', note: 'مد بمقدار حركتين' },
  { s: 1, a: 6, w: 1, type: 'hifz' },
  { s: 1, a: 7, w: 5, type: 'hifz', note: 'بالكسر' },
]
/** Firestore keeps a document under 1 MB; the picture must fit with room to spare. */
const MAX_PHOTO = 800_000

/** Route: /designs/new and /designs/:id — the teacher's own design for the mistakes picture. */
export function CardDesignScreen() {
  const { id } = useParams()
  const { items, loading } = useCardDesigns()
  if (loading) return null
  if (!id) return <DesignForm key="new" />
  const d = items.find((x) => x.id === id)
  if (!d) {
    return (
      <section className="empty card">
        <p>
          التصميم ده مش موجود. <Link to="/settings">ارجع للإعدادات</Link>
        </p>
      </section>
    )
  }
  return <DesignForm key={d.id} design={d} />
}

function DesignForm({ design }: { design?: CardDesign }) {
  const { repos, notify } = useData()
  const goBack = useGoBack('/settings')
  const { quran } = useQuran()
  const { profile } = useProfile()
  const [d, setD] = useState<CardDesignInput>(() => {
    if (!design) return { name: '', base: 'notebook', panel: true, place: 'middle' }
    const { id: _id, ...rest } = design
    return rest
  })
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const set = (patch: Partial<CardDesignInput>) => setD((x) => ({ ...x, ...patch }))

  const verdict = levelFor(SAMPLE.length, profile.cardVerdicts)
  // Redraw the preview shortly after each change.
  useEffect(() => {
    let url: string | null = null
    let stale = false
    const timer = setTimeout(async () => {
      const blob = await studentCard(
        { id: 'preview', ...d },
        {
          name: 'يوسف',
          dateText: 'الاثنين، ٧ ديسمبر',
          mistakes: SAMPLE,
          reviewSurahs: [],
          tone: 'playful',
          compare: verdict.compare,
          mood: verdict.mood,
          emoji: verdict.emoji,
          face: verdict.face,
          wordOf: quran ? (s, a, w) => ayahWords(quran, s, a)[w]?.text : undefined,
          ayahOf: quran ? (s, a) => ayahWords(quran, s, a).map((w) => w.text + w.marks) : undefined,
        },
      )
      if (stale || !blob) return
      url = URL.createObjectURL(blob)
      setPreview(url)
    }, 300)
    return () => {
      stale = true
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [d, quran, verdict.compare, verdict.mood, verdict.emoji, verdict.face])

  async function pickPhoto(file: File | undefined) {
    setPhotoError('')
    if (!file) return
    try {
      let url = await photoToDataUrl(file, 1080)
      if (url.length > MAX_PHOTO) url = await photoToDataUrl(file, 800)
      if (url.length > MAX_PHOTO) return setPhotoError('الصورة كبيرة قوي. جرّب صورة أصغر.')
      set({ photo: url })
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'الصورة دي مش هتنفع. جرّب صورة تانية.')
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const clean: CardDesignInput = { ...d, name: d.name.trim(), title: d.title?.trim() || undefined, closing: d.closing?.trim() || undefined }
    if (clean.base !== 'photo') {
      clean.photo = undefined
      clean.place = undefined
      clean.panel = undefined
    }
    const bad = validateDesign(clean)
    if (bad) return setError(bad)
    if (design) repos.cardDesigns.update(design.id, clean)
    else repos.cardDesigns.create(clean)
    notify('اتحفظ التصميم')
    goBack()
  }

  function remove() {
    if (!design || !window.confirm(`تمسح تصميم «${design.name}»؟`)) return
    repos.cardDesigns.remove(design.id)
    notify('اتمسح التصميم')
    goBack()
  }

  return (
    <form className="form design-form" onSubmit={save} noValidate>
      <PageHeader title={design ? 'تعديل تصميم' : 'تصميم جديد'} subtitle="لصورة الأخطاء اللي بتتبعت للطالب" />

      <div className="design-layout">
        <div className="design-fields card">
          <Field id="d-name" label="اسم التصميم" error={error}>
            <input id="d-name" value={d.name} placeholder="مثلًا: تصميم رمضان" onChange={(e) => set({ name: e.target.value })} />
          </Field>

          <fieldset className="field">
            <legend className="field-label">الشكل</legend>
            <div className="segmented wrap">
              {BASES.map((b) => (
                <label key={b} className="segment">
                  <input type="radio" name="base" checked={d.base === b} onChange={() => set({ base: b })} />
                  <span>{BASE_TEXT[b]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {d.base === 'photo' && (
            <>
              <div className="field">
                <span className="field-label">صورة الخلفية</span>
                <label className="btn btn-quiet design-photo-btn">
                  {d.photo ? 'غيّر الصورة' : 'اختار صورة'}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
                </label>
                <p className="field-hint">اعمل خلفية على Canva أو أي برنامج، أو اختار صورة حلوة. الكلام هيتكتب عليها.</p>
                {photoError && <p className="field-error">{photoError}</p>}
              </div>
              <fieldset className="field">
                <legend className="field-label">مكان الكلام</legend>
                <div className="segmented wrap">
                  {PLACES.map((p) => (
                    <label key={p} className="segment">
                      <input type="radio" name="place" checked={(d.place ?? 'middle') === p} onChange={() => set({ place: p })} />
                      <span>{PLACE_TEXT[p]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="check">
                <input type="checkbox" checked={d.panel ?? true} onChange={(e) => set({ panel: e.target.checked })} />
                <span>لوحة فاتحة ورا الكلام (علشان يتقري على أي صورة)</span>
              </label>
            </>
          )}

          <Field id="d-title" label="العنوان" hint={`${NAME_FIELD} بيتغير لاسم الطالب. سيبه فاضي للعنوان العادي.`}>
            <input id="d-title" value={d.title ?? ''} placeholder={DEFAULT_TITLE[d.base]} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field id="d-closing" label="جملة الختام">
            <input id="d-closing" value={d.closing ?? ''} placeholder={`مثلًا: كل سنة وانت طيب يا ${NAME_FIELD} 🌙`} onChange={(e) => set({ closing: e.target.value })} />
          </Field>

          <fieldset className="field">
            <legend className="field-label">اللون</legend>
            <div className="design-colors">
              <button type="button" className="design-color is-auto" aria-pressed={!d.color} onClick={() => set({ color: undefined })}>
                عادي
              </button>
              {DESIGN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="design-color"
                  aria-label={`لون ${c}`}
                  aria-pressed={d.color === c}
                  style={{ background: c }}
                  onClick={() => set({ color: c })}
                />
              ))}
              <input type="color" aria-label="لون تاني" value={d.color ?? '#e0524d'} onChange={(e) => set({ color: e.target.value })} />
            </div>
          </fieldset>

          <Field id="d-stickers" label="النجوم والستيكرز">
            <select
              id="d-stickers"
              value={d.stickers === undefined ? 'auto' : d.stickers ? 'on' : 'off'}
              onChange={(e) => set({ stickers: e.target.value === 'auto' ? undefined : e.target.value === 'on' })}
            >
              <option value="auto">حسب سن الطالب</option>
              <option value="on">تظهر</option>
              <option value="off">متظهرش</option>
            </select>
          </Field>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              حفظ
            </button>
            {design && (
              <button type="button" className="btn btn-quiet" onClick={remove}>
                مسح التصميم
              </button>
            )}
          </div>
        </div>

        <div className="design-preview">
          <span className="field-label">معاينة (بيانات تجريبية)</span>
          {preview ? <img src={preview} alt="معاينة التصميم" /> : <p className="field-hint">جارٍ الرسم…</p>}
        </div>
      </div>
    </form>
  )
}
