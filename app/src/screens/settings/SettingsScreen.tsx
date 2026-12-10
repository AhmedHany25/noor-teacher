import { PageHeader } from '../../components/PageHeader'
import { NoteKindsSection } from './NoteKindsSection'
import { CardVerdictsSection } from './CardVerdictsSection'
import { useState, type ChangeEvent } from 'react'
import { useAuth } from '../../auth/auth'
import { useAllStudents, useAcademies, useCardDesigns, useData, useGroups, usePayments, useSessions, useStudents } from '../../data/data'
import { Link } from 'react-router'
import { BASE_TEXT } from '../../domain/cardDesign'
import { DEFAULT_BASE_CURRENCY } from '../../domain/dues'
import { exportBackup, parseBackup, type BackupData, type ImportSummary } from '../../domain/importData'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'
import { deviceLabel, pushSupported } from '../../lib/pushSupport'
import {
  GLASS_MAX,
  GLASS_MIN,
  getBold,
  getTextSize,
  setTextSize,
  TEXT_SIZES,
  type TextSize,
  getDesign,
  getGlass,
  getSky,
  getSkyPhoto,
  photoToDataUrl,
  setBold,
  setDesign,
  setGlass,
  setSky,
  setSkyPhoto,
  SKIES,
  ACCENTS,
  getAccent,
  setAccent,
  type Accent,
  type Design,
  type Sky,
} from '../../lib/look'
import { applyTheme, getTheme, setTheme, type Theme } from '../../lib/theme'
import { CalendarSection } from './CalendarSection'
import { NotificationsSection, type PushApi } from './NotificationsSection'

const pushApi: PushApi = {
  supported: pushSupported,
  enable: () => import('../../lib/push').then((m) => m.enablePush()),
  label: () => deviceLabel(),
}

export function SettingsScreen() {
  const auth = useAuth()
  if (auth.status !== 'signedIn') return null
  const { user } = auth

  return (
    <>
      <PageHeader title="الإعدادات" />
      <section className="account" aria-label="الحساب">
        {user.photoUrl && <img className="account-photo" src={user.photoUrl} alt="" referrerPolicy="no-referrer" />}
        <div className="account-text">
          <strong>{user.name}</strong>
          {user.email && <span>{user.email}</span>}
        </div>
        <button className="btn btn-quiet" onClick={() => void auth.signOut()}>
          تسجيل الخروج
        </button>
      </section>

      <NotificationsSection push={pushApi} />
      <CalendarSection />
      <AppearanceSection />
      <NoteKindsSection />
      <CardVerdictsSection />
      <CardDesignsSection />
      <ImportSection />
      <BackupSection />
      <p className="app-version">النسخة: {versionText()}</p>
    </>
  )
}

