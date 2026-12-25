import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Group } from '../domain/schedule'
import type { LessonNote } from '../domain/notes'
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

const EVENING = new Date(2026, 10, 27, 17, 5)

describe('Today', () => {
  it("shows today's lessons as a short list that opens each lesson", () => {
    renderApp('/', seed, { now: NOW })
    const items = within(screen.getByRole('list', { name: 'حصص اليوم' })).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(within(items[0]).getByRole('link', { name: 'يوسف' })).toHaveAttribute('href', '/lessons/fri/2026-11-27')
  })

  it('shows حضر / غاب / اعتذر only once the lesson time has come', () => {
    renderApp('/', seed, { now: NOW })
    expect(screen.queryByRole('button', { name: 'يوسف: غاب' })).not.toBeInTheDocument()
  })

  it('saves attendance with one tap and moves the lesson to «خلصوا النهارده»', async () => {
    const { repos } = renderApp('/', seed, { now: EVENING })
    await userEvent.click(screen.getByRole('button', { name: 'يوسف: غاب' }))
    expect(repos.sessions.all()).toMatchObject([{ id: 'fri_2026-11-27', attendance: { s1: { status: 'a' } } }])
    expect(within(screen.getByRole('list', { name: 'حصص اليوم' })).queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByRole('list', { name: 'اللي خلص النهارده', hidden: true })).toHaveTextContent('يوسف')
  })

  it('opening the lesson link from the next-lesson card marks the student present', () => {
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

describe('Today next lesson and what needs the teacher', () => {
  it('shows the next lesson in the green card, with how long until it and the lesson button', () => {
    renderApp('/', seed, { now: NOW })
    const hero = screen.getByRole('region', { name: 'الحصة الجاية: يوسف' })
    expect(hero).toHaveTextContent('٥:٠٠ م')
    expect(hero).toHaveTextContent('بعد ٥ ساعات')
    expect(within(hero).getByRole('link', { name: 'ادخل الحصة' })).toHaveAttribute('href', '/lessons/fri/2026-11-27')
  })

  it('counts the lessons left and lists earlier days still missing attendance', () => {
    const groups = [
      group({ id: 'am', studentIds: ['s1'], slots: [{ weekday: 5, time: '09:00' }] }),
      group({ id: 'pm', studentIds: ['s2'], slots: [{ weekday: 4, time: '17:00' }, { weekday: 5, time: '17:00' }] }),
    ]
    renderApp('/', { students: [yusuf, omar], groups }, { now: NOW })
    const brief = screen.getByRole('region', { name: 'النهارده باختصار' })
    expect(brief).toHaveTextContent('حصتين، ساعة، من ٩:٠٠ ص لـ ٥:٠٠ م')
    expect(brief).toHaveTextContent('لسه مابدأتش')
    // Where the day is now, and the free time until the next lesson, between the two lessons.
    expect(screen.getByText(/^دلوقتي .*، اللي جاي بعد/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'محتاج منك' })).getByRole('link', { name: /فاتت من غير تسجيل/ })).toHaveAttribute(
      'href',
      '/schedule?panel=missed',
    )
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

describe('Today keeps the lesson on now in the card', () => {
  const present = (notes?: Record<string, LessonNote>) => ({
    id: 'fri_2026-11-27',
    groupId: 'fri',
    date: '2026-11-27',
    time: '17:00',
    kind: 'regular' as const,
    attendance: { s1: { status: 'p' as const, billable: true } },
    ...(notes ? { notes } : {}),
    updatedAt: 1,
  })

  it('a few minutes after its time, a lesson started late is still the lesson on now', () => {
    renderApp('/', { ...seed, sessions: [present()] }, { now: new Date(2026, 10, 27, 17, 35) })
    expect(screen.getByRole('region', { name: 'الحصة دلوقتي: يوسف' })).toHaveTextContent('وقتها خلص ٥:٣٠ م')
  })

  it('leaves the card once what is asked next is written', () => {
    renderApp('/', { ...seed, sessions: [present({ s1: { homework: 'النبأ ١–١٠' } })] }, { now: new Date(2026, 10, 27, 17, 35) })
    expect(screen.queryByRole('region', { name: 'الحصة دلوقتي: يوسف' })).not.toBeInTheDocument()
  })

  it('long after its time, a lesson not recorded stays in front instead of «خلصت حصص النهارده»', () => {
    renderApp('/', seed, { now: new Date(2026, 10, 27, 22, 0) })
    expect(screen.getByRole('region', { name: 'لسه ما اتسجلتش: يوسف' })).toHaveTextContent('وقتها عدّى، ولسه ما اتسجلتش')
    expect(screen.queryByText('خلصت حصص النهارده')).not.toBeInTheDocument()
  })
})
