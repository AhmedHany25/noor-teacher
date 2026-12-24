import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Session } from '../domain/attendance'
import type { LessonNote } from '../domain/notes'
import type { Group } from '../domain/schedule'
import type { Student } from '../domain/student'
import { renderApp } from '../test/renderApp'
import { pickSurah } from '../test/pickSurah'
import raw from '../../public/quran.txt?raw'

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(raw))
})

const yusuf: Student = { id: 's1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1, meetingLink: 'https://zoom.us/j/1' }
const group: Group = {
  id: 'g',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '17:00' }],
  durationMin: 45,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}
const lesson = (date: string, note: LessonNote = {}): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { s1: { status: 'p', billable: true } },
  notes: { s1: note },
  updatedAt: 1,
})
const NOW = new Date(2026, 10, 27, 17, 5)
const next = { memorize: { from: { s: 78, a: 11 }, to: { s: 78, a: 20 } }, recite: { from: { s: 78, a: 1 }, to: { s: 78, a: 10 } } }
const box = () => screen.findByRole('region', { name: 'المطلوب من يوسف' })

describe('What is asked of the student', () => {
  it("shows on today's lesson, and stays in sight after the lesson link is opened", async () => {
    renderApp('/', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-20', { next })] }, { now: NOW })
    expect(within(await box()).getByRole('link', { name: 'الجديد النبأ ١١–٢٠' })).toHaveAttribute('href', '/mushaf?student=s1&s=78&a=11&to=20')
    await userEvent.click(screen.getByRole('link', { name: 'رابط حلقة يوسف' }))
    const now = screen.getByRole('region', { name: 'الحصة دلوقتي: يوسف' })
    expect(within(now).getByRole('link', { name: 'الماضي القريب النبأ ١–١٠' })).toBeInTheDocument()
  })

  it('is written by hand from today, without touching attendance', async () => {
    const { repos } = renderApp('/', { students: [yusuf], groups: [group], sessions: [] }, { now: NOW })
    await userEvent.click(within(await box()).getByRole('button', { name: 'اكتب المطلوب من يوسف' }))
    const rec = within(await box()).getByRole('group', { name: 'الماضي القريب' })
    await pickSurah(rec, 'السورة', 112)
    await userEvent.click(within(await box()).getByRole('button', { name: 'حفظ المطلوب' }))
    expect(within(await box()).getByRole('alert')).toHaveTextContent('السورة كلها')
    await userEvent.click(within(rec).getByRole('button', { name: 'السورة كلها' }))
    await userEvent.click(within(await box()).getByRole('button', { name: 'حفظ المطلوب' }))
    expect(repos.students.all()[0].task).toEqual({ date: '2026-11-27', recite: { from: { s: 112, a: 1 }, to: { s: 112, a: 4 } } })
    expect(repos.sessions.all()).toHaveLength(0)
    expect(within(await box()).getByRole('link', { name: 'الماضي القريب الإخلاص كاملة' })).toBeInTheDocument()
  })

  it('opens its place in the mushaf, where the next lesson is asked for too', async () => {
    const { repos } = renderApp(
      '/mushaf?student=s1',
      { students: [yusuf], groups: [group], sessions: [lesson('2026-11-20', { next }), lesson('2026-11-27', { rating: 'good' })] },
      { now: NOW },
    )
    await userEvent.click(within(await box()).getByRole('button', { name: 'الجديد النبأ ١١–٢٠' }))
    expect(await screen.findByRole('article', { name: 'نص سورة النبأ' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'اكتب المطلوب' }))
    await userEvent.type(screen.getByLabelText('حاجة تانية مطلوبة'), 'التجويد')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ المطلوب' }))
    expect(repos.sessions.all().find((x) => x.date === '2026-11-27')?.notes?.s1).toEqual({ rating: 'good', homework: 'التجويد' })
    // Today's own stays as it was.
    expect(within(await box()).getByRole('button', { name: 'الجديد النبأ ١١–٢٠' })).toBeInTheDocument()
  })
})
