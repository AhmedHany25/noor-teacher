import { PageHeader } from '../../components/PageHeader'
import '../../styles/picture-designs.css'
import { NoteKindsSection } from './NoteKindsSection'
import { useState, type ChangeEvent } from 'react'
import { useAuth } from '../../auth/auth'
import { useAllStudents, useAcademies, useData, useGroups, usePayments, useSessions, useStudents } from '../../data/data'
import { Link } from 'react-router'
import { DEFAULT_BASE_CURRENCY } from '../../domain/dues'
import { exportBackup, parseBackup, type BackupData, type ImportSummary } from '../../domain/importData'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'
import { deviceLabel, pushSupported } from '../../lib/pushSupport'
import {
  getBold,
  getTextSize,
  setTextSize,
  TEXT_SIZES,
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
      <PictureLink />
      <ImportSection />
      <BackupSection />
      <p className="app-version">النسخة: {versionText()}</p>
    </>
  )
}

/** The mistakes picture has its own page; here only the way to it. */
function PictureLink() {
  return (
    <section className="settings-block" aria-label="صورة الأخطاء">
      <h2 className="section-title">صورة الأخطاء</h2>
      <Link to="/designs" className="settings-link">
        <span>
          <b>شكل الصورة حسب عدد الغلطات، وتصميماتك</b>
          <small>الميداليات، والجمل، والإيموجي، والخلفيات</small>
        </span>
        <span aria-hidden="true">‹</span>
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

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'ليلي' },
]

function AppearanceSection() {
  const [theme, setChoice] = useState<Theme>(getTheme)
  const [bold, setBoldChoice] = useState(getBold)
  const [textSize, setTextChoice] = useState<TextSize>(getTextSize)
  const [look, setLookChoice] = useState<Look>(getLook)

  function choose(t: Theme) {
    setChoice(t)
    setTheme(t)
  }

  return (
    <section className="settings-block">
      <h2 className="section-title">المظهر</h2>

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
              <input type="radio" name="theme" checked={theme === t.value} onChange={() => choose(t.value)} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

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
        «تلقائي» بيمشي مع إعداد الموبايل أو الكمبيوتر. الاختيار محفوظ على الجهاز ده.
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
