import { useState } from 'react'
import { useData } from '../data/data'
import type { Session } from '../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../domain/countries'
import { parentMessage } from '../domain/message'
import { ayahWords } from '../domain/mushaf'
import { whatsappNumber, type Student } from '../domain/student'
import { longDate, toArabicDigits } from '../lib/format'
import { mistakeCard } from '../lib/mistakeCard'
import { useQuran } from '../lib/quranText'

const sentAt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' })

/** The parent's WhatsApp message for one student in one lesson: editable, then sent with one tap. */
export function ParentMessage({ session, student }: { session: Session; student: Pick<Student, 'id' | 'name' | 'guardianPhone' | 'timeZone'> }) {
  const { repos } = useData()
  const status = session.attendance[student.id]?.status ?? 'p'
  const { quran } = useQuran()
  const note = session.notes?.[student.id]
  const wordOf = quran ? (s: number, a: number, w: number) => ayahWords(quran, s, a)[w]?.text : undefined
  const generated = parentMessage({ name: student.name, dateText: longDate(session.date), status, note, wordOf })
  const hasMarks = status === 'p' && !!(note?.mistakes?.length || note?.reviewSurahs?.length)
  const [card, setCard] = useState<{ url: string; file: File } | null>(null)
  const [cardError, setCardError] = useState('')
  // Follow the saved notes until the teacher edits the text by hand.
  const [custom, setCustom] = useState<string | null>(null)
  const text = custom ?? generated
  const phone = student.guardianPhone ? whatsappNumber(student.guardianPhone, student.timeZone, DEFAULT_TIME_ZONE) : null
  const href = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`
  const sent = session.sent?.[student.id]

  async function makeCard() {
    setCardError('')
    const blob = await mistakeCard({ name: student.name, dateText: longDate(session.date), mistakes: note?.mistakes ?? [], reviewSurahs: note?.reviewSurahs ?? [], wordOf })
    if (!blob) return setCardError('الجهاز ده مش قادر يرسم الصورة.')
    if (card) URL.revokeObjectURL(card.url)
    setCard({ url: URL.createObjectURL(blob), file: new File([blob], `مفكرة-${student.name}.png`, { type: 'image/png' }) })
  }

  async function shareCard() {
    if (!card) return
    try {
      await navigator.share({ files: [card.file], title: `مفكرة ${student.name}` })
    } catch {
      // Closed the share sheet, or sharing failed: the download link stays there.
    }
  }

  function markSent() {
    repos.sessions.patch(session.id, { sent: { ...session.sent, [student.id]: Date.now() } })
  }

  return (
    <section className="lesson-section card message" aria-label={`رسالة ولي أمر ${student.name}`}>
      <div className="message-head">
        <h2 className="lesson-section-title">رسالة ولي أمر {student.name}</h2>
        {sent && <span className="tag tag-sent">اتبعت ✓ {toArabicDigits(sentAt.format(new Date(sent)))}</span>}
      </div>
      <label className="sr-only" htmlFor={`msg-${student.id}`}>
        نص الرسالة
      </label>
      <textarea id={`msg-${student.id}`} className="message-text" rows={8} value={text} onChange={(e) => setCustom(e.target.value)} />
      {custom !== null && (
        <button type="button" className="link-btn message-reset" onClick={() => setCustom(null)}>
          رجّع النص من الملاحظات
        </button>
      )}
      {!phone && <p className="field-hint">مفيش رقم واتساب لولي الأمر. هتختار المحادثة بنفسك، أو ضيف الرقم من بيانات الطالب.</p>}
      <div className="form-actions">
        <a href={href} target="_blank" rel="noreferrer" className="btn btn-primary btn-wa-send" onClick={markSent}>
          إرسال على واتساب
        </a>
        <button type="button" className="btn btn-quiet" onClick={() => void navigator.clipboard?.writeText(text)}>
          نسخ
        </button>
        {hasMarks && (
          <button type="button" className="btn btn-quiet" onClick={() => void makeCard()}>
            📒 صورة الأخطاء للطالب
          </button>
        )}
      </div>
      {cardError && <p className="field-error">{cardError}</p>}
      {card && (
        <div className="mistake-card">
          <img src={card.url} alt={`مفكرة أخطاء ${student.name}`} />
          <div className="form-actions">
            {typeof navigator.canShare === 'function' && navigator.canShare({ files: [card.file] }) && (
              <button type="button" className="btn btn-primary" onClick={() => void shareCard()}>
                مشاركة الصورة (واتساب)
              </button>
            )}
            <a className="btn btn-quiet" href={card.url} download={card.file.name}>
              تنزيل الصورة
            </a>
          </div>
        </div>
      )}
    </section>
  )
}
