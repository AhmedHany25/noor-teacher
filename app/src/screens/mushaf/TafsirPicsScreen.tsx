import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { PicViewer } from '../../components/PicViewer'
import { SurahPicker } from '../../components/SurahPicker'
import { useData, useTafsirPics } from '../../data/data'
import { ayahCount, surahName } from '../../domain/quran'
import { builtInPics, picId, picsOf, slidesIn, type PicSlide, type TafsirPic } from '../../domain/tafsirPics'
import { toArabicDigits } from '../../lib/format'
import { dataUrlBytes, picToDataUrl } from '../../lib/picFile'

/** A Firestore document holds up to 1 MB: an ayah's own pictures stay under this. */
const MAX_BYTES = 900_000

/**
 * Route: /tafsir-pics?s=78 — the illustrated tafsir, ayah by ayah: add a picture, change or delete one,
 * write the teacher's own words, or go back to the ready pictures. What changes is kept in the teacher's account.
 */
export function TafsirPicsScreen() {
  const [params, setParams] = useSearchParams()
  const s = Math.min(114, Math.max(1, Number(params.get('s')) || 78))
  const { items: mine, loading } = useTafsirPics()
  const [pics, setPics] = useState<{ slides: PicSlide[]; start: number } | null>(null)
  const n = ayahCount(s)
  const all = slidesIn({ from: { s, a: 1 }, to: { s, a: n } }, mine)
  const withPics = new Set(all.filter((x) => x.src).map((x) => x.a)).size

  return (
    <section className="tafsir-pics">
      <PageHeader title="التفسير المصوّر" subtitle="صورة أو أكتر لكل آية، وكلامك تحتها" />
      <div className="field">
        <span>السورة</span>
        <SurahPicker value={s} onChange={(x) => setParams({ s: String(x) }, { replace: true })} />
      </div>
      <p className="field-hint">
        {withPics ? `${toArabicDigits(withPics)} من ${toArabicDigits(n)} آية ليها صور.` : `سورة ${surahName(s)} لسه مالهاش صور.`}{' '}
        {all.length > 0 && (
          <button type="button" className="link-btn" onClick={() => setPics({ slides: all, start: 0 })}>
            اعرض السورة كلها
          </button>
        )}
      </p>
      {!loading && (
        <ol className="card tp-list" aria-label={`آيات ${surahName(s)}`}>
          {Array.from({ length: n }, (_, i) => (
            <AyahRow
              key={`${s}-${i + 1}`}
              s={s}
              a={i + 1}
              mine={mine}
              onShow={(start) => setPics({ slides: slidesIn({ from: { s, a: i + 1 }, to: { s, a: i + 1 } }, mine), start })}
            />
          ))}
        </ol>
      )}
      {pics && <PicViewer slides={pics.slides} start={pics.start} onClose={() => setPics(null)} />}
    </section>
  )
}

function AyahRow({ s, a, mine, onShow }: { s: number; a: number; mine: TafsirPic[]; onShow: (start: number) => void }) {
  const { repos, notify } = useData()
  const own = mine.find((x) => x.id === picId(s, a))
  const list = picsOf(s, a, mine)
  const ready = builtInPics(s, a)
  const changed = !!own?.pics
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState(own?.text ?? '')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  /** Which picture a chosen file replaces; -1 adds one at the end. */
  const [at, setAt] = useState(-1)

  function save(patch: Partial<TafsirPic>) {
    const next = { s, a, pics: own?.pics, text: own?.text, ...patch }
    // Back to how it was: nothing of the teacher's left.
    if (next.pics === undefined && !next.text) {
      if (own) repos.tafsirPics.remove(own.id)
      return
    }
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as Omit<TafsirPic, 'id'>
    repos.tafsirPics.put(picId(s, a), clean)
  }
  async function picked(f: File | undefined) {
    if (!f) return
    setError('')
    try {
      const url = await picToDataUrl(f)
      const nextList = at < 0 ? [...list, url] : list.map((x, i) => (i === at ? url : x))
      const bytes = nextList.filter((x) => x.startsWith('data:')).reduce((t, x) => t + dataUrlBytes(x), 0)
      if (bytes > MAX_BYTES) {
        setError('الصور على الآية دي بقت كبيرة. شيل صورة الأول أو استخدم صورة أصغر.')
        return
      }
      save({ pics: nextList })
      notify(at < 0 ? `اتضافت صورة للآية ${toArabicDigits(a)}` : `اتغيّرت صورة الآية ${toArabicDigits(a)}`)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <li className="tp-row">
      <div className="tp-head">
        <b>آية {toArabicDigits(a)}</b>
        {changed && <span className="tag">صورك</span>}
      </div>
      {list.length > 0 && (
        <div className="tp-thumbs">
          {list.map((src, i) => (
            <figure key={i} className="tp-thumb">
              <button type="button" className="tp-img" aria-label={`اعرض صورة ${toArabicDigits(i + 1)} للآية ${toArabicDigits(a)}`} onClick={() => onShow(i)}>
                <img src={src} alt="" loading="lazy" />
              </button>
              <figcaption>
                <button type="button" className="link-btn" onClick={() => (setAt(i), file.current?.click())}>
                  غيّر
                </button>
                <button
                  type="button"
                  className="link-btn danger"
                  onClick={() => {
                    if (!confirm(`تشيل الصورة دي من الآية ${toArabicDigits(a)}؟`)) return
                    save({ pics: list.filter((_, j) => j !== i) })
                  }}
                >
                  شيل
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {own?.text && !writing && <p className="tp-text">{own.text}</p>}
      {writing && (
        <div className="field">
          <textarea aria-label={`كلامك على الآية ${toArabicDigits(a)}`} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="اشرح الآية بكلامك، بيظهر تحت الصورة" />
          <div className="tp-actions">
            <button type="button" className="btn btn-primary" onClick={() => (save({ text: text.trim() || undefined }), setWriting(false))}>
              احفظ الكلام
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => (setText(own?.text ?? ''), setWriting(false))}>
              إلغاء
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="tp-actions">
        <button type="button" className="btn btn-quiet" onClick={() => (setAt(-1), file.current?.click())}>
          + صورة
        </button>
        {!writing && (
          <button type="button" className="btn btn-quiet" onClick={() => setWriting(true)}>
            {own?.text ? 'عدّل كلامك' : 'اكتب كلامك'}
          </button>
        )}
        {changed && ready.length > 0 && (
          <button type="button" className="link-btn" onClick={() => confirm('ترجع الصور الجاهزة للآية دي؟ صورك عليها هتتشال.') && save({ pics: undefined })}>
            رجّع الصور الجاهزة
          </button>
        )}
      </div>
      <input ref={file} type="file" accept="image/*" hidden aria-label={`اختار صورة للآية ${toArabicDigits(a)}`} onChange={(e) => (picked(e.target.files?.[0]), (e.target.value = ''))} />
    </li>
  )
}
