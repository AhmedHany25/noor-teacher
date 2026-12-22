import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Session } from '../../domain/attendance'
import type { Commitment } from '../../domain/commitment'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const yusuf: Student = { id: 'y1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
const omar: Student = { id: 'o1', name: 'عمر', academyId: null, status: 'active', createdAt: 1 }
const group = (over: Partial<Group> = {}): Group => ({
  id: 'g1',
  studentIds: ['y1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 6, time: '15:00' }],
  durationMin: 60,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})
const omarGroup = group({ id: 'g2', studentIds: ['o1'], slots: [{ weekday: 0, time: '17:00' }] })
const sheikh: Commitment = { id: 'k1', name: 'تسميع على الشيخ', kind: 'sheikh', slots: [{ weekday: 1, from: '18:00', to: '19:00' }] }
// Friday 27 Nov 2026, 10:00.
const NOW = new Date(2026, 10, 27, 10, 0)
const seed = { students: [yusuf, omar], groups: [group(), omarGroup], commitments: [sheikh] }

describe('نقل حصة وتغيير موعد', () => {
  it('moves one lesson to a free time', async () => {
    const { repos } = renderApp('/reschedule?mode=move', seed, { now: NOW })
    await userEvent.selectOptions(screen.getByLabelText('الطالب'), 'g1')
    expect(screen.getByLabelText('الحصة اللي هتتنقل')).toHaveValue('2026-11-28')
    await userEvent.type(screen.getByLabelText('اليوم الجديد'), '2026-11-30')
    expect(screen.getByText('✓ الموعد ده فاضي')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'نقل الحصة' }))
    expect(repos.groups.all().find((g) => g.id === 'g1')!.exceptions).toEqual({ '2026-11-28': { type: 'move', toDate: '2026-11-30', toTime: '15:00' } })
  })

  it('stops on a clash unless the teacher overrides it', async () => {
    const { repos } = renderApp('/reschedule?mode=move', seed, { now: NOW })
    await userEvent.selectOptions(screen.getByLabelText('الطالب'), 'g1')
    // Sunday 29 Nov, 17:30: Omar's lesson is 17:00–18:00.
    await userEvent.type(screen.getByLabelText('اليوم الجديد'), '2026-11-29')
    await userEvent.clear(screen.getByLabelText('الوقت الجديد'))
    await userEvent.type(screen.getByLabelText('الوقت الجديد'), '17:30')
    const clash = screen.getByRole('alert')
    expect(clash).toHaveTextContent('حصة عمر الساعة ٥:٠٠ م')
    expect(screen.getByRole('button', { name: 'نقل الحصة' })).toBeDisabled()
    await userEvent.click(within(clash).getByRole('button', { name: 'انقلها برضو (تجاوز التعارض)' }))
    expect(repos.groups.all().find((g) => g.id === 'g1')!.exceptions['2026-11-28']).toEqual({ type: 'move', toDate: '2026-11-29', toTime: '17:30' })
  })

  it('changes the weekly time from a date on, keeping earlier lessons as they were', async () => {
    const { repos } = renderApp('/reschedule?mode=change', seed, { now: NOW })
    await userEvent.selectOptions(screen.getByLabelText('الطالب'), 'g1')
    // Monday 18:30 clashes with the sheikh.
    await userEvent.selectOptions(screen.getByLabelText('اليوم الجديد'), '1')
    await userEvent.clear(screen.getByLabelText('الوقت الجديد'))
    await userEvent.type(screen.getByLabelText('الوقت الجديد'), '18:30')
    expect(screen.getByRole('alert')).toHaveTextContent('تسميع على الشيخ')
    await userEvent.clear(screen.getByLabelText('الوقت الجديد'))
    await userEvent.type(screen.getByLabelText('الوقت الجديد'), '16:00')
    expect(screen.getByText(/الموعد ده فاضي/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'غيّر الموعد' }))
    const all = repos.groups.all().filter((g) => g.studentIds[0] === 'y1')
    expect(all).toHaveLength(2)
    expect(all.find((g) => g.endDate)).toMatchObject({ endDate: '2026-11-26', slots: [{ weekday: 6, time: '15:00' }] })
    expect(all.find((g) => !g.endDate)).toMatchObject({ startDate: '2026-11-27', slots: [{ weekday: 1, time: '16:00' }] })
  })

  it('a new time from a later date shows under the student, not as a second row', async () => {
    const { repos } = renderApp('/reschedule?mode=change', seed, { now: NOW })
    await userEvent.selectOptions(screen.getByLabelText('الطالب'), 'g1')
    await userEvent.selectOptions(screen.getByLabelText('اليوم الجديد'), '1')
    fireEvent.change(screen.getByLabelText('يبدأ من'), { target: { value: '2027-01-01' } })
    await userEvent.click(screen.getByRole('button', { name: 'غيّر الموعد' }))
    expect(repos.groups.all()).toHaveLength(3)
    // Back on the schedule, all the groups: Yusuf is one row, with the new time coming.
    await userEvent.click(await screen.findByRole('button', { name: 'خيارات الجدول' }))
    await userEvent.click(screen.getByRole('button', { name: 'كل الحلقات' }))
    const rows = within(await screen.findByRole('list', { name: 'الحلقات' })).getAllByRole('link', { name: /يوسف/ })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('← من الجمعة، ١ يناير: الاثنين')
  })

  it('is in the + menu', async () => {
    renderApp('/', seed, { now: NOW })
    await userEvent.click(screen.getByLabelText('إضافة'))
    expect(screen.getByRole('menuitem', { name: 'نقل حصة لموعد تاني' })).toHaveAttribute('href', '/reschedule?mode=move')
    expect(screen.getByRole('menuitem', { name: 'تغيير موعد طالب' })).toHaveAttribute('href', '/reschedule?mode=change')
  })
})

