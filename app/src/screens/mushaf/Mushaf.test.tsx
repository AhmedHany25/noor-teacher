import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Session } from '../../domain/attendance'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'
import raw from '../../../public/quran.txt?raw'

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(raw))
})

const yusuf: Student = { id: 's1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
const group: Group = {
  id: 'g',
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '17:00' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}
const lesson = (date: string, over: Partial<Session> = {}): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { s1: { status: 'p', billable: true } },
  updatedAt: 1,
  ...over,
})
const NOW = new Date(2026, 10, 27, 18, 0)

describe('Mushaf', () => {
  it('records a mistake with one tap using the chosen kind, and removes it with a second tap', async () => {
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112&a=1&to=4', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(within(text).getAllByRole('button')).toHaveLength(15) // al-Ikhlas: 4 + 2 + 4 + 5 words
    await userEvent.click(within(text).getAllByRole('button')[2])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 1, w: 2, type: 'hifz' }])

    expect(screen.queryByRole('radio', { name: 'تجويد' })).not.toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('article')).getAllByRole('button')[5])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toHaveLength(2)
    expect(screen.getByRole('group', { name: 'غلطات الحصة' })).toHaveTextContent('غلطات حصة النهارده: ٢')

    await userEvent.click(within(screen.getByRole('article')).getAllByRole('button')[2])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 2, w: 1, type: 'hifz' }])
  })

  it('shows the surah mistakes from earlier lessons, marks a whole surah to review and keeps the right reading', async () => {
    const old = lesson('2026-11-20', { notes: { s1: { mistakes: [{ s: 112, a: 3, w: 1, type: 'tajweed', note: 'قلقلة' }] } } })
    const today = lesson('2026-11-27', { notes: { s1: { mistakes: [{ s: 112, a: 1, w: 2, type: 'pronunciation' }] } } })
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [old, today] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    const log = screen.getByRole('region', { name: 'سجل الأخطاء' })
    expect(within(log).getByRole('tab', { name: 'السورة دي قبل كده (١)' })).toHaveAttribute('aria-selected', 'true')
    expect(log).toHaveTextContent('آية ٣')
    expect(log).toHaveTextContent('ملاحظة: قلقلة')

    await userEvent.click(screen.getByRole('button', { name: /سورة الإخلاص كلها تحتاج مراجعة/ }))
    expect(repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1?.reviewSurahs).toEqual([112])

    await userEvent.click(within(log).getByRole('tab', { name: 'الحصة دي (١)' }))
    const fix = within(log).getByRole('textbox', { name: /^ملاحظة على/ })
    await userEvent.click(fix)
    await userEvent.click(within(log).getByRole('button', { name: 'قلقلة' }))
    expect(repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1).toMatchObject({ mistakes: [{ s: 112, a: 1, w: 2, note: 'قلقلة' }], reviewSurahs: [112] })
    await userEvent.clear(fix)
    await userEvent.type(fix, 'بالضم')
    fix.blur()
    expect(repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1?.mistakes?.[0].note).toBe('بالضم')
  })

  it('keeps a red line under an old mistake until the teacher clears it', async () => {
    const old = lesson('2026-11-20', { notes: { s1: { mistakes: [{ s: 112, a: 1, w: 2, type: 'hifz' }] } } })
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [old, lesson('2026-11-27')] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(within(text).getAllByRole('button')[2]).toHaveClass('w-c1')
    expect(screen.queryByRole('radio', { name: '✓ اتصلحت' })).not.toBeInTheDocument()
    // First tap: a mistake again today. Second tap: taken off, and the old red line with it.
    await userEvent.click(within(text).getAllByRole('button')[2])
    expect(repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1?.mistakes).toHaveLength(1)
    await userEvent.click(within(screen.getByRole('article')).getAllByRole('button')[2])
    expect(repos.students.all()[0].clearedWords).toEqual({ '112:1:2': '2026-11-27' })
    expect(within(screen.getByRole('article')).getAllByRole('button')[2]).not.toHaveClass('w-c1')
    expect(repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1?.mistakes).toBeUndefined()
  })

  it("marks straight away during today's lesson, recording the student present", async () => {
    const { repos } = renderApp('/mushaf?student=s1&s=112', { students: [yusuf], groups: [group] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    await userEvent.click(within(text).getAllByRole('button')[0])
    expect(repos.sessions.all()[0]).toMatchObject({
      id: 'g_2026-11-27',
      attendance: { s1: { status: 'p' } },
      notes: { s1: { mistakes: [{ s: 112, a: 1, w: 0, type: 'hifz' }] } },
    })
    expect(screen.getByRole('status')).toHaveTextContent('اتسجل حضور يوسف')
  })

  it('without a lesson today, marks in the last lesson the student attended', async () => {
    const { repos } = renderApp(
      '/mushaf?student=s1&s=112',
      { students: [yusuf], groups: [{ ...group, slots: [{ weekday: 1, time: '17:00' }] }], sessions: [lesson('2026-11-23')] },
      { now: NOW },
    )
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(screen.getByRole('group', { name: 'غلطات الحصة' })).toHaveTextContent('غلطات حصة الاثنين، ٢٣ نوفمبر')
    await userEvent.click(within(text).getAllByRole('button')[1])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 1, w: 1, type: 'hifz' }])
  })

  it('turns pages through a long surah and on to the next one', async () => {
    renderApp('/mushaf?s=2', { students: [yusuf], groups: [group] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة البقرة' })
    expect(screen.getByText(/^صفحة ١ من/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /التالية/ }))
    expect(screen.getByText(/^صفحة ٢ من/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /السابقة/ }))
    await userEvent.click(screen.getByRole('button', { name: /السورة السابقة/ }))
    expect(await screen.findByRole('article', { name: 'نص سورة الفاتحة' })).toBeInTheDocument()
  })

  it('colours a word by the note picked for its mistake, and gathers the notes for the surah', async () => {
    const today = lesson('2026-11-27', { notes: { s1: { mistakes: [{ s: 112, a: 1, w: 2, type: 'hifz' }] } } })
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [today] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(screen.queryByRole('radio', { name: 'غنة' })).not.toBeInTheDocument()
    expect(screen.getByRole('article').querySelectorAll('.mk-rule')).toHaveLength(0)

    const log = screen.getByRole('region', { name: 'سجل الأخطاء' })
    await userEvent.click(within(log).getByRole('tab', { name: 'الحصة دي (١)' }))
    await userEvent.click(within(log).getByRole('textbox', { name: /^ملاحظة على/ }))
    await userEvent.click(within(log).getByRole('button', { name: 'غنة بمقدار حركتين' }))
    expect(screen.getByRole('article').querySelectorAll('.mk-rule')).toHaveLength(1)
    const focus = screen.getByRole('region', { name: 'تنبيهات يوسف في سورة الإخلاص' })
    expect(focus).toHaveTextContent('لما تراجع سورة الإخلاص ركّز على')
    expect(focus).toHaveTextContent('غنة بمقدار حركتين (١)')

    // A note of the teacher's own, saved with a colour on the spot.
    const fix = within(log).getByRole('textbox', { name: /^ملاحظة على/ })
    await userEvent.clear(fix)
    await userEvent.type(fix, 'الوقف هنا')
    await userEvent.click(within(log).getByRole('group', { name: 'احفظها ملاحظة جاهزة بلون' }).querySelector('button')!)
    expect(repos.profileNow().noteKinds).toEqual([{ text: 'الوقف هنا', color: '#1f9d55' }])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes?.[0].note).toBe('الوقف هنا')
    expect(screen.getByRole('region', { name: 'تنبيهات يوسف في سورة الإخلاص' })).toHaveTextContent('الوقف هنا (١)')
  })

  it('long press on a word shows the ready notes and marks it with one', async () => {
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const word = within(text).getAllByRole('button')[2]
    fireEvent.pointerDown(word, { clientX: 10, clientY: 10 })
    act(() => vi.advanceTimersByTime(500))
    fireEvent.pointerUp(word)
    fireEvent.click(word) // the click after a long press does nothing
    vi.useRealTimers()
    const box = screen.getByRole('dialog', { name: 'ملاحظة الكلمة' })
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toBeUndefined()
    await userEvent.click(within(box).getByRole('button', { name: 'إدغام' }))
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 1, w: 2, type: 'hifz', note: 'إدغام' }])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('article').querySelectorAll('.mk-rule')).toHaveLength(1)
  })

  it('marks a word as a repeated mistake from its menu, and takes the mark off again', async () => {
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    const open = () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const word = within(text).getAllByRole('button')[2]
      fireEvent.pointerDown(word, { clientX: 10, clientY: 10 })
      act(() => vi.advanceTimersByTime(500))
      fireEvent.pointerUp(word)
      fireEvent.click(word)
      vi.useRealTimers()
      return screen.getByRole('dialog', { name: 'ملاحظة الكلمة' })
    }
    await userEvent.click(within(open()).getByRole('button', { name: '⚠️⚠️ غلطة متكررة' }))
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 1, w: 2, type: 'hifz', repeated: true }])
    expect(text.querySelectorAll('.is-repeated')).toHaveLength(1)
    const box = open()
    expect(within(box).getByRole('button', { pressed: true })).toHaveTextContent('غلطة متكررة')
    await userEvent.click(within(box).getByRole('button', { pressed: true }))
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 112, a: 1, w: 2, type: 'hifz' }])
  })

  it('opens on the lesson passage and dims the rest', async () => {
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    const field = screen.getByRole('group', { name: 'مقطع الحصة' })
    await userEvent.type(within(field).getByRole('spinbutton', { name: 'من آية' }), '2')
    await userEvent.type(within(field).getByRole('spinbutton', { name: 'إلى آية' }), '3')
    await userEvent.click(within(field).getByRole('button', { name: 'حدّد' }))
    expect(repos.sessions.all()[0].notes?.s1?.passage).toEqual({ s: 112, from: 2, to: 3 })
    const text = screen.getByRole('article', { name: 'نص سورة الإخلاص' })
    expect(text.querySelectorAll('.out-range')).toHaveLength(9) // ayahs 1 and 4: 4 + 5 words
    expect(text.querySelectorAll('.in-range')).toHaveLength(6)
  })

  it('opens straight on a saved passage, even in another surah', async () => {
    const today = lesson('2026-11-27', { notes: { s1: { passage: { s: 112, from: 1, to: 2 } } } })
    renderApp('/mushaf?session=g_2026-11-27&student=s1', { students: [yusuf], groups: [group], sessions: [today] }, { now: NOW })
    expect(await screen.findByRole('article', { name: 'نص سورة الإخلاص' })).toBeInTheDocument()
  })

  it('recitation mode shows the mushaf alone, and comes back', async () => {
    renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    await userEvent.click(screen.getByRole('button', { name: 'سمّع لـيوسف' }))
    expect(document.body).toHaveClass('mushaf-focus')
    expect(screen.queryByRole('region', { name: 'سجل الأخطاء' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'روح لمكان في المصحف' })).not.toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('article')).getAllByRole('button')[0])
    expect(screen.getByText(/غلطات: ١/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'خروج من التسميع' }))
    expect(document.body).not.toHaveClass('mushaf-focus')
    expect(screen.getByRole('textbox', { name: 'روح لمكان في المصحف' })).toBeInTheDocument()
  })

  it("keeps the colours of earlier lessons in the student's mushaf", async () => {
    const before = lesson('2026-11-20', { notes: { s1: { mistakes: [{ s: 112, a: 2, w: 0, type: 'hifz', note: 'قلقلة' }] } } })
    renderApp('/mushaf?student=s1&s=112', { students: [yusuf], groups: [group], sessions: [before] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(text.querySelectorAll('.w-rule')).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'تنبيهات يوسف في سورة الإخلاص' })).toHaveTextContent('قلقلة (١)')
  })

  it("colours the student's earlier word mistakes", async () => {
    const before = lesson('2026-11-20', { notes: { s1: { mistakes: [{ s: 112, a: 2, w: 0, type: 'hifz' }] } } })
    renderApp('/mushaf?student=s1&s=112', { students: [yusuf], groups: [group], sessions: [before] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(text.querySelectorAll('.w-c1')).toHaveLength(1)
  })

  it('shows how many earlier lessons a word was wrong in, from the second time', async () => {
    const m = { notes: { s1: { mistakes: [{ s: 112, a: 2, w: 0, type: 'hifz' as const }] } } }
    const sessions = [lesson('2026-11-13', m), lesson('2026-11-20', m), lesson('2026-11-23', { notes: { s1: { mistakes: [{ s: 112, a: 1, w: 0, type: 'hifz' as const }] } } }), lesson('2026-11-27')]
    renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    const twice = text.querySelector('.w-c3')!
    expect(twice).toHaveAttribute('data-times', '٢')
    expect(twice).toHaveAccessibleName(/غلط فيها قبل كده مرتين/)
    expect(text.querySelector('.w-c1')).not.toHaveAttribute('data-times')
    expect(screen.getByText(/غلط فيها قبل كده، والرقم عدد المرات/)).toBeInTheDocument()
  })

  it('two words read together are one mistake: asked after marking both, and from the long-press menu', async () => {
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    const words = () => within(text).getAllByRole('button')
    const saved = () => repos.sessions.all()[0].notes?.s1?.mistakes
    await userEvent.click(words()[1])
    expect(screen.queryByRole('group', { name: 'غلطة واحدة ولا اتنين' })).not.toBeInTheDocument()
    await userEvent.click(words()[2])
    expect(saved()).toHaveLength(2)
    await userEvent.click(within(screen.getByRole('group', { name: 'غلطة واحدة ولا اتنين' })).getByRole('button', { name: 'أيوه، واحدة' }))
    expect(saved()).toEqual([{ s: 112, a: 1, w: 1, w2: 2, type: 'hifz' }])
    expect(screen.getByRole('group', { name: 'غلطات الحصة' })).toHaveTextContent('غلطات حصة النهارده: ١')
    expect(within(text).getAllByRole('button', { pressed: true })).toHaveLength(2)
    // A tap on either word takes the one mistake off.
    await userEvent.click(words()[2])
    expect(saved()).toBeUndefined()

    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.pointerDown(words()[0], { clientX: 10, clientY: 10 })
    act(() => vi.advanceTimersByTime(500))
    fireEvent.pointerUp(words()[0])
    fireEvent.click(words()[0])
    vi.useRealTimers()
    const box = screen.getByRole('dialog', { name: 'ملاحظة الكلمة' })
    expect(within(box).queryByRole('button', { name: /اللي قبلها/ })).not.toBeInTheDocument()
    await userEvent.click(within(box).getByRole('button', { name: /ضمّ اللي بعدها/ }))
    await userEvent.click(within(box).getByRole('button', { name: 'إدغام' }))
    expect(saved()).toEqual([{ s: 112, a: 1, w: 0, w2: 1, type: 'hifz', note: 'إدغام' }])
  })

  it('marks a part of the surah to review, which replaces the whole surah', async () => {
    const today = lesson('2026-11-27', { notes: { s1: { rating: 'good', reviewSurahs: [112] } } })
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112', { students: [yusuf], groups: [group], sessions: [today] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    await userEvent.type(screen.getByRole('spinbutton', { name: 'مراجعة من آية' }), '2')
    await userEvent.type(screen.getByRole('spinbutton', { name: 'مراجعة لآية' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'ضيف المقطع' }))
    expect(repos.sessions.all()[0].notes?.s1).toEqual({ rating: 'good', reviewPassages: [{ s: 112, from: 2, to: 3 }] })
    expect(text.querySelectorAll('.to-review')).toHaveLength(6)
    await userEvent.click(screen.getByRole('button', { name: /^شيل سورة الإخلاص/ }))
    expect(repos.sessions.all()[0].notes?.s1).toEqual({ rating: 'good' })
  })

  it('is read-only without a student', async () => {
    renderApp('/mushaf?s=112', { students: [yusuf], groups: [group] }, { now: NOW })
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(within(text).queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText(/اختار طالب من فوق عشان تشوف غلطاته وتسمّعله/)).toBeInTheDocument()
  })

  it('shows what the last lesson left to review, ticks it off or carries it on', async () => {
    const p = { s: 112, from: 2, to: 3 }
    const old = lesson('2026-11-20', { notes: { s1: { reviewPassages: [p], reviewSurahs: [114] } } })
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=1', { students: [yusuf], groups: [group], sessions: [old, lesson('2026-11-27')] }, { now: NOW })
    const note = () => repos.sessions.all().find((x) => x.id === 'g_2026-11-27')?.notes?.s1
    const due = await screen.findByRole('region', { name: 'مطلوب مراجعته من قبل كده' })
    await userEvent.click(within(due).getByRole('button', { name: /^سورة الإخلاص من آية ٢ لآية ٣/ }))
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص' })
    expect(text.querySelectorAll('.to-review')).toHaveLength(6)

    await userEvent.click(within(due).getByRole('button', { name: /^لسه: سورة الإخلاص/ }))
    expect(note()?.reviewPassages).toEqual([p])
    await userEvent.click(within(due).getByRole('button', { name: /^راجعها: سورة الإخلاص/ }))
    expect(note()).toEqual({ reviewDone: ['112:2-3'] })
    expect(screen.getByRole('article').querySelectorAll('.to-review')).toHaveLength(0)
    await userEvent.click(within(due).getByRole('button', { name: /^راجعها: سورة الناس/ }))
    expect(note()?.reviewDone).toEqual(['112:2-3', '114'])
  })

  it('turns the pages of the Madinah mushaf, with several surahs on one page', async () => {
    localStorage.removeItem('noor-mushaf')
    const { repos } = renderApp('/mushaf?session=g_2026-11-27&student=s1&s=113', { students: [yusuf], groups: [group], sessions: [lesson('2026-11-27')] }, { now: NOW })
    await screen.findByRole('article', { name: 'نص سورة الفلق' })
    await userEvent.click(screen.getByRole('button', { name: 'خيارات المصحف' }))
    await userEvent.click(screen.getByRole('button', { name: 'صفحات مصحف المدينة' }))
    const text = await screen.findByRole('article', { name: 'نص سورة الإخلاص، الفلق، الناس' })
    expect(screen.getByLabelText('رقم صفحة المصحف')).toHaveValue(604)
    expect(screen.getByRole('button', { name: 'التالية' })).toBeDisabled()
    // A tap goes to the word's own surah.
    await userEvent.click(within(text).getAllByRole('button')[15])
    expect(repos.sessions.all()[0].notes?.s1?.mistakes).toEqual([{ s: 113, a: 1, w: 0, type: 'hifz' }])

    const n = screen.getByLabelText('رقم صفحة المصحف')
    await userEvent.clear(n)
    await userEvent.type(n, '528{Enter}')
    expect(await screen.findByRole('article', { name: 'نص سورة النجم، القمر' })).toBeInTheDocument()
    localStorage.removeItem('noor-mushaf')
  })
})

