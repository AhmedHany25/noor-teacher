import { describe, expect, it } from 'vitest'
import { asOn, inLesson, membersOn, nextOwnLesson, occurrencesOn, withSwap, type Group } from './schedule'
import { familyChanges, siblingsOf, type Student } from './student'
import { quickRecord } from './attendance'

// 2026-12-23 is a Wednesday (3); 2026-12-26 a Saturday (6).
const g = (id: string, student: string, weekday: number, time: string, swaps?: Group['swaps']): Group => ({
  id,
  studentIds: [student],
  startDate: '2026-10-01',
  slots: [{ weekday: weekday as 0, time }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...(swaps ? { swaps } : {}),
})

describe('a sibling in another\'s place', () => {
  const adam = g('g5', 's5', 3, '19:00', { '2026-12-23': { from: 's5', to: 's1' } })
  const yusuf = g('g1', 's1', 6, '09:00')

  it('makes that day\'s lesson the sibling\'s, only that day', () => {
    expect(membersOn(adam, '2026-12-23')).toEqual(['s1'])
    expect(membersOn(adam, '2026-12-30')).toEqual(['s5'])
    const [o] = occurrencesOn([adam], '2026-12-23')
    expect(o.swap).toEqual({ from: 's5', to: 's1' })
    expect(inLesson([adam], o, 's1')).toBe(true)
    expect(inLesson([adam], o, 's5')).toBe(false)
    expect(asOn({ ...adam, name: 'حلقة آدم' }, '2026-12-23')).toMatchObject({ name: undefined, studentIds: ['s1'] })
  })

  it('records attendance for the sibling who came', () => {
    const [o] = occurrencesOn([adam], '2026-12-23')
    expect(Object.keys(quickRecord(o, adam, 'p', undefined, 1).attendance)).toEqual(['s1'])
  })

  it('finds the sibling\'s own next lesson for the swap back', () => {
    const next = nextOwnLesson([adam, yusuf], new Set(), 's1', { date: '2026-12-23', time: '19:00' })
    expect(next).toMatchObject({ groupId: 'g1', date: '2026-12-26', time: '09:00' })
  })

  it('sets and clears a swap', () => {
    expect(withSwap(yusuf, '2026-12-26', { from: 's1', to: 's5' })).toEqual({ '2026-12-26': { from: 's1', to: 's5' } })
    expect(withSwap(adam, '2026-12-23', undefined)).toBeUndefined()
  })
})

describe('brothers and sisters', () => {
  const st = (id: string, familyId?: string): Student => ({ id, name: id, status: 'active', createdAt: 1, ...(familyId ? { familyId } : {}) }) as Student

  it('gives new siblings one family id', () => {
    const list = [st('a'), st('b'), st('c')]
    expect(familyChanges(list[0], ['b', 'c'], list, 'F')).toEqual([
      { id: 'a', familyId: 'F' },
      { id: 'b', familyId: 'F' },
      { id: 'c', familyId: 'F' },
    ])
  })

  it('takes one out, and breaks a family of one', () => {
    const list = [st('a', 'F'), st('b', 'F')]
    expect(familyChanges(list[0], [], list, 'X')).toEqual([
      { id: 'a', familyId: undefined },
      { id: 'b', familyId: undefined },
    ])
    expect(siblingsOf(list[0], list).map((x) => x.id)).toEqual(['b'])
  })
})
