import { describe, expect, it } from 'vitest'
import type { Commitment } from './commitment'
import type { Session } from './attendance'
import { datedDay, owedLessons, planDaysOff, undoDaysOff, type DaysOff } from './dayPlan'
import type { Group } from './schedule'

const group = (id: string, over: Partial<Group> = {}): Group => ({
  id,
  studentIds: [id],
  startDate: '2026-11-01',
  slots: [{ weekday: 1, time: '17:00' }], // Monday
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})
const work = { from: '14:00', to: '20:00' }
const MON = '2026-12-21'

describe('datedDay', () => {
  it('lists lessons and commitments on a real date, with clashes and free time', () => {
    const sheikh: Commitment = { id: 'c1', name: 'تسميع على الشيخ', kind: 'sheikh', slots: [{ weekday: 1, from: '17:15', to: '18:00' }], archived: false }
    const d = datedDay({ groups: [group('a'), group('b', { slots: [{ weekday: 1, time: '19:00' }] })], commitments: [sheikh], date: MON, work })
    expect(d.items.map((x) => x.type)).toEqual(['lesson', 'commitment', 'lesson'])
    expect(d.items[0].clash && d.items[1].clash).toBe(true)
    expect(d.lessons).toBe(2)
    expect(d.free).toEqual([
      { from: 14 * 60, to: 17 * 60 },
      { from: 18 * 60, to: 19 * 60 },
      { from: 19 * 60 + 30, to: 20 * 60 },
    ])
  })

  it('keeps a cancelled lesson on the day, but it is not busy and does not count', () => {
    const d = datedDay({ groups: [group('a', { exceptions: { [MON]: { type: 'cancel', by: 'teacher' } } })], date: MON, work })
    expect(d.items[0]).toMatchObject({ type: 'lesson', cancelled: true })
    expect(d.lessons).toBe(0)
    expect(d.free).toEqual([{ from: 14 * 60, to: 20 * 60 }])
  })

  it('an أجازة has no free time', () => {
    const d = datedDay({ groups: [], date: MON, work, daysOff: [{ from: '2026-12-20', to: '2026-12-22' }] })
    expect(d.off).toBe(true)
    expect(d.daysOff).toBeDefined()
    expect(d.free).toEqual([])
  })
})

describe('owedLessons', () => {
  const excused = (gid: string, date: string, over: Partial<Session> = {}): Session => ({
    id: `${gid}_${date}`,
    groupId: gid,
    date,
    time: '17:00',
    kind: 'regular',
    attendance: { [gid]: { status: 'e', billable: false } },
    updatedAt: 1,
    ...over,
  })

  it('cancelled and excused lessons not made up, even «من غير تعويض»; made-up ones leave', () => {
    const groups = [
      group('a', { exceptions: { '2026-12-14': { type: 'cancel', by: 'teacher' }, '2026-12-28': { type: 'cancel', by: 'student' } } }),
      group('b'),
      group('c', { exceptions: { '2026-12-14': { type: 'cancel', by: 'teacher' }, '2026-12-16': { type: 'extra', time: '18:00', kind: 'makeup', makeupFor: '2026-12-14' } } }),
    ]
    const sessions = [excused('b', '2026-12-07', { noMakeup: true }), excused('b', '2026-12-14')]
    const owed = owedLessons(groups, sessions, MON)
    expect(owed.map((x) => `${x.groupId} ${x.date} ${x.why}${x.noMakeup ? ' no' : ''}`)).toEqual(['b 2026-12-07 excused no', 'a 2026-12-14 teacher', 'b 2026-12-14 excused', 'a 2026-12-28 student'])
  })
})

describe('أجازة', () => {
  const TUE = '2026-12-22'
  const apply = (groups: Group[], changes: { group: Group; exceptions: Group['exceptions'] }[]) =>
    groups.map((g) => ({ ...g, exceptions: changes.find((c) => c.group.id === g.id)?.exceptions ?? g.exceptions }))

  it('cancels regular and moved-in lessons, takes off a makeup, and leaves recorded ones', () => {
    const groups = [
      group('a'),
      group('b', { slots: [{ weekday: 6, time: '17:00' }], exceptions: { '2026-12-19': { type: 'move', toDate: TUE, toTime: '18:00' } } }),
      group('c', { slots: [{ weekday: 3, time: '17:00' }], exceptions: { [TUE]: { type: 'extra', time: '16:00', kind: 'makeup', makeupFor: '2026-12-16' } } }),
      group('d'),
    ]
    const recorded: Session[] = [{ id: `d_${MON}`, groupId: 'd', date: MON, time: '17:00', kind: 'regular', attendance: { d: { status: 'p', billable: true } }, updatedAt: 0 }]
    const plan = planDaysOff(groups, recorded, MON, TUE)
    expect(plan.hit.map((o) => o.groupId)).toEqual(['a', 'b', 'c'])
    const after = apply(groups, plan.changes)
    expect(after[0].exceptions[MON]).toEqual({ type: 'cancel', by: 'teacher' })
    expect(after[1].exceptions['2026-12-19']).toEqual({ type: 'cancel', by: 'teacher' })
    expect(after[2].exceptions[TUE]).toBeUndefined()
    expect(after[3].exceptions).toEqual({})
  })

  it('taking it off puts back only what it changed', () => {
    const groups = [group('a', { exceptions: { '2026-12-14': { type: 'cancel', by: 'teacher' } } }), group('c', { slots: [], exceptions: { [TUE]: { type: 'extra', time: '16:00', kind: 'makeup', makeupFor: '2026-12-16' } } })]
    const plan = planDaysOff(groups, [], MON, TUE)
    const x: DaysOff = { from: MON, to: TUE, undo: plan.undo }
    const after = apply(groups, plan.changes)
    const back = apply(after, undoDaysOff(after, [], x))
    expect(back[0].exceptions).toEqual({ '2026-12-14': { type: 'cancel', by: 'teacher' } })
    expect(back[1].exceptions[TUE]).toEqual(groups[1].exceptions[TUE])
  })

  it('keeps a lesson cancelled when it was made up since', () => {
    const groups = [group('a')]
    const plan = planDaysOff(groups, [], MON, MON)
    const after = apply(groups, plan.changes)
    after[0] = { ...after[0], exceptions: { ...after[0].exceptions, '2026-12-24': { type: 'extra', time: '17:00', kind: 'makeup', makeupFor: MON } } }
    expect(undoDaysOff(after, [], { from: MON, to: MON, undo: plan.undo })).toEqual([])
  })
})
