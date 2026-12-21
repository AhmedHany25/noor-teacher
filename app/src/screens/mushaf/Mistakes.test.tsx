import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Session } from '../../domain/attendance'
import type { LessonNote } from '../../domain/notes'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'
import raw from '../../../public/quran.txt?raw'

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(raw))
})

const student = (id: string, name: string): Student => ({ id, name, academyId: null, status: 'active', createdAt: 1 })
const students = [student('s1', 'يوسف'), student('s2', 'سارة'), student('s3', 'عمر')]
const lesson = (sid: string, date: string, note: LessonNote = {}, status: 'p' | 'a' = 'p'): Session => ({
  id: `${sid}_${date}`,
  groupId: sid,
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { [sid]: { status, billable: true } },
  notes: { [sid]: note },
  updatedAt: 1,
})
const sessions = [
  lesson('s1', '2026-12-12', { mistakes: [{ s: 112, a: 1, w: 1, w2: 2, type: 'hifz', note: 'إدغام' }], reviewPassages: [{ s: 112, from: 2, to: 3 }] }),
  lesson('s2', '2026-12-12'),
  lesson('s3', '2026-12-12', {}, 'a'),
  lesson('s1', '2026-12-15', { mistakes: [{ s: 114, a: 1, w: 0, type: 'hifz' }] }),
]
const NOW = new Date(2026, 11, 21, 18, 0)

describe('Mistakes log', () => {
  it('lists every student of a day, then opens one with that day on their mushaf', async () => {
    renderApp('/mistakes?date=2026-12-12', { students, sessions }, { now: NOW })
    const day = await screen.findByRole('region', { name: 'أخطاء السبت، ١٢ ديسمبر' })
    const rows = within(day).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('b')?.textContent)).toEqual(['يوسف', 'سارة', 'عمر'])
    expect(rows[0]).toHaveTextContent('غلطة واحدة')
    expect(rows[0]).toHaveTextContent('سورة الإخلاص من آية ٢ لآية ٣')
    expect(rows[1]).toHaveTextContent('مفيش غلطات')
    expect(rows[2]).toHaveTextContent('غاب')

    await userEvent.click(within(rows[0]).getByRole('button'))
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(text.querySelectorAll('.is-marked')).toHaveLength(2)
    expect(text.querySelectorAll('.to-review')).toHaveLength(6)
    expect(screen.getByRole('region', { name: 'أخطاء السبت، ١٢ ديسمبر' })).toHaveTextContent('إدغام')

    // The day stays when moving to another student.
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'الطالب' }), 's2')
    expect(screen.getByLabelText('اليوم')).toHaveValue('2026-12-12')
    expect(screen.getByRole('region', { name: 'أخطاء السبت، ١٢ ديسمبر' })).toHaveTextContent('مفيش غلطات')
  })

  it("sends the chosen day's mistakes to the parent, whatever came after", async () => {
    const { repos } = renderApp('/mistakes?student=s1&date=2026-12-12', { students, sessions }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    await userEvent.click(screen.getByRole('button', { name: 'ابعت لولي الأمر' }))
    const message = (screen.getByLabelText('نص الرسالة') as HTMLTextAreaElement).value
    expect(message).toContain('السبت، ١٢ ديسمبر')
    expect(message).toContain('سورة الإخلاص من آية ٢ لآية ٣ تحتاج مراجعة')
    expect(message).not.toContain('الناس')
    await userEvent.click(screen.getByRole('link', { name: 'إرسال على واتساب' }))
    expect(repos.sessions.all().find((x) => x.id === 's1_2026-12-12')?.sent?.s1).toBeTruthy()
  })

  it('shows all days of a student, and says so when a day has no lesson', async () => {
    renderApp('/mistakes?student=s1', { students, sessions }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الناس' })
    expect(screen.queryByRole('button', { name: 'ابعت لولي الأمر' })).not.toBeInTheDocument()
    const days = screen.getByRole('group', { name: 'أيام فيها أخطاء' })
    await userEvent.click(within(days).getByRole('button', { name: /١٢ ديسمبر/ }))
    expect(await screen.findByRole('article', { name: 'نص سورة الإخلاص' })).toBeInTheDocument()
  })

  it('says when the student had no lesson that day', async () => {
    renderApp('/mistakes?student=s1&date=2026-12-13', { students, sessions }, { now: NOW })
    expect(await screen.findByText(/مفيش حصة متسجلة لـيوسف/)).toBeInTheDocument()
  })

  it('sends one report for the days chosen', async () => {
    renderApp('/mistakes?student=s1', { students, sessions }, { now: NOW })
    await userEvent.click(await screen.findByRole('button', { name: 'ابعت تقرير فترة لولي الأمر' }))
    const text = () => (screen.getByLabelText('نص التقرير') as HTMLTextAreaElement).value
    expect(text()).toContain('الحصص: حصة واحدة') // the last week: 15 December only
    await userEvent.click(screen.getByRole('button', { name: 'الشهر ده' }))
    expect(text()).toContain('الحصص: حصتين')
    expect(text()).toContain('إدغام')
    expect(text()).toContain('سورة الإخلاص من آية ٢ لآية ٣')
    expect(screen.getByRole('link', { name: 'إرسال على واتساب' })).toHaveAttribute('href', expect.stringContaining('wa.me'))
  })
})
