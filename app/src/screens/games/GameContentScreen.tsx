import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CelebrationsTab } from './CelebrationsTab'
import { Muyassar } from '../../components/Muyassar'
import { wordMeanings, type WordMeaning } from '../../domain/meanings'
import { PageHeader } from '../../components/PageHeader'
import { useData, useGameContent } from '../../data/data'
import { CONTENT_KIND_TEXT, contentFor, surahsWith, type ContentKind, type GameContent, type GameContentInput } from '../../domain/gameContent'
import { ayahCount, surahName } from '../../domain/quran'
import { SURAHS } from '../../domain/surahs'
import { toArabicDigits } from '../../lib/format'
import { useSeedGameContent } from './gameHooks'

type Draft = Record<string, string>

const EMPTY: Record<ContentKind, Draft> = {
  pic: { s: '', emoji: '', hint: '' },
  word: { s: '', a: '', word: '', meaning: '' },
  situation: { s: '', ayahs: '', emoji: '', situation: '', right: '', wrong1: '', wrong2: '', tafsir: '' },
}

function draftOf(x: GameContent): Draft {
  if (x.kind === 'pic') return { s: String(x.s), emoji: x.emoji, hint: x.hint }
  if (x.kind === 'word') return { s: String(x.s), a: x.a ? String(x.a) : '', word: x.word, meaning: x.meaning }
  return {
    s: String(x.s),
    ayahs: x.ayahs.join('، '),
    emoji: x.emoji,
    situation: x.situation,
    right: x.right,
    wrong1: x.wrong[0] ?? '',
    wrong2: x.wrong[1] ?? '',
    tafsir: x.tafsir ?? '',
  }
}

const numbers = (t: string) =>
  t
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .split(/[^0-9]+/)
    .map(Number)
    .filter((n) => n > 0)

/** The item from a draft, or an error message. */
function inputOf(kind: ContentKind, d: Draft): GameContentInput | string {
  const s = Number(d.s)
  if (!s) return 'اختار السورة.'
  if (kind === 'pic') {
    if (!d.emoji.trim() || !d.hint.trim()) return 'اكتب الإيموجي والتلميح.'
    return { kind, s, emoji: d.emoji.trim(), hint: d.hint.trim() }
  }
  if (kind === 'word') {
    if (!d.word.trim() || !d.meaning.trim()) return 'اكتب الكلمة ومعناها.'
    const a = Number(numbers(d.a)[0]) || undefined
    if (a && a > ayahCount(s)) return `${surahName(s)} فيها ${toArabicDigits(ayahCount(s))} آية.`
    return { kind, s, ...(a ? { a } : {}), word: d.word.trim(), meaning: d.meaning.trim() }
  }
  const ayahs = numbers(d.ayahs).filter((a) => a <= ayahCount(s))
  if (!ayahs.length) return 'اكتب رقم آية واحدة على الأقل.'
  if (!d.situation.trim() || !d.right.trim() || !d.wrong1.trim()) return 'اكتب الموقف والدرس الصح واختيار غلط واحد على الأقل.'
  return {
    kind,
    s,
    ayahs,
    emoji: d.emoji.trim() || '🌙',
    situation: d.situation.trim(),
    right: d.right.trim(),
    wrong: [d.wrong1.trim(), d.wrong2.trim()].filter(Boolean),
    ...(d.tafsir.trim() ? { tafsir: d.tafsir.trim() } : {}),
  }
}

/** Route: /games/content — «إدارة الألعاب»: the content some games need, and the celebrations. */
export function GameContentScreen() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'celebrations' ? 'celebrations' : 'content'
  return (
    <>
      <PageHeader
        title="إدارة الألعاب"
        subtitle="جهّز قبل الحصة: محتوى الألعاب والاحتفالات"
        action={
          <Link to="/games" className="btn btn-ghost-light">
            الألعاب
          </Link>
        }
      />
      <div className="seg-tabs gm-manage-tabs" role="tablist" aria-label="إدارة الألعاب">
        <button type="button" role="tab" aria-selected={tab === 'content'} onClick={() => setParams({}, { replace: true })}>
          المحتوى
        </button>
        <button type="button" role="tab" aria-selected={tab === 'celebrations'} onClick={() => setParams({ tab: 'celebrations' }, { replace: true })}>
          الاحتفالات
        </button>
      </div>
      {tab === 'content' ? <ContentTab first={(params.get('kind') as ContentKind) || 'pic'} /> : <CelebrationsTab />}
    </>
  )
}

