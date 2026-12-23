import { describe, expect, it } from 'vitest'
import { calendarChanges, plannedEvents, validCalendarId } from './calendarSync'
import type { Commitment } from './commitment'
import type { Group } from './schedule'
import { DEFAULT_NOTIFY } from './reminders'
import type { Student } from './student'

const yusuf: Student = { id: 's1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
const group: Group = {
  id: 'g',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '17:00' }], // Fridays
  durationMin: 45,
  pausedMonths: [],
  exceptions: { '2026-12-04': { type: 'cancel', by: 'student' } },
  archived: false,
}
const sheikh: Commitment = { id: 'k', name: 'تسميع', kind: 'sheikh', slots: [{ weekday: 6, from: '20:00', to: '21:00' }], remindMinutes: 30 }
const base = { groups: [group], students: [yusuf], commitments: [sheikh], today: '2026-11-27', timeZone: 'Africa/Cairo', now: Date.UTC(2026, 10, 27, 10) }

describe('what goes into the calendar', () => {
  it('has the coming lessons, without cancelled ones, at the right instant', () => {
    const list = plannedEvents('lessons', base)
    expect(list.map((e) => e.key)).toEqual(['lesson:g:2026-11-27:17:00:', 'lesson:g:2026-12-11:17:00:'])
    expect(list[0]).toMatchObject({ title: 'حصة يوسف', start: Date.UTC(2026, 10, 27, 15), end: Date.UTC(2026, 10, 27, 15, 45) })
  })

  it('puts the meeting link as the place and marks makeups and moved lessons', () => {
    const withLink = { ...yusuf, meetingLink: 'https://zoom.us/j/123' }
    const g: Group = { ...group, exceptions: { '2026-11-28': { type: 'extra', time: '10:00', kind: 'makeup' }, '2026-12-04': { type: 'move', toDate: '2026-12-05', toTime: '11:00' } } }
    const list = plannedEvents('lessons', { ...base, groups: [g], students: [withLink] })
    expect(list[0]).toMatchObject({ title: 'حصة يوسف', place: 'https://zoom.us/j/123' })
    expect(list.find((e) => e.key.includes('2026-11-28'))?.title).toBe('حصة تعويض يوسف')
    expect(list.find((e) => e.key.includes('2026-12-05'))?.title).toBe('حصة يوسف (منقولة)')
  })

  it('leaves out lessons that already started', () => {
    expect(plannedEvents('lessons', { ...base, now: Date.UTC(2026, 10, 27, 15, 1) })).toHaveLength(1)
  })

  it('has only the commitments that ask for a reminder', () => {
    expect(plannedEvents('commitments', base)).toHaveLength(3)
    expect(plannedEvents('commitments', { ...base, commitments: [{ ...sheikh, remindMinutes: undefined }] })).toEqual([])
  })
})

describe('the alerts calendar', () => {
  const settings = { ...DEFAULT_NOTIFY, morningOn: true, morningTime: '08:00', privateRemindHours: 2 }
  const alerts = (over: object) => plannedEvents('alerts', { ...base, now: 0, settings, ...over })

  it('has the morning summary and the family reminder of each day with lessons', () => {
    const list = alerts({})
    expect(list.map((e) => e.key)).toEqual(['2026-11-27', '2026-12-11'].flatMap((d) => [`morning:${d}`, `student:g:${d}:17:00:s1`]))
    expect(list[0]).toMatchObject({ title: 'عندك حصة واحدة النهارده: يوسف ٥:٠٠ م', start: Date.UTC(2026, 10, 27, 6) })
    expect(list[1]).toMatchObject({ title: 'ذكّر يوسف بحصة الساعة ٥:٠٠ م', start: Date.UTC(2026, 10, 27, 13) })
  })

  it('follows the choices in Settings and the reminders already sent', () => {
    expect(alerts({ settings: { ...settings, morningOn: false, privateRemindHours: 0 } })).toEqual([])
    expect(alerts({ marked: new Set(['g:2026-11-27:17:00:s1']) }).map((e) => e.key)).not.toContain('student:g:2026-11-27:17:00:s1')
  })

  it('reminds the day before when the hours reach back, and never in the small hours', () => {
    const at = (time: string, hours: number) =>
      alerts({ groups: [{ ...group, exceptions: {}, slots: [{ weekday: 5, time }] }], settings: { ...settings, morningOn: false, privateRemindHours: hours } })[0]
    expect(at('17:00', 24)).toMatchObject({ key: 'student:g:2026-12-04:17:00:s1', title: 'ذكّر يوسف بحصة بكرة الساعة ٥:٠٠ م', start: Date.UTC(2026, 11, 3, 15) })
    expect(at('06:00', 3).start).toBe(Date.UTC(2026, 10, 27, 3))
    expect(at('04:30', 2)).toBeUndefined()
  })
})

describe('what changes in the calendar', () => {
  const planned = plannedEvents('lessons', base)
  const stored = planned.map((e, i) => ({ ...e, id: `e${i}` }))

  it('writes nothing when all is the same', () => {
    expect(calendarChanges(planned, stored, base.now)).toEqual({ save: [], remove: [] })
  })

  it('saves new and changed events and removes the ones no longer planned', () => {
    const renamed = [{ ...planned[0], title: 'حصة عمر' }]
    expect(calendarChanges(renamed, stored, base.now)).toEqual({ save: renamed, remove: ['e1'] })
  })

  it('updates an event when its reminder time changes', () => {
    const settings = { ...DEFAULT_NOTIFY, beforeOn: true, beforeMinutes: 15 }
    const before = plannedEvents('lessons', { ...base, settings, alertsCalendar: true })
    expect(before[0].remind).toEqual([15])
    const kept = before.map((e, i) => ({ ...e, id: `e${i}` }))
    // The family reminder moves to 12 hours; with no alerts calendar the lesson itself rings then.
    const after = plannedEvents('lessons', { ...base, settings: { ...settings, privateRemindHours: 12 } })
    expect(after[0].remind).toEqual([15, 720])
    expect(calendarChanges(after, kept, base.now).save).toHaveLength(2)
    // With an alerts calendar the reminder rings there instead.
    expect(plannedEvents('lessons', { ...base, settings: { ...settings, privateRemindHours: 12 }, alertsCalendar: true })[0].remind).toEqual([15])
  })

  it('rings commitments at their own reminder time', () => {
    expect(plannedEvents('commitments', base)[0].remind).toEqual([30])
  })

  it('never removes a lesson that already started', () => {
    expect(calendarChanges([], stored, planned[0].start).remove).toEqual(['e1'])
  })
})

describe('calendar ids', () => {
  it('accepts a calendar made for this, never a main calendar', () => {
    expect(validCalendarId('abc123@group.calendar.google.com')).toBe(true)
    expect(validCalendarId('teacher@gmail.com')).toBe(false)
    expect(validCalendarId('abc/../x@group.calendar.google.com')).toBe(false)
  })
})
