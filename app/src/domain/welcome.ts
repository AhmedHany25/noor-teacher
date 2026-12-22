import { countryOf } from './countries'
import { WEEKDAY_NAMES, WEEK_ORDER, addDays, studentLocalTime, time12, weekdayOf, type Slot } from './schedule'
import { longDate } from '../lib/format'

export type Saved = { id: string; name: string; phone: string | null; first?: { date: string; time: string }; slots: Slot[]; tz?: string; link?: string }

/** The first date on or after `from` that falls on one of the slots, with its time. */
export function firstLesson(slots: Slot[], from: string): { date: string; time: string } | undefined {
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i)
    const s = slots.filter((x) => x.weekday === weekdayOf(date)).sort((a, b) => a.time.localeCompare(b.time))[0]
    if (s) return { date, time: s.time }
  }
  return undefined
}

/** The parent's welcome: the student's days and times in their own time zone, the first lesson, and the link. */
export function welcomeText(x: Saved, teacherTz: string): string {
  const tz = x.tz && x.tz !== teacherTz ? x.tz : undefined
  const local = (t: string, date: string) => time12(tz ? studentLocalTime(date, t, teacherTz, tz) : t)
  const ref = x.first?.date ?? '2026-01-03'
  const days = [...x.slots]
    .sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday))
    .map((s) => `${WEEKDAY_NAMES[s.weekday]} ${local(s.time, ref)}`)
  return [
    'السلام عليكم ورحمة الله وبركاته',
    `أهلًا بـ${x.name} معانا في حلقة القرآن، ربنا يبارك ويجعلنا جميعًا من أهل القرآن 🌿`,
    days.length ? `مواعيد الحصص: ${days.join('، ')}${tz ? ` (بتوقيت ${countryOf(tz)?.name ?? 'بلدكم'})` : ''}` : '',
    x.first ? `أول حصة: ${longDate(x.first.date)} الساعة ${local(x.first.time, x.first.date)}` : '',
    x.link ? `رابط الحلقة: ${x.link}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

