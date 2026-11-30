import { describe, expect, it } from 'vitest'
import { calendarChanges, plannedEvents, validCalendarId } from './calendarSync'
import type { Commitment } from './commitment'
import type { Group } from './schedule'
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

  it('leaves out lessons that already started', () => {
    expect(plannedEvents('lessons', { ...base, now: Date.UTC(2026, 10, 27, 15, 1) })).toHaveLength(1)
  })

  it('has only the commitments that ask for a reminder', () => {
    expect(plannedEvents('commitments', base)).toHaveLength(3)
    expect(plannedEvents('commitments', { ...base, commitments: [{ ...sheikh, remindMinutes: undefined }] })).toEqual([])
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
