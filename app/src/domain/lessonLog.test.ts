import { describe, expect, it } from 'vitest'
import { attendanceChanges, attendanceWord, movesMoney } from './lessonLog'
import type { Session } from './attendance'
import { memoryRepos } from '../data/memoryRepos'
import { withLessonLog } from '../data/lessonLog'
import { xlsx } from '../lib/xlsx'

const session = (attendance: Session['attendance']): Session => ({ id: 'g1_2026-12-20', groupId: 'g1', date: '2026-12-20', time: '09:00', kind: 'regular', attendance }) as Session

describe('the lesson log', () => {
  it('writes nothing for a lesson recorded the first time', () => {
    expect(attendanceChanges(undefined, session({ s1: { status: 'p', billable: true } }), 1)).toEqual([])
  })

  it('writes what changed, from and to', () => {
    const [c] = attendanceChanges(session({ s1: { status: 'p', billable: true } }), { attendance: { s1: { status: 'a', billable: false } } }, 5)
    expect(c).toMatchObject({ at: 5, sessionId: 'g1_2026-12-20', studentId: 's1', from: { status: 'p' }, to: { status: 'a' } })
    expect(movesMoney(c)).toBe(true)
    expect(attendanceWord(c.to)).toBe('غاب')
  })

  it('writes a cleared lesson as taken out', () => {
    const [c] = attendanceChanges(session({ s1: { status: 'p', billable: true } }), undefined, 5)
    expect(c.to).toBeUndefined()
  })

  it('logs changes made through the repos, wherever they come from', () => {
    const repos = withLessonLog(memoryRepos({ sessions: [session({ s1: { status: 'p', billable: true } })] }) as never, () => 7)
    const got: unknown[] = []
    repos.lessonLog.subscribe((l) => got.splice(0, got.length, ...l), () => {})
    repos.sessions.put('g2_2026-12-21', { groupId: 'g2', date: '2026-12-21', time: '10:00', kind: 'regular', attendance: { s2: { status: 'p', billable: true } } } as never)
    expect(got).toHaveLength(0)
    repos.sessions.remove('g1_2026-12-20')
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ studentId: 's1', at: 7 })
  })
})

describe('the Excel file', () => {
  it('is a zip with the sheet in it', () => {
    const b = xlsx('كشف', [['الطالب', 'القيمة'], ['يوسف', 30]])
    expect([b[0], b[1]]).toEqual([0x50, 0x4b])
    const text = new TextDecoder().decode(b)
    expect(text).toContain('rightToLeft="1"')
    expect(text).toContain('<v>30</v>')
    expect(text).toContain('يوسف')
  })
})