describe('اعتذر', () => {
  const today = group({ slots: [{ weekday: 5, time: '09:00' }] })
  const excused: Session = {
    id: 'g1_2026-11-27',
    groupId: 'g1',
    date: '2026-11-27',
    time: '09:00',
    kind: 'regular',
    attendance: { y1: { status: 'e', billable: false } },
    updatedAt: 1,
  }

  it('asks whether to make the lesson up before it leaves the list, and can be undone', async () => {
    const { repos } = renderApp('/', { students: [yusuf], groups: [today] }, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'يوسف: اعتذر' }))
    const ask = screen.getByRole('group', { name: 'تعويض يوسف' })
    expect(within(ask).getByRole('link', { name: 'تعويض في موعد تاني' })).toHaveAttribute('href', '/reschedule?mode=move&group=g1&date=2026-11-27')
    await userEvent.click(within(ask).getByRole('button', { name: 'من غير تعويض' }))
    expect(repos.sessions.all()[0].noMakeup).toBe(true)
    expect(screen.queryByRole('group', { name: 'تعويض يوسف' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByText(/خلصوا النهارده/))
    await userEvent.click(screen.getByRole('button', { name: 'رجوع عن «من غير تعويض»' }))
    expect(repos.sessions.all()[0].noMakeup).toBeUndefined()
    await userEvent.click(within(screen.getByRole('group', { name: 'تعويض يوسف' })).getByRole('button', { name: 'تراجع' }))
    expect(repos.sessions.all()).toHaveLength(0)
  })

  it('making it up moves the lesson and drops the excuse', async () => {
    const { repos } = renderApp('/reschedule?mode=move&group=g1&date=2026-11-27', { students: [yusuf], groups: [today], sessions: [excused] }, { now: NOW })
    expect(screen.getByLabelText('الحصة اللي هتتنقل')).toHaveValue('2026-11-27')
    await userEvent.type(screen.getByLabelText('اليوم الجديد'), '2026-11-30')
    await userEvent.click(screen.getByRole('button', { name: 'نقل الحصة' }))
    expect(repos.sessions.all()).toHaveLength(0)
    expect(repos.groups.all()[0].exceptions['2026-11-27']).toEqual({ type: 'move', toDate: '2026-11-30', toTime: '09:00' })
  })
})

describe('التزاماتي and the clash notification', () => {
  it('lists the commitments on their own page', () => {
    renderApp('/commitments', seed, { now: NOW })
    expect(screen.getByRole('heading', { level: 1, name: 'التزاماتي' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'التزاماتي' })).toHaveTextContent('الاثنين ٦:٠٠ م – ٧:٠٠ م')
  })

  it('keeps a clash in the notifications until it is taken off', async () => {
    const clashing = { ...seed, commitments: [{ ...sheikh, slots: [{ weekday: 6 as const, from: '15:30', to: '16:30' }] }] }
    const { repos } = renderApp('/', clashing, { now: NOW })
    await userEvent.click(screen.getByRole('link', { name: /الإشعارات، ١ جديدة/ }))
    const list = screen.getByRole('list', { name: 'تعارضات في جدولك' })
    expect(list).toHaveTextContent('السبت: يوسف')
    await userEvent.click(within(list).getByRole('button', { name: /شيل التعارض/ }))
    expect(repos.profileNow().clashHidden).toHaveLength(1)
    expect(screen.queryByRole('list', { name: 'تعارضات في جدولك' })).not.toBeInTheDocument()
  })
})
