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

describe('الجدول', () => {
  const SAT = '/schedule?v=day&d=2026-11-28'
  const open = async (item: string) => {
    await userEvent.click(screen.getByRole('button', { name: 'خيارات الجدول' }))
    await userEvent.click(screen.getByRole('button', { name: item }))
  }

  it("shows a real day: its lessons, commitments, free time and the clash", () => {
    renderApp(SAT, { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    const day = screen.getByRole('list', { name: 'السبت، ٢٨ نوفمبر، بكرة' })
    expect(within(day).getByRole('link', { name: /يوسف/ })).toHaveAttribute('href', '/lessons/g1/2026-11-28')
    expect(within(day).getByRole('link', { name: /يوسف/ })).toHaveTextContent('تعارض')
    expect(within(day).getByRole('link', { name: /تسميع على الشيخ/ })).toHaveAttribute('href', '/commitments/k1')
    expect(within(day).getByRole('link', { name: 'حصة جديدة ٢:٠٠ م لـ ٣:٠٠ م' })).toHaveAttribute('href', '/groups/new?day=6&time=14:00')
    expect(screen.getByText(/حصة واحدة، ساعة، .*تعارض/)).toBeInTheDocument()
  })

  it('shows only what is chosen, and remembers it', async () => {
    localStorage.removeItem('noor-schedule-hide')
    renderApp(SAT, { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    const show = screen.getByRole('group', { name: 'اعرض' })
    await userEvent.click(within(show).getByRole('button', { name: /تسميع على شيخ/ }))
    await userEvent.click(within(show).getByRole('button', { name: /الوقت الفاضي/ }))
    const day = screen.getByRole('list', { name: 'السبت، ٢٨ نوفمبر، بكرة' })
    expect(day).not.toHaveTextContent('الشيخ')
    expect(day).not.toHaveTextContent('فاضي')
    expect(day).toHaveTextContent('يوسف')
    expect(JSON.parse(localStorage.getItem('noor-schedule-hide')!)).toEqual(['sheikh', 'free'])
    localStorage.removeItem('noor-schedule-hide')
  })

  it('the week: a card for each day with its rows; its name opens the day view; the grid; the view is remembered', async () => {
    localStorage.removeItem('noor-schedule-v2')
    renderApp('/schedule?v=week&d=2026-11-28', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    const sat = screen.getByRole('region', { name: 'السبت، ٢٨ نوفمبر، بكرة' })
    expect(within(sat).getByRole('link', { name: /يوسف/ })).toHaveAttribute('href', '/lessons/g1/2026-11-28')
    expect(within(sat).getByRole('link', { name: /يوسف/ })).toHaveTextContent('تعارض')
    expect(sat).toHaveTextContent('تسميع على الشيخ')
    expect(within(sat).getByRole('link', { name: 'حصة جديدة ٢:٠٠ م لـ ٣:٠٠ م' })).toBeInTheDocument()
    expect(sat).toHaveTextContent('بكرة')
    await userEvent.click(within(sat).getByRole('button', { name: 'السبت، ٢٨ نوفمبر، بكرة، افتح اليوم' }))
    expect(screen.getByRole('list', { name: 'السبت، ٢٨ نوفمبر، بكرة' })).toBeInTheDocument()
    expect(localStorage.getItem('noor-schedule-v2')).toBe('day')
    await userEvent.click(screen.getByRole('button', { name: 'شبكة' }))
    expect(screen.getByRole('link', { name: 'يوسف ٣:٠٠ م' })).toHaveAttribute('href', '/lessons/g1/2026-11-28')
    localStorage.removeItem('noor-schedule-v2')
  })

  it('in this week the days gone fold to a line, the strip opens any day, and the old «قايمة» opens the week', async () => {
    localStorage.setItem('noor-schedule-v2', 'list')
    renderApp('/schedule?d=2026-11-27', { students: [yusuf], groups: [group()] }, { now: NOW })
    expect(screen.getByRole('button', { name: 'أسبوع' })).toHaveAttribute('aria-pressed', 'true')
    // Saturday 21 is gone and nobody recorded it: one line, with what is missing.
    const fold = screen.getByRole('button', { name: /^السبت ٢١، حصة واحدة/ })
    expect(fold).toHaveTextContent('ناقص تسجيل ١')
    expect(screen.queryByRole('region', { name: 'السبت، ٢١ نوفمبر' })).not.toBeInTheDocument()
    await userEvent.click(fold)
    expect(within(screen.getByRole('region', { name: 'السبت، ٢١ نوفمبر' })).getByRole('link', { name: /يوسف/ })).toHaveTextContent('ناقص تسجيل')
    const strip = screen.getByRole('group', { name: 'أيام الأسبوع' })
    expect(within(strip).getByRole('button', { name: 'الجمعة، ٢٧ نوفمبر: مفيش حصص' })).toHaveAttribute('aria-current', 'date')
    await userEvent.click(within(strip).getByRole('button', { name: 'الخميس، ٢٦ نوفمبر: مفيش حصص' }))
    expect(screen.getByRole('region', { name: 'الخميس، ٢٦ نوفمبر' })).toHaveTextContent('مفيش حاجة اليوم ده.')
    expect(screen.getByRole('region', { name: 'الجمعة، ٢٧ نوفمبر، النهارده' })).toHaveTextContent('النهارده')
    localStorage.removeItem('noor-schedule-v2')
  })

  it('lists lessons not recorded, and lessons not made up, even «من غير تعويض»', async () => {
    const cancelled = group({ startDate: '2026-11-20', exceptions: { '2026-11-21': { type: 'cancel', by: 'teacher' } } })
    const thursday = group({ id: 'g2', startDate: '2026-11-26', slots: [{ weekday: 4, time: '15:00' }] })
    const { repos } = renderApp('/schedule?v=day', { students: [yusuf], groups: [cancelled, thursday] }, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'ناقص تسجيل ١' }))
    const missed = screen.getByRole('region', { name: 'ناقص تسجيل' })
    expect(missed).toHaveTextContent('الخميس، ٢٦ نوفمبر')
    await userEvent.click(within(missed).getByRole('button', { name: 'حضر' }))
    expect(repos.sessions.all().find((x) => x.id === 'g2_2026-11-26')?.attendance.y1.status).toBe('p')

    await userEvent.click(screen.getByRole('button', { name: 'حصص ماتعوضتش ١' }))
    const owed = screen.getByRole('region', { name: 'حصص ماتعوضتش' })
    expect(owed).toHaveTextContent('عليك تعويض')
    expect(owed).toHaveTextContent('انت لغيتها، السبت، ٢١ نوفمبر')
    expect(within(owed).getByRole('link', { name: 'حدد موعد تعويض يوسف' })).toHaveAttribute('href', '/reschedule?mode=move&group=g1&date=2026-11-21')
  })

  it('an أجازة over days cancels its lessons, keeps them owed, offers a message per family, and can be taken off', async () => {
    const { repos } = renderApp(SAT, { students: [{ ...yusuf, guardianPhone: '01012345678' }], groups: [group()] }, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'إضافة' }))
    await userEvent.click(screen.getByRole('button', { name: 'أجازة (يوم أو أكتر)' }))
    fireEvent.change(screen.getByLabelText('أول يوم في الأجازة'), { target: { value: '2026-11-28' } })
    fireEvent.change(screen.getByLabelText('آخر يوم في الأجازة'), { target: { value: '2026-11-30' } })
    expect(screen.getByText(/هيتلغى حصة واحدة/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'احفظ الأجازة' }))
    expect(repos.groups.all()[0].exceptions['2026-11-28']).toEqual({ type: 'cancel', by: 'teacher' })
    expect(repos.profileNow().daysOff).toEqual([{ from: '2026-11-28', to: '2026-11-30', undo: { [repos.groups.all()[0].id]: { '2026-11-28': null } } }])
    const wa = decodeURIComponent(screen.getByRole('link', { name: 'ابعت على واتساب' }).getAttribute('href')!)
    expect(wa).toContain('wa.me/2')
    expect(wa).toContain('عندي أجازة')
    await userEvent.click(screen.getByRole('button', { name: 'قفل' }))

    expect(screen.getByText('أجازة')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /يوسف/ })).toHaveTextContent('انت لغيتها')
    expect(screen.getByRole('button', { name: 'حصص ماتعوضتش ١' })).toBeInTheDocument()

    await open('ساعات الشغل والأجازات الثابتة')
    await userEvent.click(within(screen.getByRole('region', { name: 'الأجازات' })).getByRole('button', { name: 'شيلها' }))
    expect(repos.groups.all()[0].exceptions).toEqual({})
    expect(repos.profileNow().daysOff).toEqual([])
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

  it('marks a weekly day off and keeps commitments out of the free-time message', async () => {
    const { repos } = renderApp('/schedule', { students: [yusuf], groups: [group()], commitments: [sheikh] }, { now: NOW })
    await open('ساعات الشغل والأجازات الثابتة')
    await userEvent.selectOptions(screen.getByLabelText('أجازة الجمعة'), 'أجازة من الحصص بس')
    expect(repos.profileNow().workDays).toEqual({ 5: null })
    await userEvent.click(screen.getByRole('button', { name: 'قفل' }))
    await open('ابعت مواعيدك الفاضية')
    const wa = decodeURIComponent(screen.getByRole('link', { name: 'إرسال بواتساب' }).getAttribute('href')!)
    expect(wa).toContain('*الجمعة*: أجازة')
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
    const { repos } = renderApp(SAT, { students: [yusuf], groups: [group()], commitments: [job] }, { now: NOW })
    const day = () => screen.getByRole('list', { name: 'السبت، ٢٨ نوفمبر، بكرة' })
    expect(day()).toHaveTextContent('الشركة')
    await open('ساعات الشغل والأجازات الثابتة')
    await userEvent.selectOptions(screen.getByLabelText('أجازة السبت'), 'أجازة من الشغل بس')
    expect(repos.profileNow()).toMatchObject({ jobDaysOff: [6], workDays: {} })
    expect(day()).not.toHaveTextContent('الشركة')
    expect(day()).toHaveTextContent('يوسف')
    expect(within(day()).getByRole('link', { name: 'حصة جديدة ٤:٠٠ م لـ ١١:٠٠ م' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('أجازة السبت'), 'أجازة من الشغل والحصص')
    expect(repos.profileNow()).toMatchObject({ jobDaysOff: [6], workDays: { 6: null } })
    expect(day()).not.toHaveTextContent('فاضي')
    await userEvent.selectOptions(screen.getByLabelText('أجازة السبت'), 'مش أجازة')
    expect(day()).toHaveTextContent('الشركة')
    expect(repos.commitments.all()[0].slots).toHaveLength(1)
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
