import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Commitment } from '../../domain/commitment'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const yusuf: Student = { id: 'y1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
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
const sheikh: Commitment = { id: 'k1', name: 'تسميع على الشيخ', kind: 'sheikh', slots: [{ weekday: 6, from: '15:30', to: '16:30' }], remindMinutes: 30 }
// Friday 27 Nov 2026, 10:00.
const NOW = new Date(2026, 10, 27, 10, 0)

describe('جدولي', () => {
  it('shows lessons, commitments, free time and the clash for each day', () => {
    renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    const sat = screen.getByRole('listitem', { name: 'السبت' })
    expect(sat).toHaveTextContent('يوسف')
    expect(sat).toHaveTextContent('تسميع على الشيخ')
    expect(sat).toHaveTextContent('تعارض')
    expect(within(sat).getByRole('button', { name: 'فاضي ٢:٠٠ م – ٣:٠٠ م' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'التزاماتي' })).toHaveTextContent('السبت ٣:٣٠ م – ٤:٣٠ م')
  })

  it('turns a free time into a new group or commitment', async () => {
    renderApp('/schedule', { students: [yusuf], groups: [group()] }, { now: NOW })
    const sat = screen.getByRole('listitem', { name: 'السبت' })
    await userEvent.click(within(sat).getByRole('button', { name: 'فاضي ٤:٠٠ م – ١١:٠٠ م' }))
    expect(within(sat).getByRole('link', { name: 'اعمل حلقة هنا' })).toHaveAttribute('href', '/groups/new?day=6&time=16:00')
    await userEvent.click(within(sat).getByRole('link', { name: 'التزام هنا' }))
    expect(screen.getByRole('heading', { level: 1, name: 'التزام جديد' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'السبت' })).toBeChecked()
    expect(screen.getByLabelText('من السبت')).toHaveValue('16:00')
  })

  it('adds a weekly commitment and warns about a clash', async () => {
    const { repos } = renderApp('/commitments/new', { students: [yusuf], groups: [group()] }, { now: NOW })
    await userEvent.type(screen.getByLabelText('الاسم'), 'الشغل')
    await userEvent.click(screen.getByRole('button', { name: /شغل/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'السبت' }))
    fireEvent.change(screen.getByLabelText('من السبت'), { target: { value: '14:00' } })
    fireEvent.change(screen.getByLabelText('إلى السبت'), { target: { value: '16:00' } })
    expect(screen.getByRole('alert')).toHaveTextContent('السبت: حصة يوسف')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.commitments.all()).toEqual([
      expect.objectContaining({ name: 'الشغل', kind: 'work', slots: [{ weekday: 6, from: '14:00', to: '16:00' }], remindMinutes: 30 }),
    ])
  })

  it('marks a day off and keeps commitments out of the free-time message', async () => {
    const { repos } = renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    await userEvent.click(screen.getByText('ساعات الشغل والإجازات'))
    await userEvent.selectOptions(screen.getByLabelText('ساعات الجمعة'), 'إجازة')
    expect(repos.profileNow().workDays).toEqual({ 5: null })
    const wa = decodeURIComponent(screen.getByRole('link', { name: 'إرسال بواتساب' }).getAttribute('href')!)
    expect(wa).toContain('الجمعة: إجازة')
    expect(wa).not.toContain('الشيخ')
  })

  it("puts today's commitments on the Today timeline", () => {
    const friday: Commitment = { ...sheikh, slots: [{ weekday: 5, from: '20:00', to: '21:00' }] }
    renderApp('/', { students: [yusuf], groups: [group({ slots: [{ weekday: 5, time: '17:00' }] })], commitments: [friday] }, { now: NOW })
    const items = within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[1]).toHaveTextContent('تسميع على الشيخ')
  })
})