describe('Reciting what was asked, in order', () => {
  it('«خلص» opens the next passage, and after the last goes back to the lesson', async () => {
    const asked = lesson('2026-11-20', {
      notes: { s1: { next: { memorize: { from: { s: 112, a: 1 }, to: { s: 112, a: 4 } }, far: { from: { s: 113, a: 1 }, to: { s: 113, a: 5 } }, more: { far: [{ from: { s: 114, a: 1 }, to: { s: 114, a: 6 } }] } } } },
    })
    renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112&a=1&to=4&q=0', { students: [yusuf], groups: [group], sessions: [asked, lesson('2026-11-27')] }, { now: NOW })
    const bar = await screen.findByRole('region', { name: 'التسميع بالترتيب' })
    expect(bar).toHaveTextContent('١ من ٣: الجديد')
    await userEvent.click(within(bar).getByRole('button', { name: 'خلص، افتح الماضي البعيد' }))
    expect(await screen.findByRole('article', { name: 'نص سورة الفلق' })).toBeInTheDocument()
    const bar2 = screen.getByRole('region', { name: 'التسميع بالترتيب' })
    expect(bar2).toHaveTextContent('٢ من ٣: الماضي البعيد')
    await userEvent.click(within(bar2).getByRole('button', { name: 'خلص، افتح اللي بعده' }))
    await userEvent.click(within(screen.getByRole('region', { name: 'التسميع بالترتيب' })).getByRole('button', { name: 'خلص، ارجع للحصة' }))
    expect(screen.queryByRole('region', { name: 'التسميع بالترتيب' })).not.toBeInTheDocument()
  })
  it('opened from the lesson, shows the mushaf alone with the passages on top', async () => {
    const asked = lesson('2026-11-20', { notes: { s1: { next: { memorize: { from: { s: 112, a: 1 }, to: { s: 112, a: 4 } }, far: { from: { s: 113, a: 1 }, to: { s: 113, a: 5 } } } } } })
    renderApp('/mushaf?session=g_2026-11-27&student=s1&s=112&a=1&to=4&q=0', { students: [yusuf], groups: [group], sessions: [asked, lesson('2026-11-27')] }, { now: NOW })
    const parts = await screen.findByRole('navigation', { name: 'مقاطع التسميع' })
    expect(within(parts).getAllByRole('button')).toHaveLength(2)
    expect(screen.getByText('تسميع يوسف')).toBeInTheDocument()
    // The student picker, the search and the side panels are not in the way.
    expect(screen.queryByRole('combobox', { name: 'الطالب' })).not.toBeInTheDocument()
    expect(screen.queryByRole('search')).not.toBeInTheDocument()
    await userEvent.click(within(parts).getAllByRole('button')[1])
    expect(await screen.findByRole('article', { name: 'نص سورة الفلق' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'التسميع بالترتيب' })).toHaveTextContent('٢ من ٢: الماضي البعيد')
  })
})

