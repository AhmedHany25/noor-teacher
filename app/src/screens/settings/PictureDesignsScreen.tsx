import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useCardDesigns, useData, useProfile } from '../../data/data'
import { BASE_TEXT, type CardDesign } from '../../domain/cardDesign'
import { ayahWords } from '../../domain/mushaf'
import { DEFAULT_REPEAT, repeatRule, type Mistake, type RepeatRule } from '../../domain/notes'
import { CARD_STYLES, levelFor, levelsFrom, studentCard, type CardLevel, type CardStyle, type FaceKind } from '../../lib/cards'
import { toArabicDigits } from '../../lib/format'
import { useQuran } from '../../lib/quranText'
import '../../styles/picture-designs.css'

const n = (x: number) => toArabicDigits(x)
const LAST = 999

/** Sample mistakes on Al-Ikhlas for the preview. */
const sample = (count: number): Mistake[] => Array.from({ length: count }, (_, i) => ({ s: 112, a: (i % 4) + 1, w: i % 2, type: 'hifz' as const }))

const FACES: { id: FaceKind; label: string }[] = [
  { id: 'happy', label: '😄 فرحان' },
  { id: 'sad', label: '😢 زعلان' },
  { id: 'none', label: 'من غير' },
]

/** The range a level covers, short for the medal («٠», «١–٢», «٧+») and in words for the heading. */
function range(levels: CardLevel[], i: number): { short: string; words: string; from: number } {
  const from = i === 0 ? 0 : levels[i - 1].upTo + 1
  const to = levels[i].upTo
  if (i === levels.length - 1 && i > 0) return { short: `${n(from)}+`, words: `${n(from)} غلطات أو أكتر`, from }
  if (to === 0) return { short: n(0), words: 'مفيش ولا غلطة', from }
  if (from === to) return { short: n(to), words: to === 1 ? 'غلطة واحدة' : to === 2 ? 'غلطتين' : `${n(to)} غلطات`, from }
  if (from === 1 && to === 2) return { short: '١–٢', words: 'غلطة أو غلطتين', from }
  return { short: `${n(from)}–${n(to)}`, words: `من ${n(from)} لـ ${n(to)} غلطات`, from }
}

/** The medal's metal: the level's hero design, else red for a sad level, else plain. */
const metal = (l: CardLevel) => (l.design?.startsWith('hero-') ? l.design.slice(5) : l.face === 'sad' ? 'red' : 'plain')

type Choice = { id: string; label: string; thumb?: string; dot?: string; icon?: string }

/**
 * Route: /designs — the mistakes picture: which design, sentence, emoji and face for each number of
 * mistakes (a ladder from none to many), and the teacher's own designs.
 */
