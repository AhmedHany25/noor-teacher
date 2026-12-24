import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Session } from '../../domain/attendance'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const yusuf: Student = { id: 's1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1, guardianPhone: '01012345678', rate: 100, ledgerFresh: '2026-01-01' }
const omar: Student = { id: 's2', name: 'عمر', academyId: null, status: 'active', createdAt: 1 }

const group: Group = {
  id: 'g1',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '09:00' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}

const ses = (date: string, status: 'p' | 'a', notes?: Session['notes']): Session => ({
  id: `g1_${date}`,
  groupId: 'g1',
  date,
  time: '09:00',
  kind: 'regular',
  attendance: { s1: { status, billable: true } },
  notes,
  updatedAt: 1,
})

const sessions = [
  ses('2026-11-06', 'p', { s1: { memorized: { from: { s: 78, a: 1 }, to: { s: 78, a: 10 } }, rating: 'good', mistakes: [{ s: 78, a: 7, type: 'hifz' }] } }),
  ses('2026-11-13', 'a'),
  ses('2026-11-20', 'p', { s1: { memorized: { from: { s: 78, a: 11 }, to: { s: 78, a: 20 } }, homework: 'حفظ النبأ ٢١–٣٠', mistakes: [{ s: 78, a: 7, type: 'hifz' }] } }),
]

const NOW = new Date(2026, 10, 27, 12, 0)
const seed = { students: [yusuf, omar], groups: [group], sessions }

describe('Student file', () => {
  it('opens from the list: the next lesson with its work, money in a line, and the month of lessons', async () => {
    renderApp('/students', seed, { now: NOW })
    await userEvent.click(screen.getByRole('link', { name: /^يوسف/ }))
    expect(screen.getByRole('heading', { level: 1, name: 'يوسف' })).toBeInTheDocument()

    const next = screen.getByRole('region', { name: 'الحصة الجاية' })
    // Friday 27 November at 9:00, three hours ago and not recorded: the next one is next Friday.
    expect(next).toHaveTextContent('الحصة الجاية: الجمعة ٩:٠٠ ص')
    expect(within(next).getByRole('region', { name: /^المطلوب من/ })).toHaveTextContent('حفظ النبأ ٢١–٣٠')
    expect(within(next).getByRole('link', { name: 'ادخل الحصة' })).toHaveAttribute('href', '/lessons/g1/2026-12-04')
    expect(screen.getByRole('link', { name: /^الحساب: شهره الماشي: ٣ من ٤ حصص/ })).toHaveAttribute('href', '/academies')

    // This morning's lesson passed with nothing recorded: listed on top, and recorded from there.
    const missed = screen.getByRole('region', { name: 'ناقص تسجيل' })
    expect(missed).toHaveTextContent('ناقص تسجيل: حصة واحدة')
    expect(within(missed).getByRole('link', { name: /٢٧ نوفمبر/ })).toHaveAttribute('href', '/lessons/g1/2026-11-27')
    await userEvent.click(within(within(missed).getByRole('group', { name: /^حضور/ })).getByRole('button', { name: 'حضر' }))
    expect(screen.queryByRole('region', { name: 'ناقص تسجيل' })).not.toBeInTheDocument()

    const month = screen.getByRole('region', { name: 'حصص يوسف' })
    expect(month).toHaveTextContent('٤ حصص في الشهر، حضر منهم ٣')
    expect(within(month).getByRole('img', { name: 'حضر ٣، غاب ١' })).toBeInTheDocument()
    const rows = within(within(month).getByRole('list', { name: 'الحصص' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('الجمعة، ٢٧ نوفمبر')
    expect(rows[1]).toHaveTextContent('الجمعة، ٢٠ نوفمبر')
    expect(rows[1]).toHaveTextContent('غلطة واحدة')
    expect(within(rows[1]).getByRole('link')).toHaveAttribute('href', '/lessons/g1/2026-11-20')
    expect(rows[2]).toHaveTextContent('غاب')

    // Only the absences, then only حضر, then all again.
    const show = within(month).getByRole('group', { name: 'اعرض' })
    expect(show).toHaveTextContent('الكل ٤')
    await userEvent.click(within(show).getByRole('radio', { name: 'غاب ١' }))
    expect(within(within(month).getByRole('list', { name: 'الحصص' })).getAllByRole('listitem').map((r) => r.textContent)).toEqual([expect.stringContaining('١٣ نوفمبر')])
    await userEvent.click(within(show).getByRole('radio', { name: 'حضر ٣' }))
    expect(within(within(month).getByRole('list', { name: 'الحصص' })).getAllByRole('listitem')).toHaveLength(3)
    await userEvent.click(within(show).getByRole('radio', { name: 'اعتذر ٠' }))
    expect(month).toHaveTextContent('مفيش حصص «اعتذر» في الشهر ده.')
    await userEvent.click(within(show).getByRole('radio', { name: 'الكل ٤' }))

    // An earlier month: nothing recorded.
    await userEvent.click(within(month).getByRole('button', { name: 'الشهر السابق' }))
    expect(month).toHaveTextContent('أكتوبر')
    expect(month).toHaveTextContent('مفيش حصص في الشهر ده.')
  })

  it('progress: the level, the map surah by surah, and a suggestion added to the next lesson', async () => {
    const mistakes = [1, 2, 3].map((a) => ({ s: 78, a, type: 'hifz' as const }))
    const known = ses('2026-11-23', 'p', { s1: { reviewed: { from: { s: 78, a: 1 }, to: { s: 78, a: 40 } }, mistakes } })
    const { repos } = renderApp('/students/s1?tab=progress', { ...seed, sessions: [...sessions, known] }, { now: NOW })
    expect(screen.getByRole('meter', { name: /جيد/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'النبأ: محتاج مراجعة' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'عبس: لسه' })).toBeInTheDocument()

    const sug = screen.getByRole('list', { name: 'اقتراحات للحصة الجاية' })
    expect(sug).toHaveTextContent('النبأ')
    expect(sug).toHaveTextContent('تتحط في الماضي القريب')
    await userEvent.click(within(sug).getByRole('button', { name: 'ضيف النبأ للحصة الجاية' }))
    expect(repos.students.all().find((x) => x.id === 's1')?.task).toMatchObject({ date: '2026-12-04', text: 'حفظ النبأ ٢١–٣٠', recite: { from: { s: 78, a: 1 }, to: { s: 78, a: 40 } } })
    expect(within(sug).getByRole('button', { name: 'النبأ اتضافت' })).toBeDisabled()

    // A surah known from before the lessons is marked by hand.
    await userEvent.click(screen.getByRole('button', { name: 'عبس: لسه' }))
    await userEvent.click(screen.getByRole('button', { name: 'علّمها محفوظة من قبل' }))
    expect(repos.students.all().find((x) => x.id === 's1')?.memorizedSurahs).toEqual([80])
    expect(screen.getByRole('button', { name: 'عبس: محفوظة' })).toBeInTheDocument()

    // Another juz can be shown.
    await userEvent.click(screen.getByRole('button', { name: 'جزء ٢٩' }))
    expect(screen.getByRole('button', { name: 'الملك: لسه' })).toBeInTheDocument()
  })

  it('edits the student from the file', async () => {
    const { repos } = renderApp('/students/s1?tab=info', seed, { now: NOW })
    await userEvent.click(screen.getByRole('link', { name: 'تعديل البيانات' }))
    const name = screen.getByLabelText('الاسم')
    await userEvent.clear(name)
    await userEvent.type(name, 'يوسف محمود')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.students.all().find((s) => s.id === 's1')?.name).toBe('يوسف محمود')
    expect(screen.getByRole('heading', { level: 1, name: 'يوسف محمود' })).toBeInTheDocument()
  })
})