function ContentTab({ first }: { first: ContentKind }) {
  useSeedGameContent()
  const { repos, notify } = useData()
  const { items } = useGameContent()
  const [kind, setKind] = useState<ContentKind>(first in CONTENT_KIND_TEXT ? first : 'pic')
  const [filter, setFilter] = useState(0)
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null)
  const [error, setError] = useState('')
  // Adding words: from an ayah or a range (filled in by itself), or one word by hand.
  const [byHand, setByHand] = useState(false)

  const list = contentFor(items, kind, filter ? [filter] : undefined).sort((a, b) => a.s - b.s)
  const surahs = surahsWith(items, kind)

  function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const x = inputOf(kind, editing.draft)
    if (typeof x === 'string') return setError(x)
    if (editing.id) repos.gameContent.update(editing.id, x)
    else repos.gameContent.create(x)
    notify('اتحفظ')
    setEditing(null)
    setError('')
  }

  function remove(id: string) {
    if (!window.confirm('حذف العنصر ده؟')) return
    repos.gameContent.remove(id)
    notify('اتحذف')
  }

  const d = editing?.draft
  const set = (k: string, v: string) => setEditing((x) => (x ? { ...x, draft: { ...x.draft, [k]: v } } : x))

  return (
    <>
      <div className="tabs view-tabs" role="tablist" aria-label="نوع المحتوى">
        {(Object.keys(CONTENT_KIND_TEXT) as ContentKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className="tab"
            aria-selected={kind === k}
            onClick={() => {
              setKind(k)
              setFilter(0)
              setEditing(null)
            }}
          >
            {CONTENT_KIND_TEXT[k]} ({toArabicDigits(contentFor(items, k).length)})
          </button>
        ))}
      </div>

      <div className="content-bar card">
        <select aria-label="السورة" value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
          <option value={0}>كل السور ({toArabicDigits(surahs.length)})</option>
          {surahs.map((s) => (
            <option key={s} value={s}>
              {surahName(s)} ({toArabicDigits(contentFor(items, kind, [s]).length)})
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-primary" onClick={() => (setByHand(false), setEditing({ draft: { ...EMPTY[kind], s: filter ? String(filter) : '' } }))}>
          + إضافة
        </button>
      </div>

      {editing && d && kind === 'word' && !editing.id && !byHand && (
        <WordsFromAyahs
          first={Number(d.s) || 0}
          have={items.filter((x) => x.kind === 'word').map((x) => (x.kind === 'word' ? `${x.s}:${x.word}` : ''))}
          onAdd={(s, words) => {
            for (const w of words) repos.gameContent.create({ kind: 'word', s, a: w.a, word: w.word, meaning: w.meaning })
            notify(`اتضاف ${wordsText(words.length)}`)
            setEditing(null)
            setFilter(s)
          }}
          onByHand={() => setByHand(true)}
          onCancel={() => setEditing(null)}
        />
      )}

      {editing && d && !(kind === 'word' && !editing.id && !byHand) && (
        <form className="card content-form" onSubmit={save} aria-label={editing.id ? 'تعديل' : 'إضافة'} noValidate>
          <label className="field">
            <span>السورة</span>
            <select value={d.s} onChange={(e) => set('s', e.target.value)}>
              <option value="">اختار…</option>
              {SURAHS.map(([name], i) => (
                <option key={i} value={i + 1}>
                  {toArabicDigits(i + 1)}. {name}
                </option>
              ))}
            </select>
          </label>
          {kind === 'pic' && (
            <>
              <label className="field">
                <span>الإيموجي (الصورة)</span>
                <input value={d.emoji} onChange={(e) => set('emoji', e.target.value)} placeholder="🐘" />
              </label>
              <label className="field">
                <span>التلميح</span>
                <input value={d.hint} onChange={(e) => set('hint', e.target.value)} placeholder="أصحاب الفيل وأبرهة" />
              </label>
            </>
          )}
          {kind === 'word' && (
            <>
              <div className="form-row">
                <label className="field">
                  <span>الكلمة</span>
                  <input className="is-quran" value={d.word} onChange={(e) => set('word', e.target.value)} />
                </label>
                <label className="field">
                  <span>رقم الآية (اختياري)</span>
                  <input inputMode="numeric" value={d.a} onChange={(e) => set('a', e.target.value)} />
                </label>
              </div>
              <label className="field">
                <span>المعنى</span>
                <input value={d.meaning} onChange={(e) => set('meaning', e.target.value)} />
              </label>
              {(() => {
                const s = Number(d.s)
                const a = Number(numbers(d.a)[0])
                return s && a && a <= ayahCount(s) ? <Muyassar s={s} a={a} onUse={(t) => set('meaning', t)} /> : <p className="field-hint">اكتب رقم الآية، ويظهرلك تفسيرها ومعاني كلماتها الصعبة يساعدوك تكتب المعنى.</p>
              })()}
            </>
          )}
          {kind === 'situation' && (
            <>
              <div className="form-row">
                <label className="field">
                  <span>أرقام الآيات</span>
                  <input value={d.ayahs} onChange={(e) => set('ayahs', e.target.value)} placeholder="٤، ٦" />
                </label>
                <label className="field">
                  <span>إيموجي المشهد</span>
                  <input value={d.emoji} onChange={(e) => set('emoji', e.target.value)} placeholder="🤲💰" />
                </label>
              </div>
              <label className="field">
                <span>الموقف</span>
                <textarea rows={2} value={d.situation} onChange={(e) => set('situation', e.target.value)} />
              </label>
              <label className="field">
                <span>الدرس الصح</span>
                <input value={d.right} onChange={(e) => set('right', e.target.value)} />
              </label>
              <div className="form-row">
                <label className="field">
                  <span>اختيار غلط</span>
                  <input value={d.wrong1} onChange={(e) => set('wrong1', e.target.value)} />
                </label>
                <label className="field">
                  <span>اختيار غلط تاني</span>
                  <input value={d.wrong2} onChange={(e) => set('wrong2', e.target.value)} />
                </label>
              </div>
              <label className="field">
                <span>التفسير المبسّط (اختياري)</span>
                <textarea rows={2} value={d.tafsir} onChange={(e) => set('tafsir', e.target.value)} />
              </label>
            </>
          )}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              حفظ
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(null)}>
              إلغاء
            </button>
          </div>
        </form>
      )}

      {list.length === 0 ? (
        <section className="empty card">
          <p>مفيش {CONTENT_KIND_TEXT[kind]} {filter ? `لسورة ${surahName(filter)}` : 'لسه'}. دوس «إضافة».</p>
        </section>
      ) : (
        <ul className="content-list card" aria-label={CONTENT_KIND_TEXT[kind]}>
          {list.map((x) => (
            <li key={x.id}>
              <span className="content-main">
                {x.kind === 'pic' && (
                  <>
                    <span className="content-emoji">{x.emoji}</span> {x.hint}
                  </>
                )}
                {x.kind === 'word' && (
                  <>
                    <b className="is-quran">{x.word}</b> = {x.meaning}
                  </>
                )}
                {x.kind === 'situation' && (
                  <>
                    <span className="content-emoji">{x.emoji}</span> {x.situation}
                  </>
                )}
                <small>
                  {surahName(x.s)}
                  {x.kind === 'word' && x.a ? ` ${toArabicDigits(x.a)}` : ''}
                  {x.kind === 'situation' ? ` ${x.ayahs.map(toArabicDigits).join('، ')}` : ''}
                </small>
              </span>
              <span className="content-actions">
                <button type="button" className="link-btn" onClick={() => (setEditing({ id: x.id, draft: draftOf(x) }), setError(''))}>
                  تعديل
                </button>
                <button type="button" className="link-btn" onClick={() => remove(x.id)}>
                  حذف
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** «كلمة»، «كلمتين»، «٥ كلمات»، «١١ كلمة». */
const wordsText = (n: number) => (n === 1 ? 'كلمة' : n === 2 ? 'كلمتين' : `${toArabicDigits(n)} ${n <= 10 ? 'كلمات' : 'كلمة'}`)

const ayahSpan = (t: string, max: number): [number, number] | null => {
  const [f, to = f] = numbers(t)
  return f && to >= f && to <= max ? [f, to] : null
}

/** Pick a surah and an ayah or a range: the hard words and their meanings come by themselves; tick the ones to add and edit a meaning if you like. */
function WordsFromAyahs({ first, have, onAdd, onByHand, onCancel }: { first: number; have: string[]; onAdd: (s: number, words: WordMeaning[]) => void; onByHand: () => void; onCancel: () => void }) {
  const [s, setS] = useState(first)
  const [span, setSpan] = useState('')
  const [found, setFound] = useState<{ key: string; words?: (WordMeaning & { on: boolean })[]; failed?: boolean }>({ key: '' })
  const range = s ? ayahSpan(span, ayahCount(s)) : null
  const key = range ? `${s}:${range[0]}-${range[1]}` : ''
  useEffect(() => {
    if (!range) return
    let off = false
    wordMeanings(s, range[0], range[1])
      .then((ws) => !off && setFound({ key, words: ws.map((w) => ({ ...w, on: !have.includes(`${s}:${w.word}`) })) }))
      .catch(() => !off && setFound({ key, failed: true }))
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const now = found.key === key ? found : { key }
  const words = now.words ?? []
  const picked = words.filter((w) => w.on)
  const change = (i: number, p: Partial<WordMeaning & { on: boolean }>) => setFound((f) => ({ ...f, words: f.words?.map((w, j) => (j === i ? { ...w, ...p } : w)) }))

  return (
    <section className="card content-form" aria-label="ضيف كلمات من الآيات">
      <div className="form-row">
        <label className="field">
          <span>السورة</span>
          <select value={s || ''} onChange={(e) => setS(Number(e.target.value))}>
            <option value="">اختار…</option>
            {SURAHS.map(([name], i) => (
              <option key={i} value={i + 1}>
                {toArabicDigits(i + 1)}. {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>الآية أو من–لـ</span>
          <input inputMode="numeric" value={span} onChange={(e) => setSpan(e.target.value)} placeholder="١٤ أو ١٤–٢٠" />
        </label>
      </div>
      {!s ? (
        <p className="field-hint">اختار السورة واكتب رقم آية أو من آية لآية، والكلمات الصعبة ومعانيها هتظهر لوحدها.</p>
      ) : span && !range ? (
        <p className="field-error">{surahName(s)} فيها {toArabicDigits(ayahCount(s))} آية. اكتب رقم آية أو من آية لآية.</p>
      ) : !range ? null : now.failed ? (
        <p className="field-error">مقدرتش أجيب المعاني. اتأكد من النت.</p>
      ) : !now.words ? (
        <p className="field-hint">بيدوّر على الكلمات…</p>
      ) : !words.length ? (
        <p className="field-hint">مفيش كلمات صعبة في الآيات دي. تقدر تكتب كلمة بإيدك.</p>
      ) : (
        <>
          <p className="field-hint">
            لقيت {wordsText(words.length)}. علّم على اللي عاوزها، وتقدر تعدّل المعنى بكلام أبسط.
          </p>
          <ul className="wm-list">
            {words.map((w, i) => (
              <li key={`${w.a}-${w.word}`} className={w.on ? '' : 'is-off'}>
                <label className="wm-pick">
                  <input type="checkbox" checked={w.on} onChange={(e) => change(i, { on: e.target.checked })} aria-label={`ضيف ${w.word}`} />
                  <b className="is-quran">{w.word}</b>
                  <small>آية {toArabicDigits(w.a)}{have.includes(`${s}:${w.word}`) ? '، موجودة قبل كده' : ''}</small>
                </label>
                <input className="wm-meaning" aria-label={`معنى ${w.word}`} value={w.meaning} onChange={(e) => change(i, { meaning: e.target.value })} />
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-primary" disabled={!picked.length || picked.some((w) => !w.meaning.trim())} onClick={() => onAdd(s, picked.map(({ a, word, meaning }) => ({ a, word, meaning: meaning.trim() })))}>
          {picked.length === 1 ? 'ضيف الكلمة' : picked.length === 2 ? 'ضيف الكلمتين' : picked.length ? `ضيف الـ${wordsText(picked.length)}` : 'ضيف'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onByHand}>
          اكتب كلمة بإيدك
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </section>
  )
}
