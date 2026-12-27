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
  it('lists each student once for the period, with lessons and mistakes, and finds by name', async () => {
    renderApp('/mistakes?period=month', { students, sessions }, { now: NOW })
    const list = await screen.findByRole('list', { name: 'الطلاب' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('b')?.textContent)).toEqual(['يوسف', 'سارة', 'عمر'])
    expect(rows[0]).toHaveTextContent('حصتين')
    expect(rows[0]).toHaveTextContent('غلطتين')
    expect(rows[1]).toHaveTextContent('من غير غلط')
    expect(rows[2]).toHaveTextContent('غاب')
    await userEvent.type(screen.getByRole('searchbox', { name: 'دوّر باسم الطالب' }), 'سار')
    expect(within(screen.getByRole('list', { name: 'الطلاب' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('changes the period, and says when it has no lessons', async () => {
    renderApp('/mistakes?period=month', { students, sessions }, { now: NOW })
    await userEvent.click(await screen.findByRole('button', { name: 'النهارده' }))
    expect(screen.getByText('مفيش حصص متسجلة في الفترة دي.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'من يوم لـ يوم' }))
    await userEvent.clear(screen.getByLabelText('من يوم'))
    await userEvent.type(screen.getByLabelText('من يوم'), '2026-12-15')
    expect(within(screen.getByRole('list', { name: 'الطلاب' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('opens a student: lessons folded, a mistake opens the mushaf in its own lesson', async () => {
    renderApp('/mistakes?period=month&student=s1', { students, sessions }, { now: NOW })
    expect(await screen.findByRole('heading', { name: 'يوسف' })).toBeInTheDocument()
    expect(screen.getByText(/الشهر ده: حصتين، غلطتين/)).toBeInTheDocument()
    const day = screen.getByRole('region', { name: /السبت، ١٢ ديسمبر/ })
    expect(within(day).queryByRole('link')).not.toBeInTheDocument()
    await userEvent.click(within(day).getByRole('button'))
    expect(day).toHaveTextContent('محتاج مراجعة: سورة الإخلاص من آية ٢ لآية ٣')
    expect(day).toHaveTextContent('إدغام')
    expect(within(day).getByRole('link')).toHaveAttribute('href', '/mushaf?student=s1&session=s1_2026-12-12&s=112&a=1')
    // One group open at a time.
    const other = screen.getByRole('region', { name: /الثلاثاء، ١٥ ديسمبر/ })
    await userEvent.click(within(other).getByRole('button'))
    expect(within(screen.getByRole('region', { name: /السبت، ١٢ ديسمبر/ })).queryByRole('link')).not.toBeInTheDocument()
  })

  it('groups by surah, most mistakes first, and puts what keeps coming back on top', async () => {
    const again = lesson('s1', '2026-12-19', { mistakes: [{ s: 112, a: 1, w: 1, type: 'hifz' }] })
    renderApp('/mistakes?period=month&student=s1&by=surah', { students, sessions: [...sessions, again] }, { now: NOW })
    const groups = await screen.findAllByRole('region')
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['بتتكرر', 'سورة الإخلاص', 'سورة الناس'])
    expect(groups[0]).toHaveTextContent('كلمة واحدة')
    await userEvent.click(within(groups[0]).getByRole('button'))
    expect(groups[0]).toHaveTextContent('مرتين')
  })

  it('one lesson in the period: sends that lesson to the parent', async () => {
    const { repos } = renderApp('/mistakes?date=2026-12-12&student=s1', { students, sessions }, { now: NOW })
    await userEvent.click(await screen.findByRole('button', { name: 'ابعت رسالة الحصة لولي الأمر' }))
    const message = (screen.getByLabelText('نص الرسالة') as HTMLTextAreaElement).value
    expect(message).toContain('السبت، ١٢ ديسمبر')
    expect(message).toContain('سورة الإخلاص من آية ٢ لآية ٣ تحتاج مراجعة')
    expect(message).not.toContain('الناس')
    await userEvent.click(screen.getByRole('link', { name: 'إرسال الرسالة على واتساب' }))
    expect(repos.sessions.all().find((x) => x.id === 's1_2026-12-12')?.sent?.s1).toBeTruthy()
  })

  it('more lessons: one report for the period', async () => {
    renderApp('/mistakes?period=month&student=s1', { students, sessions }, { now: NOW })
    await userEvent.click(await screen.findByRole('button', { name: 'ابعت تقرير الفترة لولي الأمر' }))
    const text = (screen.getByLabelText('نص التقرير') as HTMLTextAreaElement).value
    expect(text).toContain('الحصص: حصتين')
    expect(text).toContain('إدغام')
    expect(text).toContain('سورة الإخلاص من آية ٢ لآية ٣')
    expect(screen.getByRole('link', { name: 'إرسال التقرير على واتساب' })).toHaveAttribute('href', expect.stringContaining('wa.me'))
  })
})
