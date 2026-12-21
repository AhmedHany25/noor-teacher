import type { AttendanceStatus } from './attendance'
import { HOMEWORK_TEXT, RATING_TEXT, hasTask, noteTask, passageLabel, phraseOf, sortMistakes, taskText, type LessonNote, type Mistake, type Passage } from './notes'
import { ayahsInRange, rangeText, surahName } from './quran'
import { lessonFocusSummary, noteKinds, noteText, type NoteKind } from './tajweed'

const AR = '٠١٢٣٤٥٦٧٨٩'
const ar = (n: number) => String(n).replace(/[0-9]/g, (d) => AR[Number(d)])
const ayat = (n: number) => `${ar(n)} ${n === 1 ? 'آية' : n === 2 ? 'آيتين' : n <= 10 ? 'آيات' : 'آية'}`

const places = (n: number) => (n === 0 ? 'مفيش ولا موضع' : n === 1 ? `موضع واحد` : n === 2 ? `موضعين` : `${ar(n)} ${n <= 10 ? 'مواضع' : 'موضعًا'}`)

/** How today's mistakes compare with the last lesson's: fewer is praised, more asks for focus. */
export function compareText(previous: number | undefined, now: number): string | undefined {
  if (previous === undefined) return undefined
  if (now < previous) return `الحصة اللي فاتت ${places(previous)}، النهارده ${places(now)}: تحسّن واضح 👏`
  if (now === previous) return `نفس عدد الحصة اللي فاتت (${places(now)})، نكمّل تركيز 💪`
  return `الحصة اللي فاتت ${places(previous)}، النهارده ${places(now)}: محتاجين تركيز أكتر 💪`
}

/** The places to work on: the total first, then each surah with its places, then whole surahs and passages to review. */
export function focusLines(
  mistakes: Mistake[],
  reviewSurahs: number[],
  wordOf?: (s: number, a: number, w: number) => string | undefined,
  kinds: NoteKind[] = noteKinds(undefined),
  reviewPassages: Passage[] = [],
): string[] {
  if (!mistakes.length && !reviewSurahs.length && !reviewPassages.length) return []
  const out: string[] = []
  if (mistakes.length) {
    out.push(`⚠️ مواضع تحتاج تركيز: ${places(mistakes.length)} إجمالًا`)
    let n = 0
    let surah = 0
    for (const m of sortMistakes(mistakes)) {
      if (m.s !== surah) {
        surah = m.s
        out.push('', `📌 سورة ${surahName(m.s)}:`)
      }
      const word = phraseOf(m, wordOf)
      const fix = noteText(m)
      out.push(`${ar(++n)}. آية ${ar(m.a)}${word ? `: «${word}»` : ''}${fix ? ` ← ${fix}` : ''}`)
    }
    const focus = lessonFocusSummary(mistakes, kinds)
    if (focus.length) {
      out.push('')
      for (const r of focus) out.push(`🎯 لما تراجع سورة ${surahName(r.s)} ركّز على: ${r.notes.map((x) => `${x.text} (${places(x.count)})`).join('، ')}`)
    }
  }
  if (reviewSurahs.length || reviewPassages.length) {
    if (out.length) out.push('')
    for (const s of reviewSurahs) out.push(`🔁 سورة ${surahName(s)} كاملة تحتاج مراجعة`)
    for (const p of reviewPassages) out.push(`🔁 ${passageLabel(p)} تحتاج مراجعة`)
  }
  return out
}

/** WhatsApp message to a parent about one lesson. Written in the teacher's name, gender-neutral. */
export function parentMessage(input: {
  name: string
  dateText: string
  status: AttendanceStatus
  note?: LessonNote
  /** The text of a marked word (from the mushaf), when the Quran text is loaded. */
  wordOf?: (s: number, a: number, w: number) => string | undefined
  /** Mistakes in the student's previous lesson, to show the change. */
  previous?: number
  /** The ready notes with their colours (the teacher's own included), for «ركّز على». */
  kinds?: NoteKind[]
}): string {
  const { name, dateText, status, note, wordOf, previous, kinds } = input
  const head = ['السلام عليكم ورحمة الله وبركاته', `تقرير حصة ${name}، ${dateText}`, '']

  if (status === 'a') {
    return [...head, `افتقدنا ${name} في حصة اليوم، ونرجو الانتظام في الحصص القادمة بإذن الله.`].join('\n')
  }
  if (status === 'e') {
    return [...head, `تم تسجيل اعتذار ${name} عن حصة اليوم، وننتظره في الحصة القادمة بإذن الله.`].join('\n')
  }

  const lines = ['✅ الحضور: حضر']
  if (note?.memorized) lines.push(`📖 الحفظ الجديد: ${rangeText(note.memorized)} (${ayat(ayahsInRange(note.memorized))})`)
  if (note?.reviewed) lines.push(`🔁 المراجعة: ${rangeText(note.reviewed)}`)
  if (note?.rating) lines.push(`⭐ التقييم: ${RATING_TEXT[note.rating]}`)
  if (note?.homeworkStatus) lines.push(`📝 الواجب السابق: ${HOMEWORK_TEXT[note.homeworkStatus]}`)
  const after: string[] = []
  if (hasTask(noteTask(note))) after.push(`🏠 الواجب للحصة الجاية: ${taskText(noteTask(note))}`)
  if (note?.note) after.push(`💬 ملاحظة: ${note.note}`)
  const focus = focusLines(note?.mistakes ?? [], note?.reviewSurahs ?? [], wordOf, kinds, note?.reviewPassages ?? [])
  const change = note?.mistakes?.length ? compareText(previous, note.mistakes.length) : undefined
  if (change) focus.push('', `📊 ${change}`)
  if (focus.length) lines.push('', ...focus, ...(after.length ? [''] : []))
  lines.push(...after)

  return [...head, ...lines, '', `بارك الله في ${name} وزاده حرصًا 🌿`].join('\n')
}
