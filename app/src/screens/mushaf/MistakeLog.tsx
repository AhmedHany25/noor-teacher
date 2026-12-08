import { useState } from 'react'
import type { Session } from '../../domain/attendance'
import { ayahWords, type QuranText } from '../../domain/mushaf'
import { MISTAKE_TEXT, mistakeLog, sortMistakes, type Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { longDate, toArabicDigits } from '../../lib/format'

type Tab = 'lesson' | 'surah' | 'before'

/** Common things to write as the right reading; any other text works too. */
const FIX_HINTS = [
  'غنة بمقدار حركتين',
  'مد بمقدار ٤ أو ٥ حركات',
  'مد بمقدار ٦ حركات',
  'إخفاء',
  'إدغام',
  'إظهار',
  'إقلاب',
  'قلقلة',
  'تفخيم',
  'ترقيق',
  'بالفتح',
  'بالضم',
  'بالكسر',
  'بالسكون',
  'بالشدة',
]

/**
 * What the student got wrong before, beside the mushaf while reciting: this surah's mistakes from
 * earlier lessons, the last lessons' mistakes to review, and this lesson's with the right reading.
 */
export function MistakeLog({
  quran,
  sessions,
  studentId,
  session,
  surah,
  lessonMistakes,
  onGo,
  onFix,
}: {
  quran: QuranText | undefined
  sessions: Session[]
  studentId: string
  session: Session | undefined
  surah: number
  lessonMistakes: Mistake[]
  onGo: (s: number, a: number) => void
  onFix: ((m: Mistake, note: string) => void) | undefined
}) {
  const inSurah = mistakeLog(sessions, studentId, { surah, skipSessionId: session?.id })
  const before = mistakeLog(sessions, studentId, { skipSessionId: session?.id })
    .filter((e) => !session || e.date < session.date)
    .slice(0, 3)
  const [tab, setTab] = useState<Tab>(inSurah.length ? 'surah' : lessonMistakes.length ? 'lesson' : 'before')
  const word = (m: Mistake) => (m.w !== undefined && quran ? ayahWords(quran, m.s, m.a)[m.w]?.text : undefined)
  const surahCount = inSurah.reduce((n, e) => n + e.mistakes.length, 0)

  if (!inSurah.length && !before.length && !lessonMistakes.length) return null

  const chip = (m: Mistake, withSurah: boolean, key: string) => (
    <li key={key}>
      <button type="button" className={`log-chip mk-${m.type}`} onClick={() => onGo(m.s, m.a)}>
        {word(m) ? <b>{word(m)}</b> : null}
        <span>
          {withSurah ? `${surahName(m.s)} ` : 'آية '}
          {toArabicDigits(m.a)}
        </span>
        {m.note && <small>الصح: {m.note}</small>}
      </button>
    </li>
  )

  const entries = (list: typeof inSurah, withSurah: boolean) => (
    <ol className="log-lessons">
      {list.map((e) => (
        <li key={e.sessionId}>
          <h3>{longDate(e.date)}</h3>
          {e.reviewSurahs.map((s) => (
            <p key={s} className="log-review">
              🔁 سورة {surahName(s)} كلها كانت محتاجة مراجعة
            </p>
          ))}
          {e.mistakes.length > 0 && <ul className="log-chips">{e.mistakes.map((m, i) => chip(m, withSurah, `${e.sessionId}-${i}`))}</ul>}
        </li>
      ))}
    </ol>
  )

  return (
    <section className="mistake-log card" aria-label="سجل الأخطاء">
      <div className="segmented log-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'surah'} onClick={() => setTab('surah')}>
          السورة دي قبل كده ({toArabicDigits(surahCount)})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'before'} onClick={() => setTab('before')}>
          الحصص اللي فاتت
        </button>
        <button type="button" role="tab" aria-selected={tab === 'lesson'} onClick={() => setTab('lesson')}>
          الحصة دي ({toArabicDigits(lessonMistakes.length)})
        </button>
      </div>

      {tab === 'surah' &&
        (inSurah.length ? (
          <>
            <p className="field-hint">غلطاته القديمة في سورة {surahName(surah)}. لو كررها نبّهه. دوسة على الكلمة توديك لمكانها.</p>
            {entries(inSurah, false)}
          </>
        ) : (
          <p className="field-hint">مفيش أخطاء قديمة في سورة {surahName(surah)}.</p>
        ))}

      {tab === 'before' &&
        (before.length ? (
          <>
            <p className="field-hint">راجع معاه أخطاء آخر حصص قبل ما تبدأ.</p>
            {entries(before, true)}
          </>
        ) : (
          <p className="field-hint">مفيش أخطاء في الحصص اللي فاتت.</p>
        ))}

      {tab === 'lesson' &&
        (lessonMistakes.length ? (
          <>
            <p className="field-hint">اكتب الصح جنب الكلمة لو حابب، وهيظهر في رسالة ولي الأمر والصورة.</p>
            <datalist id="fix-hints">
              {FIX_HINTS.map((h) => (
                <option key={h} value={h} />
              ))}
            </datalist>
            <ul className="log-fixes">
              {sortMistakes(lessonMistakes).map((m) => (
                <li key={`${m.s}:${m.a}:${m.w}`} className={`mk-${m.type}`}>
                  <button type="button" className="log-fix-word" onClick={() => onGo(m.s, m.a)}>
                    <b>{word(m) ?? `آية ${toArabicDigits(m.a)}`}</b>
                    <span>
                      {surahName(m.s)} {toArabicDigits(m.a)} · {MISTAKE_TEXT[m.type]}
                    </span>
                  </button>
                  {onFix && (
                    <input
                      type="text"
                      list="fix-hints"
                      aria-label={`الصح في ${word(m) ?? `آية ${toArabicDigits(m.a)}`}`}
                      placeholder={m.type === 'tajweed' ? 'الحكم الصح، مثلًا غنة' : m.type === 'pronunciation' ? 'النطق الصح، مثلًا بالضم' : 'ملاحظة (اختياري)'}
                      defaultValue={m.note ?? ''}
                      onBlur={(e) => {
                        if (e.target.value.trim() !== (m.note ?? '')) onFix(m, e.target.value.trim())
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="field-hint">لسه مفيش غلطات في الحصة دي. دوس على الكلمة في المصحف عشان تسجّلها.</p>
        ))}
    </section>
  )
}
