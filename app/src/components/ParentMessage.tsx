import { useState } from 'react'
import { useCardDesigns, useData, useProfile, useSessions } from '../data/data'
import type { Session } from '../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../domain/countries'
import { parentMessage } from '../domain/message'
import { previousMistakeCount, repeatChecker, repeatRule } from '../domain/notes'
import { noteKinds } from '../domain/tajweed'
import { ayahWords } from '../domain/mushaf'
import { whatsappNumber, type Student } from '../domain/student'
import { longDate, toArabicDigits } from '../lib/format'
import { CARD_STYLES, levelFor, studentCard, toneFor, TONES, type CardStyle, type Tone } from '../lib/cards'
import { Link } from 'react-router'
import { useQuran } from '../lib/quranText'

const sentAt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' })

/** The parent's WhatsApp message for one student in one lesson: editable, then sent with one tap. */
export function ParentMessage({ session, student }: { session: Session; student: Pick<Student, 'id' | 'name' | 'guardianPhone' | 'timeZone' | 'age' | 'cardStyle' | 'cardTone'> }) {
  const { repos } = useData()
  const status = session.attendance[student.id]?.status ?? 'p'
  const { quran } = useQuran()
  const note = session.notes?.[student.id]
  const wordOf = quran ? (s: number, a: number, w: number) => ayahWords(quran, s, a)[w]?.text : undefined
  const { items: sessions } = useSessions()
  const previous = previousMistakeCount(sessions, student.id, session.date)
  const { profile } = useProfile()
  // Mistakes already made in earlier lessons (the teacher's rule) get the «repeated» mark.
  const repeat = repeatRule(profile.repeatRule)
  const isRepeated = repeatChecker(sessions, student.id, session.date, repeat)
  const generated = parentMessage({ name: student.name, dateText: longDate(session.date), status, note, wordOf, previous, kinds: noteKinds(profile.noteKinds) })
  // Attended: a picture of the places, or the star certificate when there was no mistake at all.
  const hasMarks = status === 'p'
  const perfect = !note?.mistakes?.length
  const [card, setCard] = useState<{ url: string; file: File } | null>(null)
  const [cardError, setCardError] = useState('')
  const { items: designs } = useCardDesigns()
  // A built-in design, or one of the teacher's own; a deleted own design falls back to the notebook.
  const builtIns = CARD_STYLES.filter((x) => !profile.hiddenCardStyles?.includes(x.id))
  const known = (id?: string): id is string => !!id && (builtIns.some((x) => x.id === id) || designs.some((x) => x.id === id))
  // The design set in settings for today's number of mistakes comes first, then the student's own.
  const levelDesign = levelFor(note?.mistakes?.length ?? 0, profile.cardVerdicts).design
  const [picked, setPicked] = useState<string | null>(null)
  const style: string = picked ?? (known(levelDesign) ? levelDesign : known(student.cardStyle) ? student.cardStyle : 'notebook')
  const tone = toneFor(student)
  // Follow the saved notes until the teacher edits the text by hand.
  const [custom, setCustom] = useState<string | null>(null)
  const text = custom ?? generated
  const phone = student.guardianPhone ? whatsappNumber(student.guardianPhone, student.timeZone, DEFAULT_TIME_ZONE) : null
  const href = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`
  const sent = session.sent?.[student.id]

  async function makeCard(look: { style: string; tone: Tone } = { style, tone }) {
    setCardError('')
    const mistakes = note?.mistakes ?? []
    const input = {
      name: student.name,
      dateText: longDate(session.date),
      mistakes,
      reviewSurahs: note?.reviewSurahs ?? [],
      reviewPassages: note?.reviewPassages ?? [],
      tone: look.tone,
      wordOf,
      ayahOf: quran ? (s: number, a: number) => ayahWords(quran, s, a).map((w) => w.text + w.marks) : undefined,
      ...(() => {
        const v = levelFor(mistakes.length, profile.cardVerdicts)
        return { compare: v.compare, mood: v.mood, emoji: v.emoji, face: v.face }
      })(),
      repeated: isRepeated,
      repeatText: repeat.text,
    }
    const own = designs.find((x) => x.id === look.style)
    const blob = await studentCard(own ?? (look.style as CardStyle), input)
    if (!blob) return setCardError('الجهاز ده مش قادر يرسم الصورة.')
    if (card) URL.revokeObjectURL(card.url)
    const file = new File([blob], `مراجعة-${student.name}.png`, { type: 'image/png' })
    setCard({ url: URL.createObjectURL(blob), file })
  }

  /** Changes this student's picture design or colours, remembers it, and redraws. */
  function setLook(look: { style: string; tone: Tone }) {
    // With a design for this number of mistakes, a pick here is for this picture only.
    setPicked(look.style)
    repos.students.patch(student.id, known(levelDesign) ? { cardTone: look.tone } : { cardStyle: look.style, cardTone: look.tone })
    void makeCard(look)
  }

  async function shareCard() {
    if (!card) return
    try {
      await navigator.share({ files: [card.file], title: card.file.name })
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
          <>
            <button type="button" className="btn btn-quiet" onClick={() => void makeCard()}>
              {perfect ? '🏆 شهادة ممتاز للطالب' : '📒 صورة الأخطاء للطالب'}
            </button>
          </>
        )}
      </div>
      {cardError && <p className="field-error">{cardError}</p>}
      {card && (
        <div className="mistake-card">
          {!perfect && (
            <div className="card-looks">
              <div className="card-look" role="group" aria-label="شكل الصورة">
                {[...builtIns.filter((x) => x.id !== 'stars'), ...designs.filter((x) => x.base !== 'stars').map((x) => ({ id: x.id, label: x.name }))].map((x) => (
                  <button key={x.id} type="button" aria-pressed={style === x.id} onClick={() => setLook({ style: x.id, tone })}>
                    {x.label}
                  </button>
                ))}
                <Link to="/designs/new" className="card-look-new">
                  + تصميم
                </Link>
              </div>
              <div className="card-look" role="group" aria-label="ألوان الصورة">
                {TONES.map((x) => (
                  <button key={x.id} type="button" aria-pressed={tone === x.id} onClick={() => setLook({ style, tone: x.id })}>
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <img src={card.url} alt={`مراجعة أخطاء ${student.name}`} />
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