export function PictureDesignsScreen() {
  const { repos } = useData()
  const { profile } = useProfile()
  const { items: designs } = useCardDesigns()
  const levels = levelsFrom(profile.cardVerdicts)
  const [open, setOpen] = useState<number | null>(null)

  const save = (next: CardLevel[]) => repos.profile.patch({ cardVerdicts: { ...profile.cardVerdicts, levels: [...next].sort((a, b) => a.upTo - b.upTo) } })
  const change = (i: number, patch: Partial<CardLevel>) => save(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  const hidden = profile.hiddenCardStyles ?? []
  const builtIns = CARD_STYLES.filter((x) => x.id !== 'stars')
  const thumbOf = (id: string): Pick<Choice, 'thumb' | 'icon'> => (id.startsWith('hero-') ? { thumb: `/cards/${id}.webp` } : { icon: id === 'mushaf' ? '📖' : '📒' })
  const choices: Choice[] = [
    ...builtIns
      .filter((x) => !hidden.includes(x.id))
      .map((x) => (x.id.startsWith('hero-') ? { id: x.id, label: x.label, thumb: `/cards/${x.id}.webp` } : { id: x.id, label: x.label, icon: x.id === 'mushaf' ? '📖' : '📒' })),
    ...designs.filter((x) => x.base !== 'stars').map((x) => ({ id: x.id, label: x.name, thumb: x.photo, dot: x.color ?? 'var(--emerald)' })),
  ]
  /** Hides or shows a built-in design; a hidden one leaves the levels that used it. */
  function toggleBuiltIn(id: string) {
    const hide = !hidden.includes(id)
    repos.profile.patch({ hiddenCardStyles: hide ? [...hidden, id] : hidden.filter((x) => x !== id) })
    if (hide && levels.some((l) => l.design === id)) save(levels.map((l) => (l.design === id ? { ...l, design: '' } : l)))
  }
  const [deleting, setDeleting] = useState<string | null>(null)
  function deleteDesign(id: string) {
    repos.cardDesigns.remove(id)
    if (levels.some((l) => l.design === id)) save(levels.map((l) => (l.design === id ? { ...l, design: '' } : l)))
    setDeleting(null)
  }
  const nameOf = (l: CardLevel, i: number) => (l.design ? (choices.find((c) => c.id === l.design)?.label ?? 'تصميم الطالب') : i === 0 ? 'شهادة النجوم' : 'تصميم الطالب')

  /** A new level just before the last one (the last keeps «or more»). */
  function add() {
    const last = levels[levels.length - 1]
    const before = levels[levels.length - 2]?.upTo ?? -1
    save([...levels.slice(0, -1), { upTo: before + 1, text: '', emoji: '⭐', face: 'none' }, { ...last, upTo: Math.max(last.upTo, LAST) }])
    setOpen(levels.length - 1)
  }
  function remove(i: number) {
    save(levels.filter((_, j) => j !== i).map((x, j, all) => (j === all.length - 1 ? { ...x, upTo: Math.max(x.upTo, LAST) } : x)))
    setOpen(null)
  }

  return (
    <>
      <PageHeader title="صورة الأخطاء" subtitle="الصورة اللي بتبعتها للطالب بعد الحصة: شكلها بيتغير حسب عدد غلطاته" />

      <section className="pd-block" aria-label="حسب عدد الغلطات">
        <h2 className="pd-title">حسب عدد الغلطات</h2>
        <ol className="pd-ladder">
          {levels.map((l, i) => {
            const r = range(levels, i)
            const isOpen = open === i
            return (
              <li key={i} className={`pd-step is-${metal(l)}${isOpen ? ' is-open' : ''}`}>
                <button type="button" className="pd-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                  <span className="pd-medal" aria-hidden="true">
                    {r.short}
                  </span>
                  <span className="pd-row-text">
                    <b>{r.words}</b>
                    <span>
                      {nameOf(l, i)}
                      {levelFor(i === 0 ? 0 : l.upTo, { levels }).emoji && <span className="pd-emoji"> {l.emoji}</span>}
                    </span>
                  </span>
                  <span className="pd-chevron" aria-hidden="true">
                    ‹
                  </span>
                </button>
                {isOpen && (
                  <LevelEditor
                    level={l}
                    index={i}
                    levels={levels}
                    choices={choices}
                    usedBy={(id) => (id ? levels.findIndex((x, j) => j !== i && x.design === id) : -1)}
                    designs={designs}
                    onChange={(p) => change(i, p)}
                    onRemove={i > 0 && levels.length > 2 ? () => remove(i) : undefined}
                  />
                )}
              </li>
            )
          })}
        </ol>
        <div className="pd-actions">
          <button type="button" className="btn btn-quiet" onClick={add}>
            ＋ مستوى جديد
          </button>
          {profile.cardVerdicts?.levels && (
            <button
              type="button"
              className="link-btn"
              onClick={() => repos.profile.patch({ cardVerdicts: Object.fromEntries(Object.entries(profile.cardVerdicts ?? {}).filter(([k]) => k !== 'levels')) })}
            >
              رجّع الأصلي
            </button>
          )}
        </div>
      </section>

      <RepeatSection />

      <section className="pd-block" aria-label="التصميمات">
        <h2 className="pd-title">التصميمات</h2>
        <p className="pd-hint">الجاهزة تقدر تخفيها، وتصميماتك (بكلامك ولونك، أو على خلفية من عندك) تعدلها أو تحذفها. أي تصميم ظاهر هنا تقدر تختاره لمستوى فوق.</p>

        <h3 className="pd-subtitle">الجاهزة</h3>
        <ul className="pd-designs">
          {builtIns.map((x) => {
            const off = hidden.includes(x.id)
            const t = thumbOf(x.id)
            return (
              <li key={x.id} className={`pd-design${off ? ' is-off' : ''}`}>
                <span className="pd-design-pic">{t.thumb ? <img src={t.thumb} alt="" /> : <span className="pd-design-icon">{t.icon}</span>}</span>
                <b>{x.label}</b>
                <div className="pd-design-actions">
                  <button type="button" className="link-btn" aria-pressed={off} onClick={() => toggleBuiltIn(x.id)}>
                    {off ? 'إظهار' : 'إخفاء'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>

        <h3 className="pd-subtitle">تصميماتك</h3>
        <ul className="pd-designs" aria-label="تصميماتك">
          {designs.map((d) => (
            <li key={d.id} className="pd-design">
              <span className="pd-design-pic">
                {d.photo ? <img src={d.photo} alt="" /> : <span className="pd-design-dot" style={{ '--dot': d.color ?? 'var(--emerald)' } as React.CSSProperties} />}
              </span>
              <b>{d.name}</b>
              <small>{BASE_TEXT[d.base]}</small>
              <div className="pd-design-actions">
                {deleting === d.id ? (
                  <>
                    <button type="button" className="link-btn pd-danger" onClick={() => deleteDesign(d.id)}>
                      أيوه، احذفه
                    </button>
                    <button type="button" className="link-btn" onClick={() => setDeleting(null)}>
                      لأ
                    </button>
                  </>
                ) : (
                  <>
                    <Link to={`/designs/${d.id}`} className="link-btn" aria-label={`تعديل ${d.name}`}>
                      تعديل
                    </Link>
                    <button type="button" className="link-btn pd-danger" aria-label={`حذف ${d.name}`} onClick={() => setDeleting(d.id)}>
                      حذف
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
          <li>
            <Link to="/designs/new" className="pd-design pd-design-new">
              <span aria-hidden="true">＋</span>
              <b>تصميم جديد</b>
            </Link>
          </li>
        </ul>
      </section>
    </>
  )
}

/** One level opened: its live preview, the number of mistakes, design, sentence, emoji and face. */
function LevelEditor(props: {
  level: CardLevel
  index: number
  levels: CardLevel[]
  choices: Choice[]
  designs: CardDesign[]
  /** The other level already using a design (-1: none), since each design belongs to one level. */
  usedBy: (id: string) => number
  onChange: (p: Partial<CardLevel>) => void
  onRemove?: () => void
}) {
  const { level: l, index: i, levels } = props
  const show = l.showEmoji ?? !l.design?.startsWith('hero-')
  const { quran } = useQuran()
  const last = i === levels.length - 1
  const min = i === 0 ? 0 : levels[i - 1].upTo + 1
  const max = last ? LAST : levels[i + 1].upTo - 1
  const count = i === 0 ? 0 : last ? min : l.upTo
  const [preview, setPreview] = useState<string | null>(null)
  // What the picture depends on, as text, so a redraw happens only when it really changed.
  const key = JSON.stringify({ count, levels, designs: props.designs })

  // Redraw shortly after each change.
  useEffect(() => {
    let url: string | null = null
    let stale = false
    const timer = setTimeout(async () => {
      const dep = JSON.parse(key) as { count: number; levels: CardLevel[]; designs: CardDesign[] }
      const v = levelFor(dep.count, { levels: dep.levels })
      const own = dep.designs.find((x) => x.id === v.design)
      const blob = await studentCard(own ?? ((v.design as CardStyle) || 'notebook'), {
        name: 'يوسف',
        dateText: 'النهارده',
        mistakes: sample(dep.count),
        reviewSurahs: [],
        tone: 'playful',
        compare: v.compare,
        mood: v.mood,
        emoji: v.emoji,
        face: v.face,
        wordOf: quran ? (s, a, w) => ayahWords(quran, s, a)[w]?.text : undefined,
        ayahOf: quran ? (s, a) => ayahWords(quran, s, a).map((w) => w.text + w.marks) : undefined,
      })
      if (stale || !blob) return
      url = URL.createObjectURL(blob)
      setPreview(url)
    }, 350)
    return () => {
      stale = true
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [key, quran])

  // Show the chosen design in the strip when the level opens.
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [])

  return (
    <div className="pd-editor">
      <div className="pd-preview">{preview ? <img src={preview} alt={`شكل الصورة بـ ${n(count)} غلطة`} /> : <span className="pd-preview-wait">بيترسم…</span>}</div>

      <div className="pd-fields">
        {!last && i > 0 && (
          <div className="pd-field">
            <span className="pd-label">لحد كام غلطة</span>
            <div className="pd-stepper">
              <button type="button" aria-label="أقل" disabled={l.upTo <= min} onClick={() => props.onChange({ upTo: l.upTo - 1 })}>
                −
              </button>
              <output aria-live="polite">{n(l.upTo)}</output>
              <button type="button" aria-label="أكتر" disabled={l.upTo >= max} onClick={() => props.onChange({ upTo: l.upTo + 1 })}>
                +
              </button>
            </div>
          </div>
        )}

        <div className="pd-field">
          <span className="pd-label" id={`pd-d-${i}`}>
            التصميم
          </span>
          <div className="pd-choices" ref={strip} role="radiogroup" aria-labelledby={`pd-d-${i}`}>
            {[{ id: '', label: i === 0 ? 'شهادة النجوم' : 'تصميم الطالب', icon: i === 0 ? '🏆' : '👤' } as Choice, ...props.choices].map((c) => {
              const other = props.usedBy(c.id)
              return (
                <button
                  key={c.id || 'none'}
                  type="button"
                  role="radio"
                  aria-checked={(l.design ?? '') === c.id}
                  disabled={other >= 0}
                  className="pd-choice"
                  onClick={() => props.onChange({ design: c.id })}
                >
                  <span className="pd-choice-thumb">
                    {c.thumb ? <img src={c.thumb} alt="" /> : c.icon ? <span>{c.icon}</span> : <span className="pd-design-dot" style={{ background: c.dot }} />}
                  </span>
                  <span className="pd-choice-name">{c.label}</span>
                  {other >= 0 && <span className="pd-choice-used">مع {range(levels, other).words}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <label className="pd-field">
          <span className="pd-label">الجملة</span>
          <input value={l.text} onChange={(e) => props.onChange({ text: e.target.value })} placeholder="مثلًا: أحسنت، بارك الله فيك" />
        </label>

        <label className="pd-switch">
          <input type="checkbox" checked={show} onChange={(e) => props.onChange({ showEmoji: e.target.checked })} />
          <span>
            <b>إيموجي ووش فوق في الصورة</b>
            <small>بيتحطوا جوه التصميم في أوله، والكلام بينزل تحتهم</small>
          </span>
        </label>

        {show && (
          <div className="pd-pair">
            <label className="pd-field">
              <span className="pd-label">الإيموجي</span>
              <input value={l.emoji} onChange={(e) => props.onChange({ emoji: e.target.value })} placeholder="🥇🎊" />
            </label>
            <div className="pd-field">
              <span className="pd-label" id={`pd-f-${i}`}>
                الوش
              </span>
              <div className="pd-faces" role="radiogroup" aria-labelledby={`pd-f-${i}`}>
                {FACES.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={l.face === f.id} onClick={() => props.onChange({ face: f.id })}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {props.onRemove && (
          <button type="button" className="link-btn pd-remove" onClick={props.onRemove}>
            احذف المستوى ده
          </button>
        )}
      </div>
    </div>
  )
}

/** When a mistake counts as repeated, and what the picture and the lesson list write beside it. */
function RepeatSection() {
  const { repos } = useData()
  const { profile } = useProfile()
  const r = repeatRule(profile.repeatRule)
  const set = (p: Partial<RepeatRule>) => repos.profile.patch({ repeatRule: { ...profile.repeatRule, ...p } })
  // Opened from the settings' «الغلطة المتكررة» row: bring this part into view.
  const { hash } = useLocation()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (hash !== '#repeat') return
    // After the page above has laid out (the levels load first), or the jump lands short.
    const t = setTimeout(() => ref.current?.scrollIntoView({ block: 'start' }), 150)
    return () => clearTimeout(t)
  }, [hash])
  return (
    <section className="pd-block" aria-label="الغلطة المتكررة" id="repeat" ref={ref}>
      <h2 className="pd-title">الغلطة المتكررة</h2>
      <div className="pd-card">
        <label className="pd-switch">
          <input type="checkbox" checked={r.on} onChange={(e) => set({ on: e.target.checked })} />
          <span>
            <b>علّم على الغلطة لو اتكررت</b>
            <small>في الصورة جنب الملاحظة، وفي أخطاء الحصة</small>
          </span>
        </label>
        {r.on && (
          <>
            <div className="pd-field">
              <span className="pd-label" id="pd-rep-by">
                تتحسب متكررة لو
              </span>
              <div className="pd-faces" role="radiogroup" aria-labelledby="pd-rep-by">
                <button type="button" role="radio" aria-checked={r.by === 'word'} onClick={() => set({ by: 'word' })}>
                  نفس الكلمة
                </button>
                <button type="button" role="radio" aria-checked={r.by === 'ayah'} onClick={() => set({ by: 'ayah' })}>
                  نفس الآية
                </button>
              </div>
            </div>
            <div className="pd-field">
              <span className="pd-label">غلط فيها قبل كده في</span>
              <div className="pd-stepper-row">
                <div className="pd-stepper">
                  <button type="button" aria-label="أقل" disabled={r.times <= 1} onClick={() => set({ times: r.times - 1 })}>
                    −
                  </button>
                  <output aria-live="polite">{n(r.times)}</output>
                  <button type="button" aria-label="أكتر" disabled={r.times >= 5} onClick={() => set({ times: r.times + 1 })}>
                    +
                  </button>
                </div>
                <span>{r.times === 1 ? 'حصة أو أكتر' : r.times === 2 ? 'حصتين أو أكتر' : 'حصص أو أكتر'}</span>
              </div>
            </div>
            <label className="pd-field">
              <span className="pd-label">العلامة</span>
              <input value={profile.repeatRule?.text ?? r.text} onChange={(e) => set({ text: e.target.value })} placeholder={DEFAULT_REPEAT.text} />
            </label>
            <p className="pd-sample" aria-label="شكلها">
              <span>📝 ملاحظة: مد بمقدار ٤ حركات</span> <b>{r.text}</b>
            </p>
            <p className="pd-hint">بتتحسب من الحصص اللي قبل الحصة دي بس. {r.by === 'word' ? 'الغلطة المتسجلة على آية كاملة من غير كلمة بتتقارن بالآية.' : ''}</p>
          </>
        )}
      </div>
    </section>
  )
}
