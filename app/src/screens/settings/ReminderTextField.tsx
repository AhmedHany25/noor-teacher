import { useState } from 'react'
import { useData, useProfile } from '../../data/data'
import { DEFAULT_REMINDER_TEMPLATE, REMINDER_FIELDS, fillReminderTemplate } from '../../domain/studentReminders'

/** The teacher's own words for the WhatsApp reminder to families, with a live preview. */
export function ReminderTextField() {
  const { repos, notify } = useData()
  const { profile } = useProfile()
  const saved = profile.reminderTemplate ?? DEFAULT_REMINDER_TEMPLATE
  const [text, setText] = useState(saved)
  const [cursor, setCursor] = useState<number>()
  const missing = !text.includes('{الوقت}')

  function save(v: string) {
    const clean = v.trim()
    repos.profile.patch({ reminderTemplate: !clean || clean === DEFAULT_REMINDER_TEMPLATE ? null : clean })
    notify('اتحفظ نص التذكير')
  }

  function insert(field: string) {
    const at = cursor ?? text.length
    setText(text.slice(0, at) + field + text.slice(at))
    setCursor(at + field.length)
  }

  return (
    <details className="more reminder-text-box">
      <summary>نص رسالة التذكير لأولياء الأمور</summary>
      <div className="more-body">
        <label className="field">
          <span>النص</span>
          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
          />
        </label>
        <div className="reminder-fields" role="group" aria-label="ضيف للنص">
          {REMINDER_FIELDS.map((f) => (
            <button key={f.key} type="button" className="kind-chip" onClick={() => insert(f.key)} title={f.hint}>
              + {f.label}
            </button>
          ))}
        </div>
        <p className="field-hint">الحاجات اللي بين القوسين بتتغير لوحدها لكل طالب. مثلًا {'{الوقت}'} بيبقى «٥:٠٠ م بتوقيت السعودية» للطالب اللي برّه مصر.</p>
        {missing && <p className="field-error">النص مافيهوش {'{الوقت}'}، فولي الأمر مش هيعرف معاد الحصة.</p>}
        <p className="field-hint">شكل الرسالة:</p>
        <p className="reminder-preview">{fillReminderTemplate(text, { name: 'يوسف', day: 'بكرة', time: '٥:٠٠ م', link: 'https://meet.google.com/abc-defg-hij' })}</p>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" disabled={text === saved} onClick={() => save(text)}>
            حفظ النص
          </button>
          {saved !== DEFAULT_REMINDER_TEMPLATE && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                setText(DEFAULT_REMINDER_TEMPLATE)
                save(DEFAULT_REMINDER_TEMPLATE)
              }}
            >
              رجّع النص الأصلي
            </button>
          )}
        </div>
      </div>
    </details>
  )
}
