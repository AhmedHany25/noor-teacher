/**
 * The phone's calendar rings without internet, so the sender copies upcoming lessons and commitments
 * into two Google calendars the teacher shared with it. Pure: what should be there, and what to change.
 */
import { COMMITMENT_KINDS, commitmentsOn, type Commitment } from './commitment'
import { addDays, groupTitle, occurrencesOn, zonedInstant, type Group } from './schedule'
import type { Student } from './student'

export type CalendarKind = 'lessons' | 'commitments'

/** Calendars chosen in Settings. */
export type CalendarSettings = { lessons?: string; commitments?: string; /** Asked for the setup: the sender writes its address. */ wanted?: boolean }

/** Written by the sender, shown in Settings. */
export type CalendarStatus = { email?: string; at?: number; count?: number; problem?: CalendarProblem | null }
export type CalendarProblem = 'api-off' | 'not-shared' | 'read-only' | 'failed'

export const PROBLEM_TEXT: Record<CalendarProblem, string> = {
  'api-off': 'خدمة Google Calendar API لسه مش مفعّلة (الخطوة ١).',
  'not-shared': 'مش لاقي التقويم. اتأكد من معرّف التقويم، وإنك شاركته مع العنوان (الخطوتين ٣ و٤).',
  'read-only': 'التقويم متشارك للقراية بس. اختار «إجراء تغييرات على الأحداث» (الخطوة ٣).',
  failed: 'المزامنة ماتمتش المرة دي، وهتتجرب تاني لوحدها.',
}

/** Days ahead kept in the calendar, so the phone can stay offline for a long time. */
export const CALENDAR_DAYS = 21

export type PlannedEvent = { key: string; title: string; start: number; end: number; place?: string }

/** Only calendars made for this purpose: never the teacher's main calendar. */
export const validCalendarId = (id: string) => /^[A-Za-z0-9_.-]+@group\.calendar\.google\.com$/.test(id)

export function plannedEvents(
  kind: CalendarKind,
  input: { groups: Group[]; students: Student[]; commitments: Commitment[]; today: string; now: number; timeZone: string },
): PlannedEvent[] {
  const { groups, students, commitments, today, now, timeZone } = input
  const out: PlannedEvent[] = []
  for (let i = 0; i < CALENDAR_DAYS; i++) {
    const date = addDays(today, i)
    if (kind === 'lessons') {
      for (const o of occurrencesOn(groups, date)) {
        if (o.cancelledBy) continue
        const g = groups.find((x) => x.id === o.groupId)!
        const start = zonedInstant(date, o.time, timeZone)
        out.push({
          key: `lesson:${o.groupId}:${date}:${o.time}:${o.movedFrom ?? ''}`,
          title: `${o.kind === 'trial' ? 'حصة تجريبية' : 'حصة'} ${groupTitle(g, students)}`,
          start,
          end: start + o.durationMin * 60_000,
        })
      }
    } else {
      for (const c of commitmentsOn(commitments, date)) {
        // Without a reminder there is nothing to ring.
        if (!commitments.find((x) => x.id === c.id)?.remindMinutes) continue
        out.push({
          key: `commit:${c.id}:${date}:${c.from}`,
          title: `${COMMITMENT_KINDS[c.kind].icon} ${c.name}`,
          start: zonedInstant(date, c.from, timeZone),
          end: zonedInstant(date, c.to, timeZone),
          ...(c.place ? { place: c.place } : {}),
        })
      }
    }
  }
  return out.filter((e) => e.start > now)
}

export type StoredEvent = PlannedEvent & { id: string }

/** The least work that makes the calendar match: started events are history and stay. */
export function calendarChanges(planned: PlannedEvent[], stored: StoredEvent[], now: number): { save: PlannedEvent[]; remove: string[] } {
  const byKey = new Map(stored.map((e) => [e.key, e]))
  const keys = new Set(planned.map((e) => e.key))
  const same = (a: PlannedEvent, b: PlannedEvent) => a.title === b.title && a.start === b.start && a.end === b.end && (a.place ?? '') === (b.place ?? '')
  return {
    save: planned.filter((e) => {
      const old = byKey.get(e.key)
      return !old || !same(e, old)
    }),
    remove: stored.filter((e) => e.start > now && !keys.has(e.key)).map((e) => e.id),
  }
}