/** The teacher's own designs for the mistakes picture sent to students. */
function CardDesignsSection() {
  const { items } = useCardDesigns()
  return (
    <section className="settings-block" aria-label="تصميمات صورة الأخطاء">
      <h2 className="section-title">تصميمات صورة الأخطاء</h2>
      <p className="field-hint">اعمل تصميم بكلامك ولونك، أو حط خلفية من عندك (من Canva مثلًا) والأخطاء تتكتب عليها. هيظهر مع الأشكال الجاهزة لما تعمل صورة لطالب.</p>
      {items.length > 0 && (
        <ul className="design-list">
          {items.map((d) => (
            <li key={d.id}>
              <Link to={`/designs/${d.id}`}>
                {d.photo ? <img src={d.photo} alt="" /> : <span className="design-dot" style={{ background: d.color ?? 'var(--emerald)' }} />}
                <b>{d.name}</b>
                <small>{BASE_TEXT[d.base]}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/designs/new" className="btn btn-quiet">
        + تصميم جديد
      </Link>
    </section>
  )
}

function ImportSection() {
  const { repos, notify } = useData()
  const { items: students } = useStudents()
  const [pending, setPending] = useState<{ data: BackupData; summary: ImportSummary; source: 'old' | 'new' } | null>(null)
  const [error, setError] = useState('')

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // allow choosing the same file again
    if (!f) return
    setError('')
    setPending(null)
    const r = parseBackup(await f.text(), DEFAULT_BASE_CURRENCY)
    if (!r.ok) setError(r.error)
    else if (r.summary.students === 0 && r.summary.groups === 0) setError('الملف فاضي: مفيش طلاب ولا حلقات فيه.')
    else setPending({ data: r.data, summary: r.summary, source: r.source })
  }

  function confirm() {
    if (!pending) return
    repos.importAll(pending.data)
    setPending(null)
    notify('تم استيراد البيانات')
  }

  const n = (x: number) => toArabicDigits(x)

  return (
    <section className="settings-block">
      <h2 className="section-title">نقل بياناتك من الموقع القديم</h2>
      <p className="field-hint settings-hint">
        في الموقع القديم افتح الإعدادات ونزّل النسخة الاحتياطية، وبعدها اختار الملف هنا. الموقع القديم مش هيتأثر، وتقدر تكرر الاستيراد من غير ما البيانات تتكرر.
      </p>
      <label className="btn btn-quiet file-btn">
        اختيار ملف
        <input type="file" accept=".json,application/json" aria-label="اختيار ملف النسخة الاحتياطية" onChange={choose} />
      </label>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {pending && (
        <section className="import-summary" aria-label="ملخص الاستيراد">
          <p>
            <strong>{pending.source === 'old' ? 'نسخة من الموقع القديم' : 'نسخة من التطبيق ده'}</strong> وفيها:
          </p>
          <ul>
            <li>{n(pending.summary.students)} طالب</li>
            <li>{n(pending.summary.academies)} أكاديمية</li>
            <li>{n(pending.summary.groups)} حلقة</li>
            <li>{n(pending.summary.sessions)} حصة مسجلة</li>
            {pending.summary.payments > 0 && <li>{n(pending.summary.payments)} مبلغ مستلم</li>}
          </ul>
          {students.length > 0 && (
            <p className="import-warning">عندك {n(students.length)} طالب في التطبيق بالفعل. اللي أضفتهم هنا بنفسك هيفضلوا، فلو نفس الطلاب موجودين في الملف ممكن يتكرروا.</p>
          )}
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={confirm}>
              استيراد
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setPending(null)}>
              إلغاء
            </button>
          </div>
        </section>
      )}
    </section>
  )
}

function BackupSection() {
  const { repos, notify } = useData()
  const { today } = useClock()
  const live = [useAllStudents(), useAcademies(), useGroups(), useSessions(), usePayments()]
  const ready = live.every((l) => !l.loading)
  const [students, academies, groups, sessions, payments] = live.map((l) => l.items)

  async function download() {
    let legacy: Record<string, unknown> = {}
    try {
      legacy = await repos.loadLegacy()
    } catch {
      // Offline with nothing cached: the backup still has everything else.
    }
    const data = { students, academies, groups, sessions, payments, legacy } as BackupData
    const blob = new Blob([exportBackup(data)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `noor-backup-${today}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify('تم تنزيل النسخة الاحتياطية')
  }

  return (
    <section className="settings-block">
      <h2 className="section-title">نسخة احتياطية</h2>
      <p className="field-hint settings-hint">بياناتك متزامنة على حسابك تلقائيًا. النسخة دي أمان زيادة: ملف فيه كل حاجة، تقدر ترجّعه من «اختيار ملف» فوق في أي وقت.</p>
      <button type="button" className="btn btn-quiet" onClick={download} disabled={!ready}>
        تنزيل نسخة احتياطية
      </button>
    </section>
  )
}

const DESIGNS: { value: Design; label: string }[] = [
  { value: 'glass', label: 'الجديد' },
  { value: 'classic', label: 'الكلاسيكي' },
]

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'ليلي' },
]

function AppearanceSection() {
  const { notify } = useData()
  const [theme, setChoice] = useState<Theme>(getTheme)
  const [design, setDesignChoice] = useState<Design>(getDesign)
  const [sky, setSkyChoice] = useState<Sky>(getSky)
  const [photoError, setPhotoError] = useState('')
  const [glass, setGlassChoice] = useState(getGlass)
  const [bold, setBoldChoice] = useState(getBold)
  const [textSize, setTextChoice] = useState<TextSize>(getTextSize)
  const [accent, setAccentChoice] = useState<Accent>(getAccent)
  const hasPhoto = !!getSkyPhoto()

  function choose(t: Theme) {
    setChoice(t)
    setTheme(t)
  }

  function chooseDesign(d: Design) {
    setDesignChoice(d)
    setDesign(d)
    if (d === 'classic') applyTheme(getTheme())
  }

  function chooseSky(k: Sky) {
    setSkyChoice(k)
    setSky(k)
  }

  async function pickPhoto(file: File | undefined) {
    setPhotoError('')
    if (!file) return
    try {
      const url = await photoToDataUrl(file)
      if (!setSkyPhoto(url)) return setPhotoError('الصورة كبيرة على مساحة الجهاز. جرّب صورة أصغر.')
      setSkyChoice('photo')
      notify('اتحطت صورتك خلفية')
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'الصورة دي مش هتنفع. جرّب صورة تانية.')
    }
  }

  return (
    <section className="settings-block">
      <h2 className="section-title">المظهر</h2>
      <fieldset className="field">
        <legend className="field-label">التصميم</legend>
        <div className="segmented">
          {DESIGNS.map((d) => (
            <label key={d.value} className="segment">
              <input type="radio" name="design" checked={design === d.value} onChange={() => chooseDesign(d.value)} />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {design === 'glass' ? (
        <fieldset className="field">
          <legend className="field-label">الخلفية</legend>
          <div className="sky-picks">
            {SKIES.filter((k) => k.id !== 'photo').map((k) => (
              <button key={k.id} type="button" className={`sky-pick sky-${k.id}`} aria-pressed={sky === k.id} onClick={() => chooseSky(k.id)}>
                <span className="sky-swatch" aria-hidden="true" />
                {k.label}
              </button>
            ))}
            {hasPhoto && (
              <button type="button" className="sky-pick sky-photo" aria-pressed={sky === 'photo'} onClick={() => chooseSky('photo')}>
                <span className="sky-swatch" aria-hidden="true" style={{ backgroundImage: `url(${getSkyPhoto()})` }} />
                صورتي
              </button>
            )}
            <label className="sky-pick sky-upload">
              <span className="sky-swatch" aria-hidden="true">
                +
              </span>
              {hasPhoto ? 'غيّر الصورة' : 'صورة من عندك'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
            </label>
          </div>
          {photoError && <p className="field-error">{photoError}</p>}
        </fieldset>
      ) : null}

      {design === 'glass' ? (
        <fieldset className="field">
          <legend className="field-label">لون التطبيق</legend>
          <div className="accent-picks">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className="accent-pick"
                aria-pressed={accent === a.id}
                onClick={() => {
                  setAccentChoice(a.id)
                  setAccent(a.id)
                }}
              >
                <span className="accent-dot" aria-hidden="true" style={{ background: a.color }} />
                {a.label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {design === 'glass' ? (
        <>
          <div className="field glass-range">
            <label htmlFor="glass">وضوح الكروت</label>
            <div className="glass-range-row">
              <span aria-hidden="true">شفاف</span>
              <input
                id="glass"
                type="range"
                min={GLASS_MIN}
                max={GLASS_MAX}
                step={1}
                value={glass}
                aria-valuetext={`${toArabicDigits(glass)}٪`}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setGlassChoice(n)
                  setGlass(n)
                }}
              />
              <span aria-hidden="true">أوضح</span>
            </div>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={bold}
              onChange={(e) => {
                setBoldChoice(e.target.checked)
                setBold(e.target.checked)
              }}
            />
            خط أتقل وأوضح
          </label>
        </>
      ) : (
        <fieldset className="field">
          <legend className="field-label">الألوان</legend>
          <div className="segmented">
            {THEMES.map((t) => (
              <label key={t.value} className="segment">
                <input type="radio" name="theme" checked={theme === t.value} onChange={() => choose(t.value)} />
                <span>{t.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="field">
        <legend className="field-label">حجم الكلام والرسوم</legend>
        <div className="segmented text-sizes">
          {TEXT_SIZES.map((t) => (
            <label key={t.id} className="segment">
              <input
                type="radio"
                name="text-size"
                checked={textSize === t.id}
                onChange={() => {
                  setTextChoice(t.id)
                  setTextSize(t.id)
                }}
              />
              <span style={{ fontSize: `${t.px}px` }}>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="field-hint settings-hint">
        {design === 'glass' ? 'الصورة بتفضل على الجهاز ده بس ومش بتترفع في أي مكان.' : '«تلقائي» بيمشي مع إعداد الموبايل أو الكمبيوتر.'} الاختيار محفوظ على الجهاز ده.
      </p>
    </section>
  )
}

const versionFmt = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })

/** The build time of the running version, so the teacher can tell whether an update arrived. */
function versionText(): string {
  const v = typeof __APP_VERSION__ === 'string' ? new Date(__APP_VERSION__) : undefined
  return v && !Number.isNaN(v.getTime()) ? versionFmt.format(v) : 'تطوير'
}
