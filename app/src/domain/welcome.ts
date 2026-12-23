import { countryOf } from './countries'
import { WEEKDAY_NAMES, WEEK_ORDER, addDays, studentLocalTime, time12, weekdayOf, zonedInstant, type Slot } from './schedule'
import { longDate } from '../lib/format'

export type Saved = { id: string; name: string; phone: string | null; first?: { date: string; time: string }; slots: Slot[]; tz?: string; link?: string }

/** The first lesson on or after `from` (on `from` itself, only one starting after `afterTime`), with its time. */
export function firstLesson(slots: Slot[], from: string, afterTime = ''): { date: string; time: string } | undefined {
  for (let i = 0; i < 8; i++) {
    const date = addDays(from, i)
    const s = slots.filter((x) => x.weekday === weekdayOf(date) && (i > 0 || x.time > afterTime)).sort((a, b) => a.time.localeCompare(b.time))[0]
    if (s) return { date, time: s.time }
  }
  return undefined
}

/** The date («YYYY-MM-DD») in the family's time zone at the teacher's `date` and `time`. */
function localDate(date: string, time: string, teacherTz: string, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(zonedInstant(date, time, teacherTz)))
}

/** The parent's welcome: the student's days and times in their own time zone, the first lesson, and the link. */
export function welcomeText(x: Saved, teacherTz: string): string {
  const tz = x.tz && x.tz !== teacherTz ? x.tz : undefined
  const local = (t: string, date: string) => time12(tz ? studentLocalTime(date, t, teacherTz, tz) : t)
  // A late lesson can fall on the next day for the family: the day and date follow their clock too.
  const dayThere = (date: string, t: string) => (tz ? localDate(date, t, teacherTz, tz) : date)
  const ref = x.first?.date ?? '2026-01-03'
  const days = [...x.slots]
    .map((s) => {
      // A date in the same week as `ref` that falls on this slot's day.
      let d = ref
      while (weekdayOf(d) !== s.weekday) d = addDays(d, 1)
      return { day: weekdayOf(dayThere(d, s.time)), time: local(s.time, d) }
    })
    .sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day))
    .map((s) => `${WEEKDAY_NAMES[s.day]} ${s.time}`)
  return [
    'السلام عليكم ورحمة الله وبركاته',
    `أهلًا بـ${x.name} معانا في حلقة القرآن، ربنا يبارك ويجعلنا جميعًا من أهل القرآن 🌿`,
    days.length ? `مواعيد الحصص: ${days.join('، ')}${tz ? ` (بتوقيت ${countryOf(tz)?.name ?? 'بلدكم'})` : ''}` : '',
    x.first ? `أول حصة: ${longDate(dayThere(x.first.date, x.first.time))} الساعة ${local(x.first.time, x.first.date)}` : '',
    x.link ? `رابط الحلقة: ${x.link}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

