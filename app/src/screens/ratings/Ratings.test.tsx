import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AttendanceStatus, Session } from '../../domain/attendance'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const st = (id: string, name: string): Student => ({ id, name, academyId: null, status: 'active', createdAt: 1 })
const ses = (date: string, att: Record<string, [AttendanceStatus, number?]>): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '09:00',
  kind: 'regular',
  attendance: Object.fromEntries(Object.entries(att).map(([k, [status]]) => [k, { status, billable: true }])),
  notes: Object.fromEntries(Object.entries(att).map(([k, [, n = 0]]) => [k, { mistakes: Array.from({ length: n }, (_, i) => ({ s: 1, a: i + 1, type: 'hifz' as const })) }])),
  updatedAt: 1,
})

const seed = {
  students: [st('s1', 'يوسف'), st('s2', 'عمر'), st('s3', 'زياد')],
  sessions: [ses('2026-10-05', { s1: ['p', 4] }), ses('2026-11-02', { s1: ['p', 1], s2: ['p', 5], s3: ['a'] }), ses('2026-11-09', { s1: ['p', 0], s2: ['a'], s3: ['p', 0] })],
}
const group: Group = {
  id: 'g2',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [
    { weekday: 2, time: '09:00' },
    { weekday: 4, time: '09:00' },
  ],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}
const NOW = new Date(2026, 10, 27, 12, 0)

const names = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((li) => within(li).getByRole('link').textContent)

describe('Ratings', () => {
  it('ranks attendance, then level, for the month', async () => {
    renderApp('/ratings', seed, { now: NOW })
    expect(screen.getByRole('heading', { level: 2, name: 'نوفمبر ٢٠٢٦' })).toBeInTheDocument()
    const att = screen.getByRole('list', { name: 'ترتيب الحضور' })
    expect(names(att)).toEqual(['يوسف', 'زياد', 'عمر'])
    expect(within(att).getByRole('meter', { name: 'حضر ٢ من حصتين' })).toHaveAttribute('aria-valuenow', '100')

    await userEvent.click(screen.getByRole('radio', { name: 'المستوى' }))
    const level = screen.getByRole('list', { name: 'ترتيب المستوى' })
    // زياد: no mistakes; يوسف: 1 in 2 lessons; عمر: 5 in 1.
    expect(names(level)).toEqual(['زياد', 'يوسف', 'عمر'])
    expect(within(level).getByRole('meter', { name: '٥ غلطات في حصة واحدة' })).toHaveAttribute('aria-valuenow', '50')
  })

  it("counts what the student attended out of the whole month's schedule", () => {
    const sessions = [
      { ...ses('2026-11-03', { s1: ['p'] }), id: 'g2_2026-11-03', groupId: 'g2' },
      { ...ses('2026-11-05', { s1: ['p'] }), id: 'g2_2026-11-05', groupId: 'g2' },
    ]
    renderApp('/ratings', { students: seed.students, groups: [group], sessions }, { now: NOW })
    expect(screen.getByRole('meter', { name: 'حضر ٢ من ٨ حصص، لسه ٦' })).toHaveAttribute('aria-valuenow', '25')
  })

  it('keeps the month at the package of 8 when the calendar has more lessons', () => {
    // December 2026 has five Tuesdays and five Thursdays; all are recorded, one of them excused.
    const days = ['01', '03', '08', '10', '15', '17', '22', '24', '29', '31']
    const sessions = days.map((d, i) => ({ ...ses(`2026-12-${d}`, { s1: [i === 2 ? 'e' : 'p'] }), id: `g2_2026-12-${d}`, groupId: 'g2' }))
    renderApp('/ratings', { students: seed.students, groups: [group], sessions }, { now: new Date(2026, 11, 31, 20, 0) })
    expect(screen.getByRole('meter', { name: 'حضر ٨ من ٨ حصص، وحصة زيادة، اعتذر ١' })).toHaveAttribute('aria-valuenow', '100')
  })

  it('shows each student from the first month to now', async () => {
    renderApp('/ratings', seed, { now: NOW })
    await userEvent.click(screen.getByRole('radio', { name: 'التطور' }))
    const list = screen.getByRole('list', { name: 'تطور الطلاب' })
    const yusuf = within(list).getAllByRole('listitem')[0]
    expect(yusuf).toHaveTextContent('يوسف')
    expect(yusuf).toHaveTextContent('معدل أول شهر (أكتوبر ٢٠٢٦): ٦٠٪')
    expect(yusuf).toHaveTextContent('معدل آخر شهر (نوفمبر ٢٠٢٦): ٩٥٪')
    expect(yusuf).toHaveTextContent('+٣٥٪')
  })

  it('is reachable from the students screen', async () => {
    renderApp('/students', seed, { now: NOW })
    await userEvent.click(screen.getByRole('tab', { name: 'الترتيب' }))
    expect(screen.getByRole('region', { name: 'الترتيب' })).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'نوع التقييم' })).toBeInTheDocument()
  })
})
