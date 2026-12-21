/** What a student got wrong over a period, for the parent: totals, places that keep coming back, what was fixed. */
import type { Session } from './attendance'
import { mistakeWords, phraseOf, reviewDue, type Mistake } from './notes'
import { surahName } from './quran'
import type { Student } from './student'
import { markOf, type NoteKind } from './tajweed'

/** A place in the mushaf: an ayah, or some of its words. */
export type Place = Pick<Mistake, 's' | 'a' | 'w' | 'w2'>

export type MistakeReport = {
  lessons: number
  mistakes: number
  /** Places wrong in two lessons or more, most often first. */
  repeated: (Place & { lessons: number })[]
  /** Ready notes, most used first. */
  notes: { text: string; count: number }[]
  /** Old mistakes the teacher took off in this period, not made again since. */
  fixed: Place[]
  /** What still needs reviewing at the end of the period. */
  review: string[]
}

/** Words of one ayah as places: words next to each other make one place. */
function runs(s: number, a: number, words: number[]): Place[] {
  const out: Place[] = []
  for (const w of [...words].sort((x, y) => x - y)) {
    const last = out.at(-1)
    if (last && (last.w2 ?? last.w!) + 1 === w) last.w2 = w
    else out.push({ s, a, w })
  }
  return out
}

export function mistakeReport(sessions: Session[], student: Pick<Student, 'id' | 'clearedWords'>, from: string, to: string, kinds: NoteKind[]): MistakeReport {
  const mine = sessions.filter((x) => x.date >= from && x.date <= to && x.attendance[student.id]?.status === 'p')
  let mistakes = 0
  const notes = new Map<string, number>()
  /** ayah → how many lessons had a mistake on it, and on each of its words. */
  const ayahs = new Map<string, { s: number; a: number; lessons: number; words: Map<number, number> }>()
  for (const x of mine) {
    const list = x.notes?.[student.id]?.mistakes ?? []
    mistakes += list.length
    const seen = new Map<string, { s: number; a: number; words: Set<number> }>()
    for (const m of list) {
      const kind = markOf(m, kinds)
      if (kind) notes.set(kind.text, (notes.get(kind.text) ?? 0) + 1)
      const k = `${m.s}:${m.a}`
      const row = seen.get(k) ?? { s: m.s, a: m.a, words: new Set<number>() }
      for (const w of mistakeWords(m)) row.words.add(w)
      seen.set(k, row)
    }
    for (const [k, v] of seen) {
      const row = ayahs.get(k) ?? { s: v.s, a: v.a, lessons: 0, words: new Map<number, number>() }
      row.lessons++
      for (const w of v.words) row.words.set(w, (row.words.get(w) ?? 0) + 1)
      ayahs.set(k, row)
    }
  }

  const repeated = [...ayahs.values()]
    .filter((x) => x.lessons >= 2)
    .map((x) => {
      // The same words each time are named; different words of one ayah leave just the ayah.
      const words = [...x.words].filter(([, n]) => n === x.lessons).map(([w]) => w)
      const again = runs(x.s, x.a, words)
      return { ...(again.length === 1 ? again[0] : { s: x.s, a: x.a }), lessons: x.lessons }
    })
    .sort((x, y) => y.lessons - x.lessons || x.s - y.s || x.a - y.a)

  const cleared = new Map<string, { s: number; a: number; words: number[] }>()
  for (const [key, date] of Object.entries(student.clearedWords ?? {})) {
    if (date < from || date > to) continue
    const [s, a, w] = key.split(':').map(Number)
    const again = sessions.some((x) => x.date > date && x.date <= to && x.notes?.[student.id]?.mistakes?.some((m) => m.s === s && m.a === a && mistakeWords(m).includes(w)))
    if (again) continue
    const row = cleared.get(`${s}:${a}`) ?? { s, a, words: [] }
    row.words.push(w)
    cleared.set(`${s}:${a}`, row)
  }

  return {
    lessons: mine.length,
    mistakes,
    repeated,
    notes: [...notes].map(([text, count]) => ({ text, count })).sort((x, y) => y.count - x.count),
    fixed: [...cleared.values()].flatMap((x) => runs(x.s, x.a, x.words)).sort((x, y) => x.s - y.s || x.a - y.a || x.w! - y.w!),
    // «~» sorts after every date, so the last day itself is included.
    review: reviewDue(sessions, student.id, `${to}~`).map((x) => x.text),
  }
}

const ar = (n: number) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
const count = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : `${ar(n)} ${n >= 3 && n <= 10 ? few : many}`)
/** Longest lists in the message; the rest is only counted. */
const MOST = 6

/** The WhatsApp message to the parent about the period. */
export function reportMessage(input: {
  name: string
  fromText: string
  toText: string
  report: MistakeReport
  wordOf?: (s: number, a: number, w: number) => string | undefined
}): string {
  const { name, fromText, toText, report: r, wordOf } = input
  const place = (p: Place) => {
    const words = phraseOf({ ...p, type: 'hifz' }, wordOf)
    return `سورة ${surahName(p.s)} آية ${ar(p.a)}${words ? `: «${words}»` : ''}`
  }
  const list = (rows: string[]) => (rows.length > MOST ? [...rows.slice(0, MOST), `و${count(rows.length - MOST, 'موضع كمان', 'موضعين كمان', 'مواضع كمان', 'موضع كمان')}`] : rows)
  const out = ['السلام عليكم ورحمة الله وبركاته', `تقرير أخطاء ${name} من ${fromText} إلى ${toText}`, '']
  if (!r.lessons) return [...out, 'مفيش حصص متسجلة في الفترة دي.'].join('\n')
  out.push(`📚 الحصص: ${count(r.lessons, 'حصة واحدة', 'حصتين', 'حصص', 'حصة')}`)
  out.push(r.mistakes ? `⚠️ الأخطاء: ${count(r.mistakes, 'غلطة واحدة', 'غلطتين', 'غلطات', 'غلطة')} إجمالًا` : '🌟 مفيش ولا غلطة، ما شاء الله')
  if (r.repeated.length) out.push('', '📌 أماكن اتكررت:', ...list(r.repeated.map((p) => `${place(p)} (في ${count(p.lessons, 'حصة', 'حصتين', 'حصص', 'حصة')})`)))
  if (r.notes.length) {
    const top = r.notes.slice(0, MOST).map((n) => `${n.text} (${count(n.count, 'مرة', 'مرتين', 'مرات', 'مرة')})`)
    out.push('', `🎯 محتاج تركيز على: ${top.join('، ')}`)
  }
  if (r.fixed.length) out.push('', '✅ أخطاء اتصلحت:', ...list(r.fixed.map(place)))
  if (r.review.length) out.push('', '🔁 لسه محتاج مراجعة:', ...list(r.review))
  return [...out, '', `بارك الله في ${name} وزاده حرصًا 🌿`].join('\n')
}
