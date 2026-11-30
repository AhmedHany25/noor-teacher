import { useState } from 'react'
import { Field } from '../../components/Field'
import { useData, useProfile } from '../../data/data'
import { PROBLEM_TEXT, validCalendarId } from '../../domain/calendarSync'
import { agoText, toArabicDigits } from '../../lib/format'
import { useNowMs } from './useNowMs'

const API_URL = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=noor-alquran-teacher'
const NEW_CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/r/settings/createcalendar'

/** Reminders that ring without internet, through two Google calendars the sender fills. */
export function CalendarSection() {
  const { repos, notify } = useData()
  const { profile, loading } = useProfile()
  const now = useNowMs()
  if (loading) return null
  const cal = profile.calendar ?? {}
  const status = profile.calendarStatus ?? {}
  const on = !!(cal.lessons || cal.commitments)

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      notify('اتنسخ')
    } catch {
      notify('مقدرتش أنسخ. حدّده وانسخه بإيدك.')
    }
  }

  return (
    <section className="settings-block" aria-label="تذكير من غير نت">
      <h2 className="section-title">تذكير من غير نت</h2>
      <p className="field-hint settings-hint">حصصك والتزاماتك لـ٢١ يوم جاية تتكتب في تقويم جوجل على موبايلك، والموبايل ينبّهك في ميعادها حتى والنت مقفول.</p>

      {!cal.wanted ? (
        <button type="button" className="btn btn-primary" onClick={() => repos.profile.patch({ calendar: { ...cal, wanted: true } })}>
          ابدأ الإعداد
        </button>
      ) : (
        <>
          {on && (
            <p className={status.problem ? 'field-error' : 'field-hint'} role="status">
              {status.problem
                ? `⚠️ ${PROBLEM_TEXT[status.problem]}`
                : status.at
                  ? `✅ شغال: ${toArabicDigits(status.count ?? 0)} موعد في التقويم، آخر مزامنة ${agoText(status.at, now)}.`
                  : 'مستني أول مزامنة (خلال ٥ دقايق، من ٥ الصبح لنص الليل).'}
            </p>
          )}
          <details className="more" open={!on || !!status.problem}>
            <summary>خطوات الإعداد (مرة واحدة، من الكمبيوتر)</summary>
            <ol className="more-body calendar-steps">
              <li>
                افتح{' '}
                <a href={API_URL} target="_blank" rel="noreferrer">
                  صفحة Google Calendar API
                </a>{' '}
                ودوس <b>Enable</b>.
              </li>
              <li>
                اعمل تقويمين جداد من{' '}
                <a href={NEW_CALENDAR_URL} target="_blank" rel="noreferrer">
                  هنا
                </a>
                : «حصص نور القرآن» و«التزامات نور القرآن».
              </li>
              <li>
                في إعدادات كل تقويم، من «المشاركة مع أشخاص معيّنين»، ضيف العنوان ده واختار <b>«إجراء تغييرات على الأحداث»</b>:
                {status.email ? (
                  <span className="calendar-email">
                    <code dir="ltr">{status.email}</code>
                    <button type="button" className="btn btn-quiet" onClick={() => void copy(status.email!)}>
                      نسخ
                    </button>
                  </span>
                ) : (
                  <span className="field-hint"> العنوان هيظهر هنا خلال ٥ دقايق.</span>
                )}
              </li>
              <li>
                من نفس الصفحة انسخ «معرّف التقويم» (بيخلص بـ <code dir="ltr">@group.calendar.google.com</code>) وحطه هنا:
                <IdField key={`l-${cal.lessons ?? ''}`} id="cal-lessons" label="معرّف تقويم الحصص" value={cal.lessons ?? ''} other={cal.commitments} onSave={(v) => repos.profile.patch({ calendar: { ...cal, lessons: v } })} />
                <IdField
                  key={`c-${cal.commitments ?? ''}`}
                  id="cal-commitments"
                  label="معرّف تقويم الالتزامات"
                  value={cal.commitments ?? ''}
                  other={cal.lessons}
                  onSave={(v) => repos.profile.patch({ calendar: { ...cal, commitments: v } })}
                />
              </li>
              <li>في إعدادات كل تقويم، من «إشعارات الأحداث»، ضيف إشعار بالوقت اللي يناسبك (مثلًا قبلها بـ ١٥ دقيقة).</li>
              <li>على الموبايل، في تطبيق Google Calendar، اتأكد إن التقويمين ظاهرين ومتعلّم عليهم في القايمة، والمزامنة شغالة.</li>
            </ol>
          </details>
        </>
      )}
    </section>
  )
}

function IdField({ id, label, value, other, onSave }: { id: string; label: string; value: string; other?: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value)
  const [error, setError] = useState('')
  function save() {
    const v = text.trim()
    if (v && !validCalendarId(v)) return setError('المعرّف لازم يخلص بـ @group.calendar.google.com. ماينفعش تقويمك الأساسي.')
    if (v && v === other) return setError('ده معرّف التقويم التاني. كل واحد ليه تقويم لوحده.')
    setError('')
    onSave(v)
  }
  return (
    <Field id={id} label={label} error={error || undefined}>
      <span className="calendar-id">
        <input id={id} dir="ltr" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button type="button" className="btn btn-quiet" aria-label={`حفظ ${label}`} onClick={save} disabled={text.trim() === value}>
          حفظ
        </button>
      </span>
    </Field>
  )
}
