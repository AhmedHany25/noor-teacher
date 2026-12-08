import { useState } from 'react'
import type { Session } from '../../domain/attendance'
import { ayahWords, type QuranText } from '../../domain/mushaf'
import { mistakeLog, sortMistakes, type Mistake } from '../../domain/notes'
import { surahName } from '../../domain/quran'
import { RULE_TEXT, isRule, noteText } from '../../domain/tajweed'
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
        {noteText(m) && <small>{noteText(m)}</small>}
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
            <p className="field-hint">لو حابب، اختار ملاحظة جاهزة أو اكتب بنفسك. هتظهر في رسالة ولي الأمر والصورة.</p>
            <ul className="log-fixes">
              {sortMistakes(lessonMistakes).map((m) => (
                <FixRow key={`${m.s}:${m.a}:${m.w}`} m={m} word={word(m)} onGo={onGo} onFix={onFix} />
              ))}
            </ul>
          </>
        ) : (
          <p className="field-hint">لسه مفيش غلطات في الحصة دي. دوس على الكلمة في المصحف عشان تسجّلها.</p>
        ))}
    </section>
  )
}

/** One of this lesson's mistakes: the word, then an optional note picked from the list or typed. */
function FixRow({ m, word, onGo, onFix }: { m: Mistake; word: string | undefined; onGo: (s: number, a: number) => void; onFix: ((m: Mistake, note: string) => void) | undefined }) {
  const [text, setText] = useState(m.note ?? '')
  const [open, setOpen] = useState(false)
  const label = word ?? `آية ${toArabicDigits(m.a)}`
  const save = (v: string) => {
    if (v.trim() !== (m.note ?? '')) onFix?.(m, v.trim())
  }
  return (
    <li className="mk-hifz">
      <button type="button" className="log-fix-word" onClick={() => onGo(m.s, m.a)}>
        <b>{label}</b>
        <span>
          {surahName(m.s)} {toArabicDigits(m.a)}
        </span>
        {m.rule && isRule(m.rule) && <small className="log-rule">خد بالك: {RULE_TEXT[m.rule]}</small>}
      </button>
      {onFix && (
        <div className="log-fix-note">
          <input
            type="text"
            aria-label={`ملاحظة على ${label}`}
            placeholder="ملاحظة (اختياري)"
            value={text}
            onFocus={() => setOpen(true)}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              save(text)
              setOpen(false)
            }}
          />
          {open && (
            <div className="fix-picks" role="group" aria-label={`ملاحظات جاهزة لـ${label}`}>
              {FIX_HINTS.map((h) => (
                <button
                  key={h}
                  type="button"
                  className="fix-pick"
                  aria-pressed={text === h}
                  // Keep the input from losing the value before the tap lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setText(h)
                    save(h)
                    setOpen(false)
                  }}
                >
                  {h}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  )
}
