import { describe, expect, it } from 'vitest'
import { commitmentsOn, validateCommitment, type Commitment } from './commitment'
import { clashesWith, freeTimeText, intervalText, weekSchedule } from './freeTime'
import type { Group } from './schedule'

const sheikh: Commitment = { id: 'c1', name: 'تسميع على الشيخ', kind: 'sheikh', slots: [{ weekday: 1, from: '17:00', to: '18:00' }], remindMinutes: 30 }
const job: Commitment = {
  id: 'c2',
  name: 'الشغل',
  kind: 'work',
  slots: [0, 1, 2, 3, 4].map((weekday) => ({ weekday: weekday as 0, from: '09:00', to: '15:00' })),
}
const trip: Commitment = { id: 'c3', name: 'مشوار', kind: 'personal', slots: [], once: { date: '2026-11-30', from: '19:00', to: '20:00' } }
const group: Group = {
  id: 'g',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 1, time: '17:30' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}

describe('commitments', () => {
  it('checks the name and the times', () => {
    expect(validateCommitment({ ...sheikh, name: ' ' }).name).toBeTruthy()
    expect(validateCommitment({ ...sheikh, slots: [] }).slots).toBeTruthy()
    expect(validateCommitment({ ...sheikh, slots: [{ weekday: 1, from: '18:00', to: '17:00' }] }).slots).toBeTruthy()
    expect(validateCommitment({ ...trip, once: { date: '2026-11-30', from: '20:00', to: '19:00' } }).once).toBeTruthy()
    expect(validateCommitment(sheikh)).toEqual({})
  })

  it('lists what happens on a day, weekly and one-off', () => {
    // Monday 30 Nov 2026
    expect(commitmentsOn([sheikh, job, trip], '2026-11-30').map((c) => [c.name, c.from])).toEqual([
      ['الشغل', '09:00'],
      ['تسميع على الشيخ', '17:00'],
      ['مشوار', '19:00'],
    ])
    expect(commitmentsOn([{ ...sheikh, endDate: '2026-11-01' }], '2026-11-30')).toEqual([])
  })
})

describe('weekly schedule with commitments', () => {
  const plan = weekSchedule({ groups: [group], commitments: [sheikh, job, trip], today: '2026-11-27', work: { from: '09:00', to: '23:00' }, workDays: { 5: null } })
  const monday = plan.find((d) => d.weekday === 1)!

  it('puts commitments and lessons together and finds the clash', () => {
    expect(monday.items.map((x) => (x.type === 'lesson' ? 'حصة' : x.name))).toEqual(['الشغل', 'تسميع على الشيخ', 'حصة'])
    expect(monday.items.filter((x) => x.clash)).toHaveLength(2)
    expect(monday.free.map(intervalText)).toEqual(['٣:٠٠ م – ٥:٠٠ م', '٦:٠٠ م – ١١:٠٠ م'])
  })

  it('marks a day off and never names commitments in the free-time message', () => {
    expect(plan.find((d) => d.weekday === 5)).toMatchObject({ off: true, free: [] })
    const text = freeTimeText(plan)
    expect(text).toContain('*الجمعة*: إجازة')
    expect(text).not.toContain('الشيخ')
  })

  it('tells a new time what it clashes with', () => {
    expect(clashesWith(plan, 1, { from: 17 * 60 + 30, to: 18 * 60 }, { groupId: 'g' }).map((x) => x.type)).toEqual(['commitment'])
    expect(clashesWith(plan, 6, { from: 600, to: 660 })).toEqual([])
  })
})
