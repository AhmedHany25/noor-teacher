import { preparePhoto, removePhoto, savePhoto, updatePhotoSettings, usePhoto } from '../../lib/bgPhoto'
import { PageHeader } from '../../components/PageHeader'
import '../../styles/picture-designs.css'
import { NoteKindsSection } from './NoteKindsSection'
import { useEffect, useId, useState, type ChangeEvent, type ReactNode } from 'react'
import { FONTS, getFont, type FontId } from '../../lib/fonts'
import { useAuth } from '../../auth/auth'
import { useAllStudents, useAcademies, useBoards, useCardDesigns, useCommitments, useData, useGameContent, useGroups, usePayments, useProfile, useSessions, useStudents } from '../../data/data'
import { Link } from 'react-router'
import { DEFAULT_BASE_CURRENCY } from '../../domain/dues'
import { BACKUP_COLLECTIONS, exportBackup, parseBackup, type BackupData, type ImportSummary } from '../../domain/importData'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'
import { deviceLabel, pushSupported } from '../../lib/pushSupport'
import {
  getBold,
  getTextSize,
  setTextSize,
  TEXT_SIZES,
  fontScale,
  setFont,
  type TextSize,
  setBold,
  LOOKS,
  getLook,
  setLook,
  type Look,
} from '../../lib/look'
import { getTheme, setTheme, type Theme } from '../../lib/theme'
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
      <section className="set-account" aria-label="حسابك">
        {user.photoUrl ? (
          <img className="account-photo" src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="set-initial" aria-hidden="true">
            {(user.name || '؟').trim().charAt(0)}
          </span>
        )}
        <div className="account-text">
          <strong>{user.name}</strong>
          {user.email && <span>{user.email}</span>}
        </div>
        <button className="btn btn-quiet" onClick={() => void auth.signOut()}>
          تسجيل الخروج
        </button>
      </section>

      <SetGroup title="الإشعارات">
        <NotificationsSection push={pushApi} />
        <CalendarSection />
      </SetGroup>

      <SetGroup title="الحصص">
        <NoteKindsSection />
        <PictureLinks />
      </SetGroup>

      <SetGroup title="المظهر">
        <LookSection />
        <PhotoSection />
        <TextSection />
      </SetGroup>

      <SetGroup title="بياناتك">
        <BackupSection />
        <ImportSection />
      </SetGroup>

      <p className="app-version">النسخة: {versionText()}</p>
    </>
  )
}

/** A titled group of settings cards. */
function SetGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="set-group" aria-labelledby={id}>
      <h2 id={id} className="set-group-title">
        {title}
      </h2>
      <div className="set-cards">{children}</div>
    </section>
  )
}

/** The mistakes picture and the repeated-mistake rule have their own page; here only the ways to them. */
function PictureLinks() {
  return (
    <section className="settings-block" aria-label="صورة الأخطاء">
      <h3 className="section-title">صورة الأخطاء والغلطة المتكررة</h3>
      <div className="set-rows">
        <Link to="/designs" className="settings-link">
          <span>
            <b>صورة الأخطاء</b>
            <small>شكلها حسب عدد الغلطات: الميداليات، والجمل، والإيموجي، والخلفيات</small>
          </span>
          <span aria-hidden="true">‹</span>
        </Link>
        <Link to="/designs#repeat" className="settings-link">
          <span>
            <b>الغلطة المتكررة</b>
            <small>إمتى الغلطة تتعلّم «متكررة» في الحصص والصورة</small>
          </span>
          <span aria-hidden="true">‹</span>
        </Link>
      </div>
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
    else if (isEmpty(r.data)) setError('الملف فاضي: مفيش فيه بيانات.')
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
      <h3 className="section-title">استرجاع من ملف</h3>
      <p className="field-hint settings-hint">
        اختار نسخة احتياطية نزّلتها من هنا، أو من الموقع القديم (من إعداداته). اللي في الملف بيتضاف لبياناتك، وتقدر تكرر الاسترجاع من غير ما حاجة تتكرر.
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
            {(pending.data.commitments?.length ?? 0) > 0 && <li>{n(pending.data.commitments!.length)} التزام</li>}
            {(pending.data.gameContent?.length ?? 0) + (pending.data.cardDesigns?.length ?? 0) > 0 && <li>محتوى الألعاب وتصميمات الصورة</li>}
            {pending.data.profile && <li>إعداداتك (الإشعارات والكلمات الجاهزة)</li>}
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
  const live = [useAllStudents(), useAcademies(), useGroups(), useSessions(), usePayments(), useCommitments(), useGameContent(), useCardDesigns(), useBoards()]
  const { profile, loading: profileLoading } = useProfile()
  const ready = !profileLoading && live.every((l) => !l.loading)
  const [students, academies, groups, sessions, payments, commitments, gameContent, cardDesigns, boards] = live.map((l) => l.items)

  async function download() {
    let legacy: Record<string, unknown> = {}
    try {
      legacy = await repos.loadLegacy()
    } catch {
      // Offline with nothing cached: the backup still has everything else.
    }
    // Read marks and hidden lists are this device's state, not the teacher's work.
    const { notifySeenAt: _seen, notifyRead: _read, ...prefs } = profile
    void _seen
    void _read
    const data = { students, academies, groups, sessions, payments, commitments, gameContent, cardDesigns, boards, profile: prefs, legacy } as BackupData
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
      <h3 className="section-title">نسخة احتياطية</h3>
      <p className="field-hint settings-hint">
        بياناتك متزامنة على حسابك لوحدها. النسخة دي أمان زيادة: ملف فيه كل حاجة (الطلاب والحصص والفلوس والالتزامات ومحتوى الألعاب والسبورات وإعداداتك)، ترجّعه من «استرجاع من ملف» تحت.
      </p>
      <button type="button" className="btn btn-quiet" onClick={download} disabled={!ready}>
        تنزيل نسخة احتياطية
      </button>
    </section>
  )
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'ليلي' },
]

