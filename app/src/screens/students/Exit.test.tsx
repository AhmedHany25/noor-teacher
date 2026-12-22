import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '../../domain/attendance'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const NOW = new Date(2026, 10, 27, 12, 0) // Friday
const academy = { id: 'a1', name: 'الفرقان', currency: 'ريال', payMode: 'session' as const, rate: 40, archived: false }
const s = (id: string, name: string, over: Partial<Student> = {}): Student => ({ id, name, academyId: 'a1', status: 'active', createdAt: 1, ...over })
const g = (id: string, studentIds: string[]): Group => ({
  id,
  studentIds,
  startDate: '2026-11-01',
  slots: [{ weekday: 6, time: '15:00' }],
  durationMin: 60,
  pausedMonths: [],
  exceptions: {},
  archived: false,
})
const lesson: Session = {
  id: 'g1_2026-11-21',
  groupId: 'g1',
  date: '2026-11-21',
  time: '15:00',
  kind: 'regular',
  attendance: { x: { status: 'p', billable: true } },
  updatedAt: 1,
}
afterEach(() => vi.restoreAllMocks())

describe('a student who stops', () => {
  it('counts the active students and the stopped ones', () => {
    renderApp('/students', { students: [s('x', 'يوسف'), s('y', 'عمر', { status: 'left' })] }, { now: NOW })
    const status = screen.getByRole('group', { name: 'حالة الطالب' })
    expect(status).toHaveTextContent('نشط ١')
    expect(status).toHaveTextContent('واقف ١')
  })

  it('is deleted: gone from the lists, the time is free, and the money is unchanged', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { repos } = renderApp(
      '/students/x/edit',
      { students: [s('x', 'يوسف', { guardianPhone: '0101' })], academies: [academy], groups: [g('g1', ['x'])], sessions: [lesson] },
      { now: NOW },
    )
    await userEvent.click(screen.getByRole('button', { name: 'حذف الطالب' }))
    expect(screen.getByText('أضف أول طالب')).toBeInTheDocument()
    expect(repos.students.all()[0].guardianPhone).toBeUndefined()
    expect(repos.groups.all()[0]).toMatchObject({ endDate: '2026-11-26', archived: false })
    await userEvent.click(screen.getByRole('link', { name: 'الحساب' }))
    await userEvent.click(screen.getByRole('tab', { name: 'الأكاديميات' }))
    expect(within(screen.getByRole('list', { name: 'الأكاديميات' })).getByRole('link', { name: /الفرقان/ })).toHaveTextContent('٤٠ ريال')
  })

  it('does nothing when the deletion is not confirmed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { repos } = renderApp('/students/x/edit', { students: [s('x', 'يوسف')], groups: [g('g1', ['x'])] }, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'حذف الطالب' }))
    expect(repos.students.all()[0].deletedAt).toBeUndefined()
    expect(repos.groups.all()[0].endDate).toBeUndefined()
  })

  it('frees the time when marked as left', async () => {
    const { repos } = renderApp('/students/x/edit', { students: [s('x', 'يوسف')], groups: [g('g1', ['x'])] }, { now: NOW })
    await userEvent.click(screen.getByRole('radio', { name: 'واقف' }))
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.groups.all()[0].endDate).toBe('2026-11-26')
  })

  it('who stopped before keeps the time until the teacher frees it from «جدولي»', async () => {
    const { repos } = renderApp('/schedule?v=week&d=2026-12-05', { students: [s('x', 'يوسف', { status: 'left' })], groups: [g('g1', ['x'])] }, { now: NOW })
    expect(repos.groups.all()[0].endDate).toBeUndefined()
    await userEvent.click(screen.getByRole('button', { name: 'فضّي المواعيد دي' }))
    expect(repos.groups.all()[0].endDate).toBe('2026-11-26')
    // Next week has no lesson for him any more.
    expect(screen.queryByRole('link', { name: /يوسف/ })).not.toBeInTheDocument()
  })

  it('removed from a shared group, keeps the attendance of old lessons when they are edited', async () => {
    const { repos } = renderApp('/lessons/g1/2026-11-21', { students: [s('x', 'يوسف'), s('y', 'عمر')], groups: [g('g1', ['y'])], sessions: [lesson] }, { now: NOW })
    // A recorded lesson opens on the step that still needs the teacher; attendance is its first tab.
    await userEvent.click(screen.getByRole('tab', { name: /الحضور/ }))
    await userEvent.click(within(screen.getByRole('group', { name: 'عمر' })).getByRole('radio', { name: 'حضر' }))
    await userEvent.click(screen.getByRole('button', { name: 'حفظ الحضور' }))
    expect(Object.keys(repos.sessions.all()[0].attendance).sort()).toEqual(['x', 'y'])
  })
})

describe('going back', () => {
  it('returns to the page the teacher came from, with its tab as they left it', async () => {
    renderApp('/', { students: [s('x', 'يوسف', { status: 'left' }), s('y', 'عمر')], groups: [g('g1', ['y'])] }, { now: NOW })
    await userEvent.click(screen.getByRole('link', { name: 'الطلاب' }))
    await userEvent.click(screen.getByRole('button', { name: /واقف/ }))
    await userEvent.click(screen.getByRole('link', { name: /يوسف/ }))
    await userEvent.click(screen.getByRole('button', { name: 'رجوع' }))
    expect(screen.getByRole('heading', { level: 1, name: 'الطلاب' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /واقف/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
