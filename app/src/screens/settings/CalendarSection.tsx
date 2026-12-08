import { useState } from 'react'
import { Field } from '../../components/Field'
import { useData, useProfile } from '../../data/data'
import { CALENDAR_NAMES, PROBLEM_TEXT, validCalendarId } from '../../domain/calendarSync'
import { DEFAULT_NOTIFY } from '../../domain/reminders'
import { agoText, toArabicDigits } from '../../lib/format'
import { useNowMs } from './useNowMs'

const API_URL = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=noor-alquran-teacher'
const NEW_CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/r/settings/createcalendar'

/** Reminders that ring without internet, through the Google calendars the sender fills. */
export function CalendarSection() {
  const { repos, notify } = useData()
  const { profile, loading } = useProfile()
  const now = useNowMs()
  if (loading) return null
  const cal = profile.calendar ?? {}
  const status = profile.calendarStatus ?? {}
  const on = !!(cal.lessons || cal.commitments || cal.alerts)
  const notifySettings = { ...DEFAULT_NOTIFY, ...profile.notify }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      notify('اتنسخ')
    } catch {
      notify('مقدرتش أنسخ. حدّده وانسخه بإيدك.')
    }
  }

  const address = status.email ? (
    <span className="calendar-email">
      <code dir="ltr">{status.email}</code>
      <button type="button" className="btn btn-quiet" onClick={() => void copy(status.email!)}>
        نسخ
      </button>
    </span>
  ) : (
    <span className="field-hint"> العنوان هيظهر هنا خلال ٥ دقايق.</span>
  )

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
                ? `⚠️ ${status.where ? `تقويم ${CALENDAR_NAMES[status.where]}: ` : ''}${PROBLEM_TEXT[status.problem]}`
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
                في إعدادات كل تقويم، من «المشاركة مع أشخاص معيّنين»، ضيف العنوان ده واختار <b>«إجراء تغييرات على الأحداث»</b>:{address}
              </li>
              <li>
                من نفس الصفحة انسخ «معرّف التقويم» (بيخلص بـ <code dir="ltr">@group.calendar.google.com</code>) وحطه هنا:
                <IdField
                  key={`l-${cal.lessons ?? ''}`}
                  id="cal-lessons"
                  label="معرّف تقويم الحصص"
                  value={cal.lessons ?? ''}
                  others={[cal.commitments, cal.alerts]}
                  onSave={(v) => repos.profile.patch({ calendar: { ...cal, lessons: v } })}
                />
                <IdField
                  key={`c-${cal.commitments ?? ''}`}
                  id="cal-commitments"
                  label="معرّف تقويم الالتزامات"
                  value={cal.commitments ?? ''}
                  others={[cal.lessons, cal.alerts]}
                  onSave={(v) => repos.profile.patch({ calendar: { ...cal, commitments: v } })}
                />
              </li>
              <li>في إعدادات كل تقويم، من «إشعارات الأحداث»، ضيف إشعار بالوقت اللي يناسبك (مثلًا قبلها بـ ١٥ دقيقة).</li>
              <li>على الموبايل، في تطبيق Google Calendar، اتأكد إن التقويمين ظاهرين ومتعلّم عليهم في القايمة، والمزامنة شغالة.</li>
            </ol>
          </details>
          <details className="more">
            <summary>{cal.alerts ? 'ملخص الصبح وتذكير الأهالي' : 'ضيف ملخص الصبح وتذكير الأهالي (تقويم تالت)'}</summary>
            <ol className="more-body calendar-steps">
              <li>
                اعمل{' '}
                <a href={NEW_CALENDAR_URL} target="_blank" rel="noreferrer">
                  تقويم جديد
                </a>{' '}
                باسم «تنبيهات نور القرآن»، وشاركه مع نفس العنوان واختار <b>«إجراء تغييرات على الأحداث»</b>:{address}
              </li>
              <li>
                من «إشعارات الأحداث» ضيف إشعار <b>«٠ دقيقة»</b> عشان ينبّهك في ميعاده بالظبط، وامسح أي إشعار تاني.
              </li>
              <li>
                انسخ معرّف التقويم وحطه هنا:
                <IdField
                  key={`a-${cal.alerts ?? ''}`}
                  id="cal-alerts"
                  label="معرّف تقويم التنبيهات"
                  value={cal.alerts ?? ''}
                  others={[cal.lessons, cal.commitments]}
                  onSave={(v) => repos.profile.patch({ calendar: { ...cal, alerts: v } })}
                />
              </li>
              <li>على الموبايل، اتأكد إن التقويم ده متعلّم عليه في القايمة.</li>
            </ol>
            <p className="field-hint">
              المواعيد من إعدادات الإشعارات فوق.{!notifySettings.morningOn && ' ملخص الصبح مقفول دلوقتي، فعّله عشان يتكتب.'} لو بعت تذكير لولي أمر والنت مقفول، التقويم ممكن يفكّرك
              بيه تاني.
            </p>
          </details>
        </>
      )}
    </section>
  )
}

function IdField({ id, label, value, others, onSave }: { id: string; label: string; value: string; others: (string | undefined)[]; onSave: (v: string) => void }) {
  const [text, setText] = useState(value)
  const [error, setError] = useState('')
  function save() {
    const v = text.trim()
    if (v && !validCalendarId(v)) return setError('المعرّف لازم يخلص بـ @group.calendar.google.com. ماينفعش تقويمك الأساسي.')
    if (v && others.includes(v)) return setError('ده معرّف تقويم تاني. كل واحد ليه تقويم لوحده.')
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
