import { describe, expect, it } from 'vitest'
import { sheetConflicts, type SheetEntry } from './sheet'
import type { Group } from './schedule'
import type { Student } from './student'
import type { Session } from './attendance'

// 2026-12-02 and 2026-12-09 are Wednesdays (3).
const g: Group = { id: 'g1', studentIds: ['s1'], startDate: '2026-10-01', slots: [{ weekday: 3, time: '09:00' }], durationMin: 30, pausedMonths: [], exceptions: {}, archived: false } as Group
const st = { id: 's1', name: 'يوسف', status: 'active', createdAt: 1 } as Student
const lesson = (date: string): Session => ({ id: `g1_${date}`, groupId: 'g1', date, time: '09:00', kind: 'regular', attendance: { s1: { status: 'p', billable: true } }, updatedAt: 1 }) as Session
const mark = (date: string, count = 1): SheetEntry => ({ id: `s1_${date}`, studentId: 's1', date, count, at: 1 })
const run = (sessions: Session[], entries: SheetEntry[]) => sheetConflicts({ students: [st], sessions, groups: [g], entries, month: '2026-12', until: '2026-12-31' })

describe('the sheet against the lessons', () => {
  it('compares nothing before the sheet is started', () => {
    expect(run([lesson('2026-12-02')], [])).toEqual([])
  })

  it('agrees when both have the lesson', () => {
    expect(run([lesson('2026-12-02')], [mark('2026-12-02')])).toEqual([])
  })

  it('shows a lesson on the sheet that is not recorded, with the lesson to record', () => {
    const [c] = run([], [mark('2026-12-09')])
    expect(c).toMatchObject({ date: '2026-12-09', sheet: 1, lessons: 0, recorded: false, occ: { groupId: 'g1' } })
  })

  it('shows a recorded lesson missing from the sheet, only from the sheet\'s first day', () => {
    const out = run([lesson('2026-12-02'), lesson('2026-12-16')], [mark('2026-12-09')])
    expect(out.map((c) => [c.date, c.sheet, c.lessons])).toEqual([
      ['2026-12-16', 0, 1],
      ['2026-12-09', 1, 0],
    ])
  })
})
