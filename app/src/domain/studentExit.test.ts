import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { occurrencesOn, type Group } from './schedule'
import type { Student } from './student'
import { OPEN_PAUSE, pauseText, pauseTimes, releaseTimes, resumeTimes, stoppedHolders } from './studentExit'

const FRI = '2026-11-27'
const g = (over: Partial<Group> = {}): Group => ({
  id: 'g',
  studentIds: ['a'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '17:00' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})
const apply = (x: Group, sessions: Session[] = []) => ({ ...x, ...releaseTimes([x], sessions, ['a'], FRI)[0]?.patch }) as Group

describe('freeing the times of a student who stopped', () => {
  it('ends a group left empty, keeping its past lessons', () => {
    const end = apply(g())
    expect(end.archived).toBe(false)
    expect(occurrencesOn([end], '2026-11-20')).toHaveLength(1)
    expect(occurrencesOn([end], FRI)).toHaveLength(0)
    expect(occurrencesOn([end], '2026-12-04')).toHaveLength(0)
  })

  it('keeps the lesson of today if it was recorded', () => {
    expect(occurrencesOn([apply(g(), [{ id: `g_${FRI}` } as Session])], FRI)).toHaveLength(1)
  })

  it('ends a group with no students only when asked to', () => {
    expect(releaseTimes([g({ studentIds: [] })], [], ['a'], FRI)).toEqual([])
    expect(releaseTimes([g({ studentIds: [] })], [], [], FRI, true)).toHaveLength(1)
  })

  it('lets a shared group go on without the student', () => {
    const shared = apply(g({ studentIds: ['a', 'b'] }))
    expect(shared.studentIds).toEqual(['b'])
    expect(shared.endDate).toBeUndefined()
  })

  it('drops lessons moved or added later, without bringing the original date back', () => {
    const end = apply(
      g({
        exceptions: {
          '2026-11-20': { type: 'move', toDate: '2026-11-30', toTime: '10:00' },
          '2026-12-01': { type: 'extra', time: '10:00', kind: 'makeup' },
        },
      }),
    )
    expect(occurrencesOn([end], '2026-11-30')).toHaveLength(0)
    expect(occurrencesOn([end], '2026-12-01')).toHaveLength(0)
    expect(occurrencesOn([end], '2026-11-20')[0].cancelledBy).toBe('student')
  })

  it('finds stopped, deleted and missing students still holding a time', () => {
    const s = (id: string, over: Partial<Student> = {}): Student => ({ id, name: id, academyId: null, status: 'active', createdAt: 1, ...over })
    const students = [s('ok'), s('left', { status: 'left' }), s('gone', { deletedAt: 1 })]
    const groups = [
      g({ id: '1', studentIds: ['ok', 'left'] }),
      g({ id: '2', studentIds: ['gone'] }),
      g({ id: '3', studentIds: ['missing'] }),
      g({ id: '4', studentIds: ['x'], endDate: '2026-11-01' }),
    ]
    expect(stoppedHolders(groups, students, FRI)).toEqual(['left', 'gone', 'missing'])
  })
})

describe('stopping for a while', () => {
  const paused = (until: string) => ({ ...g(), ...pauseTimes([g()], 'a', FRI, until)[0]?.patch }) as Group
  const fridays = (x: Group) => ['2026-11-27', '2026-12-04', '2026-12-11'].map((d) => occurrencesOn([x], d).length)

  it('has no lessons until the day back, and keeps the time', () => {
    expect(fridays(paused('2026-12-11'))).toEqual([0, 0, 1])
    expect(paused(OPEN_PAUSE).pause).toEqual({ from: FRI, to: OPEN_PAUSE })
    // A shared group goes on.
    expect(pauseTimes([g({ studentIds: ['a', 'b'] })], 'a', FRI, '2026-12-11')).toEqual([])
  })

  it('coming back early ends the pause yesterday, or drops it', () => {
    const x = g({ pause: { from: '2026-11-20', to: '2026-12-31' } })
    expect(resumeTimes([x], 'a', FRI)[0].patch).toEqual({ pause: { from: '2026-11-20', to: '2026-11-26' } })
    expect(resumeTimes([g({ pause: { from: FRI, to: OPEN_PAUSE } })], 'a', FRI)[0].patch).toEqual({ pause: undefined })
  })

  it('says how long', () => {
    const d = (x: string) => x
    expect(pauseText({ status: 'paused', pausedUntil: '2027-01-15' }, d)).toBe('واقف، راجع يوم 2027-01-15')
    expect(pauseText({ status: 'paused', pausedAt: '2026-12-23' }, d)).toBe('واقف من 2026-12-23، لفترة غير محددة')
    expect(pauseText({ status: 'active' }, d)).toBe('')
  })
})
