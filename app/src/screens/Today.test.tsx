import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Group } from '../domain/schedule'
import type { Student } from '../domain/student'
import { renderApp } from '../test/renderApp'

const yusuf: Student = { id: 's1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
const omar: Student = { id: 's2', name: 'عمر', academyId: null, status: 'active', createdAt: 1 }

const group = (over: Partial<Group>): Group => ({
  id: 'g',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})

// Friday 27 Nov 2026, noon. Saturday 28 is tomorrow; Thursday 26 was yesterday.
const NOW = new Date(2026, 10, 27, 12, 0)
const seed = {
  students: [yusuf, omar],
  groups: [
    group({ id: 'fri', studentIds: ['s1'], slots: [{ weekday: 5, time: '17:00' }] }),
    group({ id: 'sat', studentIds: ['s2'], slots: [{ weekday: 6, time: '10:00' }] }),
    group({ id: 'thu', studentIds: ['s2'], slots: [{ weekday: 4, time: '09:00' }] }),
  ],
}

describe('Today', () => {
  it("shows only today's lessons as compact cards that open the attendance page", () => {
    renderApp('/', seed, { now: NOW })
    expect(screen.queryByRole('region', { name: 'الجدول' })).not.toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('يوسف')
    expect(within(items[0]).getByRole('link', { name: /^يوسف/ })).toHaveAttribute('href', '/attendance?date=2026-11-27&focus=fri')
  })

  it('saves attendance with one tap and takes the lesson off the list', async () => {
    const { repos } = renderApp('/', seed, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'يوسف: غاب' }))
    expect(repos.sessions.all()).toMatchObject([{ id: 'fri_2026-11-27', attendance: { s1: { status: 'a' } } }])
    expect(screen.queryByRole('button', { name: 'يوسف: غاب' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'حصص اليوم' })).queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByRole('list', { name: 'حصص اتسجلت', hidden: true })).toHaveTextContent('يوسف')
  })

  it('opening the lesson link from Today marks the student present', () => {
    const { repos } = renderApp('/', { ...seed, students: seed.students.map((x) => (x.id === 's1' ? { ...x, meetingLink: 'zoom.us/j/1' } : x)) }, { now: NOW })
    fireEvent.click(screen.getByRole('link', { name: 'رابط حلقة يوسف' }))
    expect(repos.sessions.all()).toMatchObject([{ id: 'fri_2026-11-27', attendance: { s1: { status: 'p' } } }])
  })

  it('keeps a shared lesson on the list until every student is recorded', () => {
    const shared = group({ id: 'fri', studentIds: ['s1', 's2'], slots: [{ weekday: 5, time: '17:00' }] })
    const half = {
      id: 'fri_2026-11-27',
      groupId: 'fri',
      date: '2026-11-27',
      time: '17:00',
      kind: 'regular' as const,
      attendance: { s1: { status: 'p' as const, billable: true } },
      updatedAt: 1,
    }
    renderApp('/', { students: [yusuf, omar], groups: [shared], sessions: [half] }, { now: NOW })
    expect(within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('Today shortcuts and timeline', () => {
  it('the new design shows the pages hidden under «المزيد» as a slim row of icons', () => {
    renderApp('/', seed, { now: NOW })
    const strip = screen.getByRole('navigation', { name: 'صفحات تانية' })
    expect(within(strip).getByRole('link', { name: 'جدولي' })).toHaveAttribute('href', '/schedule')
    expect(within(strip).getAllByRole('link')).toHaveLength(5)
  })

  it('the classic design keeps the shortcut tiles to the pages missing from the bottom bar', () => {
    localStorage.setItem('noor-design', 'classic')
    renderApp('/', seed, { now: NOW })
    localStorage.removeItem('noor-design')
    const nav = screen.getByRole('navigation', { name: 'اختصارات' })
    expect(within(nav).getByRole('link', { name: /التزاماتي/ })).toHaveAttribute('href', '/commitments')
    expect(within(nav).getByRole('link', { name: /جدولي/ })).toHaveAttribute('href', '/schedule')
    expect(within(nav).getByRole('link', { name: 'تسجيل مبلغ مستلم' })).toHaveAttribute('href', '/payments/new')
  })

  it('shows progress and marks past lessons that still need recording', () => {
    const groups = [
      group({ id: 'am', studentIds: ['s1'], slots: [{ weekday: 5, time: '09:00' }] }),
      group({ id: 'pm', studentIds: ['s2'], slots: [{ weekday: 5, time: '17:00' }] }),
    ]
    renderApp('/', { students: [yusuf, omar], groups }, { now: NOW })
    const stats = screen.getByRole('region', { name: 'ملخص اليوم' })
    expect(stats).toHaveTextContent('٠ من ٢اتسجلت')
    expect(within(stats).getByRole('link', { name: 'الحصة الجاية: عمر' })).toHaveTextContent('٥:٠٠ م')
    const items = within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('سجّل')
    expect(items[1]).toHaveTextContent('دلوقتي')
    expect(items[1]).toHaveTextContent('الحصة الجاية')
  })
})

describe('Student reminders on Today', () => {
  it("sends the reminder to the student's WhatsApp group: copies the message and opens the group", async () => {
    const academy = { id: 'a1', name: 'الفرقان', currency: 'ريال', payMode: 'session' as const, rate: 40, archived: false, remindHours: 4 }
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderApp('/', { ...seed, academies: [academy], students: [{ ...yusuf, academyId: 'a1', reminderTo: 'https://chat.whatsapp.com/AbC123' }, omar] }, { now: NOW })
    const link = within(screen.getByRole('region', { name: 'تذكيرات الطلاب' })).getByRole('link', { name: 'ذكّر يوسف في الجروب' })
    expect(link).toHaveAttribute('href', 'https://chat.whatsapp.com/AbC123')
    await userEvent.click(link)
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('ط/يوسف ✅'))
    expect(await screen.findByText('اتنسخت الرسالة، الصقها في الجروب')).toBeInTheDocument()
  })

  it('lists reminders required by the academy and opens WhatsApp with the message', async () => {
    const academy = { id: 'a1', name: 'الفرقان', currency: 'ريال', payMode: 'session' as const, rate: 40, archived: false, remindHours: 4 }
    const { repos } = renderApp('/', { ...seed, academies: [academy], students: [{ ...yusuf, academyId: 'a1', guardianPhone: '01012345678' }, omar] }, { now: NOW })
    const card = screen.getByRole('region', { name: 'تذكيرات الطلاب' })
    expect(card).toHaveTextContent('يوسف')
    // Lesson at 5 pm, reminder 4 hours before: 1 pm. The test clock is noon.
    expect(card).toHaveTextContent('تذكّره الساعة ١:٠٠ م')
    const link = within(card).getByRole('link', { name: 'ذكّر يوسف' })
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('نُذكركم بموعدنا الجمعة الساعة ٥:٠٠ م')
    expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/201012345678\?text=/)
    await userEvent.click(link)
    expect(repos.reminderMarks.all().map((m) => m.id)).toEqual(['fri:2026-11-27:17:00:s1'])
    expect(card).toHaveTextContent('اتبعت ✓')
  })

  it('stays hidden when no academy asks for reminders', () => {
    renderApp('/', seed, { now: NOW })
    expect(screen.queryByRole('region', { name: 'تذكيرات الطلاب' })).not.toBeInTheDocument()
  })
})

describe('Attendance page calendar', () => {
  it('shows the week with the number of lessons per day', () => {
    renderApp('/attendance', seed, { now: NOW })
    const cal = screen.getByRole('region', { name: 'الجدول' })
    expect(within(cal).getByRole('button', { name: /٢٧ نوفمبر: ١ حصة/ })).toBeInTheDocument()
    expect(within(cal).getByRole('button', { name: /٢٢ نوفمبر: لا حصص/ })).toBeInTheDocument()
  })

  it("opens a day's lessons, with attendance only for days that came", async () => {
    renderApp('/attendance', seed, { now: NOW })
    const cal = screen.getByRole('region', { name: 'الجدول' })
    await userEvent.click(within(cal).getByRole('button', { name: /٢٦ نوفمبر/ }))
    const yesterday = screen.getByRole('list', { name: /حصص .*٢٦ نوفمبر/ })
    expect(yesterday).toHaveTextContent('عمر')
    expect(within(yesterday).getByRole('button', { name: 'عمر: حضر' })).toBeInTheDocument()
  })

  it('shows upcoming lessons without attendance buttons', async () => {
    renderApp('/attendance', seed, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'الأسبوع التالي' }))
    expect(screen.getByRole('list', { name: /حصص .*٤ ديسمبر/ })).toHaveTextContent('يوسف')
    expect(screen.queryByRole('button', { name: 'يوسف: حضر' })).not.toBeInTheDocument()
  })

  it('highlights the lesson the teacher came for from Today', () => {
    renderApp('/attendance?date=2026-11-27&focus=fri', seed, { now: NOW })
    const items = within(screen.getByRole('list', { name: /حصص .*٢٧ نوفمبر/ })).getAllByRole('listitem')
    expect(items[0]).toHaveClass('is-focus')
    expect(within(items[0]).getByRole('link', { name: 'تفاصيل حصة يوسف' })).toHaveAttribute('href', '/lessons/fri/2026-11-27')
  })

  it('filters by student and counts per state', async () => {
    renderApp('/attendance', seed, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'الشهر ده' }))
    await userEvent.selectOptions(screen.getByLabelText('الطالب'), 's2')
    const region = screen.getByRole('region', { name: 'الحصص' })
    expect(region).not.toHaveTextContent('يوسف')
    expect(screen.getByRole('button', { name: /^الكل/ })).toHaveTextContent('٨') // omar: 4 Thursdays + 4 Saturdays in November
  })
})

describe('يومك باختصار', () => {
  it('sums up the day and ticks what is done by itself', async () => {
    const groups = [group({ id: 'am', studentIds: ['s1'], slots: [{ weekday: 5, time: '09:00' }], startDate: '2026-11-27' })]
    renderApp('/', { students: [yusuf], groups }, { now: NOW })
    const box = screen.getByRole('region', { name: 'يومك باختصار' })
    expect(box).toHaveTextContent('النهارده حصة واحدة')
    expect(within(box).getByRole('list', { name: 'اللي خلص النهارده: ١ من ٢' })).toHaveTextContent('سجّلت حضور الحصص (٠ من ١)')
    await userEvent.click(screen.getByRole('button', { name: 'يوسف: غاب' }))
    expect(within(box).getByRole('list', { name: 'اللي خلص النهارده: ٢ من ٢' })).toBeInTheDocument()
    expect(box).toHaveTextContent('خلصت كل حاجة النهارده')
  })
})
