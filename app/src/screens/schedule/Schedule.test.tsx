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
    // The clash box says what clashes when tapped.
    fireEvent.click(screen.getByRole('button', { name: /تعارض/ }))
    expect(screen.getByRole('region', { name: 'التعارضات' })).toHaveTextContent('السبت: يوسف')
    expect(screen.getByRole('region', { name: 'التعارضات' })).toHaveTextContent('تسميع على الشيخ')
    expect(screen.getByRole('link', { name: /📌 التزاماتي/ })).toHaveAttribute('href', '/commitments')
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
    expect(repos.commitments.all()).toEqual([expect.objectContaining({ name: 'الشغل', kind: 'work', slots: [{ weekday: 6, from: '14:00', to: '16:00' }], remindMinutes: 30 })])
  })

  it('marks a day off and keeps commitments out of the free-time message', async () => {
    const { repos } = renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    await userEvent.click(screen.getByText('ساعات الحصص والإجازات'))
    await userEvent.selectOptions(screen.getByLabelText('إجازة الجمعة'), 'إجازة من الحصص بس')
    expect(repos.profileNow().workDays).toEqual({ 5: null })
    const wa = decodeURIComponent(screen.getByRole('link', { name: 'إرسال بواتساب' }).getAttribute('href')!)
    expect(wa).toContain('*الجمعة*: إجازة')
    expect(wa).not.toContain('الشيخ')

    // The friendlier message for my own teacher: greeting, free days only, no day-off lines.
    await userEvent.click(screen.getByRole('button', { name: 'لمعلمي' }))
    const friendly = decodeURIComponent(screen.getByRole('link', { name: 'إرسال بواتساب' }).getAttribute('href')!)
    expect(friendly).toContain('السلام عليكم')
    expect(friendly).toContain('• *السبت*: من ٢ الضهر لـ ٣ العصر')
    expect(friendly).not.toContain('الجمعة')
    expect(localStorage.getItem('noor-free-message')).toBe('teacher')
    localStorage.removeItem('noor-free-message')
  })

  it('a day off from work frees the work time and keeps the lessons; undoing it brings the work back', async () => {
    const job: Commitment = { id: 'j', name: 'الشركة', kind: 'work', slots: [{ weekday: 6, from: '16:00', to: '20:00' }], remindMinutes: 30 }
    const { repos } = renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [job] }, { now: NOW })
    const sat = screen.getByRole('listitem', { name: 'السبت' })
    expect(sat).toHaveTextContent('الشركة')
    await userEvent.selectOptions(screen.getByLabelText('إجازة السبت'), 'إجازة من الشغل بس')
    expect(repos.profileNow()).toMatchObject({ jobDaysOff: [6], workDays: {} })
    expect(sat).not.toHaveTextContent('الشركة')
    expect(sat).toHaveTextContent('يوسف')
    expect(sat).toHaveTextContent('إجازة من الشغل')
    expect(within(sat).getByRole('button', { name: 'فاضي ٤:٠٠ م – ١١:٠٠ م' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('إجازة السبت'), 'إجازة من الشغل والحصص')
    expect(repos.profileNow()).toMatchObject({ jobDaysOff: [6], workDays: { 6: null } })
    expect(within(sat).queryByRole('button', { name: /^فاضي/ })).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('إجازة السبت'), 'مش إجازة')
    expect(sat).toHaveTextContent('الشركة')
    expect(repos.commitments.all()[0].slots).toHaveLength(1)
  })

  it('offers other looks, remembers the choice, and shows what was tapped', async () => {
    localStorage.removeItem('noor-schedule-view')
    renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    expect(screen.getByRole('button', { name: 'البطاقات' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'شبكة' }))
    await userEvent.click(screen.getByRole('button', { name: 'يوسف ٣:٠٠ م – ٤:٠٠ م، تعارض' }))
    const details = screen.getByRole('region', { name: 'تفاصيل المعاد' })
    expect(details).toHaveTextContent('تعارض مع تسميع على الشيخ')
    expect(within(details).getByRole('link', { name: 'افتح الحلقة' })).toHaveAttribute('href', '/groups/g1')
    await userEvent.click(screen.getByRole('button', { name: 'يوم بيوم' }))
    // Opens on today, Friday.
    expect(screen.getByRole('region', { name: 'الجمعة' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'اختيار اليوم' })).getByRole('button', { name: /سبت/ }))
    await userEvent.click(screen.getByRole('button', { name: 'فاضي ٤:٣٠ م – ١١:٠٠ م' }))
    expect(screen.getByRole('link', { name: 'اعمل حلقة هنا' })).toHaveAttribute('href', '/groups/new?day=6&time=16:30')
    await userEvent.click(screen.getByRole('button', { name: 'قايمة' }))
    expect(within(screen.getByRole('listitem', { name: 'السبت' })).getByRole('link', { name: /يوسف/ })).toHaveAttribute('href', '/groups/g1')
    expect(localStorage.getItem('noor-schedule-view')).toBe('list')
    localStorage.removeItem('noor-schedule-view')
  })

  it('hides work on Today on a day off from work, but not other commitments', () => {
    const slots = [{ weekday: 5 as const, from: '20:00', to: '21:00' }]
    renderApp(
      '/',
      {
        students: [yusuf],
        groups: [group()],
        commitments: [
          { ...sheikh, slots },
          { id: 'j', name: 'الشركة', kind: 'work', slots },
        ],
        profile: { jobDaysOff: [5] },
      },
      { now: NOW },
    )
    const list = screen.getByRole('list', { name: 'حصص اليوم' })
    expect(list).toHaveTextContent('تسميع على الشيخ')
    expect(list).not.toHaveTextContent('الشركة')
  })

  it("puts today's commitments on the Today timeline", () => {
    const friday: Commitment = { ...sheikh, slots: [{ weekday: 5, from: '20:00', to: '21:00' }] }
    renderApp('/', { students: [yusuf], groups: [group({ slots: [{ weekday: 5, time: '17:00' }] })], commitments: [friday] }, { now: NOW })
    const items = within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[1]).toHaveTextContent('تسميع على الشيخ')
  })
})