/** The look (classic, night, paper) and light or dark. */
function LookSection() {
  const [theme, setChoice] = useState<Theme>(getTheme)
  const [look, setLookChoice] = useState<Look>(getLook)

  return (
    <section className="settings-block" aria-label="الشكل والألوان">
      <fieldset className="field">
        <legend className="field-label">الشكل</legend>
        <div className="look-picks">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              type="button"
              className="look-pick"
              aria-pressed={look === l.id}
              onClick={() => {
                setLookChoice(l.id)
                setLook(l.id)
              }}
            >
              <span className="look-swatch" aria-hidden="true">
                {l.swatches.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              <b>{l.label}</b>
              <small>{l.hint}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="field-label">فاتح أو غامق</legend>
        <div className="segmented">
          {THEMES.map((t) => (
            <label key={t.value} className="segment">
              <input
                type="radio"
                name="theme"
                checked={theme === t.value}
                onChange={() => {
                  setChoice(t.value)
                  setTheme(t.value)
                }}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="field-hint settings-hint">«تلقائي» بيمشي مع إعداد الموبايل أو الكمبيوتر. الاختيار محفوظ على الجهاز ده.</p>
    </section>
  )
}

/** Text size and a heavier font, for this device. */
/** «صورة الخلفية»: one photo for this device, in the headers or faintly behind the pages. */
function PhotoSection() {
  const photo = usePhoto()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      await savePhoto(await preparePhoto(file), photo?.mode ?? 'header', photo?.colours ?? true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ماعرفتش أحفظ الصورة.')
    } finally {
      setBusy(false)
    }
  }
  const input = (label: string, primary: boolean) => (
    <label className={`btn ${primary ? 'btn-primary' : 'btn-quiet'} photo-pick`} aria-disabled={busy}>
      {busy ? 'بجهّز الصورة…' : label}
      <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} aria-label={label} />
    </label>
  )
  return (
    <section className="settings-block" aria-label="صورة الخلفية">
      <h3 className="field-label">صورة الخلفية</h3>
      <p className="field-hint">بتتحفظ على قد شاشة الجهاز ده من غير ما تتمطّ، والكلام بيفضل على خلفية سادة عشان يتقري.</p>
      {!photo ? (
        input('اختار صورة', true)
      ) : (
        <>
          <div className="photo-row">
            <span className="photo-thumb" aria-hidden="true" />
            <div>
              <b>صورة محفوظة</b>
              <small className="field-hint">
                {toArabicDigits(photo.w)}×{toArabicDigits(photo.h)} بكسل
              </small>
            </div>
          </div>
          <div className="segmented" role="radiogroup" aria-label="مكان الصورة">
            {(
              [
                ['header', 'في العنوان بس'],
                ['page', 'ورا الصفحة كمان'],
              ] as const
            ).map(([m, t]) => (
              <label key={m} className="segment">
                <input type="radio" name="photo-mode" checked={photo.mode === m} onChange={() => void updatePhotoSettings({ mode: m })} />
                <span>{t}</span>
              </label>
            ))}
          </div>
          <label className="set-switch">
            <span>
              ألوان التطبيق من الصورة <i className="photo-swatch" style={{ background: photo.main }} aria-hidden="true" />
            </span>
            <input type="checkbox" role="switch" checked={photo.colours} onChange={(e) => void updatePhotoSettings({ colours: e.target.checked })} />
          </label>
          <div className="form-actions">
            {input('غيّر الصورة', false)}
            <button type="button" className="btn btn-quiet" onClick={() => void removePhoto()}>
              شيل الصورة
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function TextSection() {
  const [bold, setBoldChoice] = useState(getBold)
  const [textSize, setTextChoice] = useState<TextSize>(getTextSize)
  const [font, setFontChoice] = useState<FontId>(() => getFont().id)
  // Every font's files, to show each one in its own letters (only while this section is open).
  useEffect(() => {
    for (const f of FONTS) void f.load()
  }, [])

  return (
    <section className="settings-block" aria-label="حجم الكلام">
      <fieldset className="field">
        <legend className="field-label">الخط</legend>
        <div className="font-choices">
          {FONTS.map((f) => (
            <label key={f.id} className="font-choice" style={{ fontFamily: f.family, fontSize: `${f.scale / fontScale()}em` }}>
              <input
                type="radio"
                name="app-font"
                checked={font === f.id}
                onChange={() => {
                  setFontChoice(f.id)
                  setFont(f.id)
                }}
              />
              <b>{f.label}</b>
              <span>حصة يوسف ٩:٠٠ ص، سورة النبأ</span>
              <small>{f.hint}</small>
            </label>
          ))}
        </div>
      </fieldset>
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
              <span style={{ fontSize: `${t.px * fontScale()}px` }}>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="set-switch">
        <span>خط أتقل وأوضح</span>
        <input
          type="checkbox"
          role="switch"
          checked={bold}
          onChange={(e) => {
            setBoldChoice(e.target.checked)
            setBold(e.target.checked)
          }}
        />
      </label>
    </section>
  )
}

/** Nothing at all to bring back. */
function isEmpty(d: BackupData): boolean {
  return BACKUP_COLLECTIONS.every((k) => !(d[k]?.length ?? 0)) && !d.profile
}

const versionFmt = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })

/** The build time of the running version, so the teacher can tell whether an update arrived. */
function versionText(): string {
  const v = typeof __APP_VERSION__ === 'string' ? new Date(__APP_VERSION__) : undefined
  return v && !Number.isNaN(v.getTime()) ? versionFmt.format(v) : 'تطوير'
}
