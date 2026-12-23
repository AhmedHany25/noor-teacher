import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameContent } from '../../domain/gameContent'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'
import raw from '../../../public/quran.txt?raw'

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(raw))
})

const yusuf: Student = { id: 'y1', name: 'يوسف', academyId: null, status: 'active', createdAt: 1 }
const group: Group = {
  id: 'g',
  studentIds: ['y1'],
  startDate: '2026-11-01',
  slots: [{ weekday: 5, time: '17:00' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}
// Friday 27 Nov 2026: Yusuf has a lesson at 17:00.
const NOW = new Date(2026, 10, 27, 16, 0)
const seeded = { profile: { gameSeeded: true } }

describe('Games', () => {
  // Each student's choices are kept in this browser; start every test clean.
  beforeEach(() => localStorage.clear())

  it('loads the ready-made content once; without a student it asks who is playing', async () => {
    const { repos } = renderApp('/games', { students: [yusuf] }, { now: NOW })
    await waitFor(() => expect(repos.gameContent.all().length).toBeGreaterThan(100))
    expect(repos.profileNow().gameSeeded).toBe(true)
    expect(screen.getByRole('link', { name: /يوسف/ })).toHaveAttribute('href', '/games?student=y1')
  })

  it("starts from the student's lesson work, and lists every game grouped, the ones needing content with a way to prepare them", async () => {
    const withTask: Student = { ...yusuf, task: { date: '2026-11-27', memorize: { from: { s: 78, a: 16 }, to: { s: 78, a: 30 } }, recite: { from: { s: 78, a: 1 }, to: { s: 78, a: 15 } } } }
    renderApp('/games?student=y1', { students: [withTask], ...seeded }, { now: NOW })
    const ayahs = screen.getByRole('region', { name: 'الآيات' })
    expect(within(ayahs).getByRole('checkbox', { name: /الجديد/ })).toBeChecked()
    expect(within(ayahs).getByRole('checkbox', { name: /الماضي القريب/ })).toBeChecked()
    expect(ayahs).toHaveTextContent('الأسئلة من دول بس: ٣٠ آية في سورة واحدة.')

    await userEvent.click(within(ayahs).getByRole('button', { name: '+ ضيف آيات أو سور تانية' }))
    const sheet = screen.getByRole('dialog', { name: 'ضيف آيات' })
    await userEvent.selectOptions(within(sheet).getByLabelText('السورة'), '٨٠. عبس')
    await userEvent.click(within(sheet).getByRole('button', { name: 'السورة كلها' }))
    expect(within(ayahs).getByRole('checkbox', { name: /عبس كاملة/ })).toBeChecked()
    expect(ayahs).toHaveTextContent('في ٢ سور')

    await userEvent.click(screen.getByRole('tab', { name: /^الألعاب/ }))
    expect(screen.getByRole('region', { name: 'من الآيات اللي اخترتها' })).toHaveTextContent('رتّب الآية')
    expect(screen.getByRole('region', { name: 'على السور' })).toHaveTextContent('عدد آيات السورة')
    const content = screen.getByRole('region', { name: 'محتاجة محتوى منك' })
    expect(within(content).getByRole('checkbox', { name: 'موقف وآية' })).toBeDisabled()
    expect(within(content).getAllByRole('link', { name: 'جهّزها' })[0].getAttribute('href')).toContain('/games/content?kind=')
    expect(screen.getByRole('checkbox', { name: 'من غلطاته' })).toBeDisabled()
  })

  it('plays a memorisation game judged by the teacher and saves the result in the lesson today', async () => {
    const { repos } = renderApp('/games/next?student=y1&s=112&n=3', { students: [yusuf], groups: [group], ...seeded }, { now: NOW })
    for (let i = 0; i < 3; i++) {
      await userEvent.click(await screen.findByRole('button', { name: 'اعرض الإجابة' }))
      await userEvent.click(screen.getByRole('button', { name: i === 1 ? 'بمساعدة' : 'صح' }))
    }
    const result = await screen.findByRole('region', { name: 'النتيجة' })
    expect(result).toHaveTextContent('اتسجلت في حصة يوسف النهارده')
    const session = repos.sessions.all()[0]
    expect(session).toMatchObject({ id: 'g_2026-11-27', attendance: { y1: { status: 'p' } } })
    expect(session.notes?.y1?.games).toEqual([
      expect.objectContaining({ game: 'next', title: 'الآية التالية', ok: 2, help: 1, bad: 0, surahs: [112], review: [expect.stringMatching(/^الإخلاص/)] }),
    ])
  })

  it('lets the student tap the answer in choice games', async () => {
    renderApp('/games/cnt?s=112&n=1&mode=tap', { students: [yusuf], ...seeded }, { now: NOW })
    await userEvent.click(await screen.findByRole('button', { name: '٤' }))
    expect(screen.getByText('صح، برافو!')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'النتيجة' }))
    expect(screen.getByRole('region', { name: 'النتيجة' })).toHaveTextContent('اختار الطالب من صفحة الألعاب')
  })

  it('matches words with their meanings', async () => {
    const words: GameContent[] = [
      { id: 'w1', kind: 'word', s: 57, a: 4, word: 'يَلِجُ', meaning: 'يدخل' },
      { id: 'w2', kind: 'word', s: 57, a: 4, word: 'يَعْرُجُ', meaning: 'يصعد' },
    ]
    renderApp('/games/match?s=57&n=4', { students: [yusuf], gameContent: words, ...seeded }, { now: NOW })
    const grid = await screen.findByRole('region', { name: 'المطابقة' })
    await userEvent.click(within(grid).getByRole('button', { name: 'يَلِجُ' }))
    await userEvent.click(within(grid).getByRole('button', { name: 'يدخل' }))
    await userEvent.click(within(grid).getByRole('button', { name: 'يَعْرُجُ' }))
    await userEvent.click(within(grid).getByRole('button', { name: 'يصعد' }))
    expect(screen.getByText('كلها صح، برافو!')).toBeInTheDocument()
  })

  it('picks several games and plays them in a row on the chosen ayahs only, then shows one summary', async () => {
    const { repos } = renderApp('/games?student=y1&tab=games', { students: [yusuf], groups: [group], ...seeded }, { now: NOW })
    await userEvent.click(screen.getByRole('tab', { name: 'الإعدادات' }))
    await userEvent.click(screen.getByRole('button', { name: '+ ضيف آيات أو سور تانية' }))
    const sheet = screen.getByRole('dialog', { name: 'ضيف آيات' })
    await userEvent.selectOptions(within(sheet).getByLabelText('السورة'), '١١٢. الإخلاص')
    await userEvent.click(within(sheet).getByRole('button', { name: 'السورة كلها' }))
    await userEvent.click(screen.getByRole('button', { name: '٥' }))
    await userEvent.click(screen.getByRole('tab', { name: /^الألعاب/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'الآية التالية' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'عدد آيات السورة' }))
    await userEvent.click(screen.getByRole('button', { name: 'ابدأ اللعبتين' }))

    expect(await screen.findByText(/لعبة ١ من ٢/)).toBeInTheDocument()
    // Al-Ikhlas has 4 ayahs: «the next ayah» can ask about 3 of them.
    for (let i = 0; i < 3; i++) await userEvent.click(await screen.findByRole('button', { name: 'صح' }))
    expect(await screen.findByText(/لعبة ٢ من ٢/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'خطأ' }))

    const summary = await screen.findByRole('region', { name: 'النتيجة' })
    expect(within(summary).getByRole('table', { name: 'كل لعبة' })).toHaveTextContent('الآية التالية')
    const games = repos.sessions.all()[0].notes?.y1?.games
    expect(games?.map((g) => g.game)).toEqual(['next', 'cnt'])
    expect(games?.[0].surahs).toEqual([112])
    // 3 right answers × 2 points; they show after the summary.
    expect(await screen.findByText(/\+٦ نقطة لـيوسف/)).toBeInTheDocument()
  })

  it("plays «من غلطاته» on the ayahs the student got wrong, the most repeated first, and celebrates a fixed one", async () => {
    const mistake = (date: string, a: number) => ({ id: `m${date}${a}`, date, groupId: 'g', time: '17:00', kind: 'regular' as const, updatedAt: 0, attendance: { y1: { status: 'p' as const, billable: true } }, notes: { y1: { mistakes: [{ s: 78, a, w: 1, type: 'tajweed' as const }] } } })
    const sessions = [mistake('2026-11-13', 6), mistake('2026-11-20', 6), mistake('2026-11-20', 12)]
    renderApp('/games/weak?student=y1&n=5', { students: [yusuf], groups: [group], sessions, ...seeded }, { now: NOW })
    const q = await screen.findByLabelText('السؤال')
    expect(q).toHaveTextContent('غلط فيها مرتين')
    await userEvent.click(screen.getByRole('button', { name: 'صح' }))
    expect(document.querySelector('.fx-ok')).toHaveTextContent(/اتصلحت|في جيبك/)
    expect(screen.getByLabelText('السؤال')).toHaveTextContent('غلط فيها قبل كده')
  })

  it('counts a question as wrong when the time runs out in «تحدّي بالوقت»', async () => {
    const { repos } = renderApp('/games/cnt?student=y1&s=112&n=1&mode=tap&t=1', { students: [yusuf], groups: [group], ...seeded }, { now: NOW })
    expect(await screen.findByRole('timer')).toHaveAccessibleName('فاضل ١ ثانية')
    expect(await screen.findByText(/الوقت خلص/, undefined, { timeout: 3000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'النتيجة' }))
    await waitFor(() => expect(repos.sessions.all()[0]?.notes?.y1?.games?.[0]).toMatchObject({ ok: 0, bad: 1 }))
  })

  it('celebrates a right answer and judges with the keyboard', async () => {
    renderApp('/games/next?s=112&n=2', { students: [yusuf], ...seeded }, { now: NOW })
    await screen.findByRole('button', { name: 'اعرض الإجابة' })
    await userEvent.keyboard('1')
    expect(document.querySelector('.fx-ok .fx-big')).toBeInTheDocument()
    expect(screen.getByLabelText('النتيجة لحد دلوقتي')).toHaveTextContent('✅ ١')
    await userEvent.keyboard('3')
    expect(document.querySelector('.fx-bad')).toBeInTheDocument()
  })

  it('remembers what was chosen for each student, and saves a set of games to start with one tap', async () => {
    const { repos } = renderApp('/games?student=y1&tab=games', { students: [yusuf], ...seeded }, { now: NOW })
    await userEvent.click(screen.getByRole('tab', { name: 'الإعدادات' }))
    await userEvent.click(screen.getByRole('button', { name: '+ ضيف آيات أو سور تانية' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'ضيف آيات' })).getByRole('button', { name: 'جزء عمّ كله' }))
    await userEvent.click(screen.getByRole('tab', { name: /^الألعاب/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'الكلمة الناقصة' }))
    await userEvent.click(screen.getByRole('tab', { name: 'الإعدادات' }))
    await userEvent.click(screen.getByRole('button', { name: '+ احفظ الاختيار ده' }))
    await userEvent.type(screen.getByLabelText('اسم التشكيلة'), 'كل حصة')
    await userEvent.click(screen.getByRole('button', { name: 'احفظ' }))
    expect(repos.profileNow().gamePresets).toEqual([{ name: 'كل حصة', games: ['missing'] }])
    expect(JSON.parse(localStorage.getItem('noor-games:y1')!).games).toEqual(['missing'])
    localStorage.removeItem('noor-games:y1')
  })

  it('sets the celebrations in «إدارة الألعاب»: words, sound, off', async () => {
    const { repos } = renderApp('/games/content?tab=celebrations', { students: [yusuf], ...seeded }, { now: NOW })
    const ok = screen.getByRole('region', { name: 'إجابة صح' })
    await userEvent.type(within(ok).getByLabelText('كلمة جديدة لـ«إجابة صح»'), 'يا سلام')
    await userEvent.click(within(ok).getByRole('button', { name: 'ضيف' }))
    expect(repos.profileNow().celebrations?.events?.ok?.words).toContain('يا سلام')
    await userEvent.selectOptions(within(ok).getByLabelText('صوت «إجابة صح»'), 'medal')
    expect(repos.profileNow().celebrations?.events?.ok?.sound).toBe('medal')
    await userEvent.click(within(ok).getByRole('button', { name: 'جرّب الاحتفال' }))
    expect(document.querySelector('.fx-ok')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch', { name: 'إجابة غلط: شغّال' }))
    expect(repos.profileNow().celebrations?.events?.bad?.on).toBe(false)
  })

  it('adds a word meaning from the content screen', async () => {
    const { repos } = renderApp('/games/content', { students: [yusuf], ...seeded }, { now: NOW })
    await userEvent.click(screen.getByRole('tab', { name: /معاني الكلمات/ }))
    await userEvent.click(screen.getByRole('button', { name: '+ إضافة' }))
    await userEvent.click(screen.getByRole('button', { name: 'اكتب كلمة بإيدك' }))
    const form = screen.getByRole('form', { name: 'إضافة' })
    await userEvent.selectOptions(within(form).getByLabelText('السورة'), '٧٨. النبأ')
    await userEvent.type(within(form).getByLabelText('الكلمة'), 'سُبَاتًا')
    await userEvent.type(within(form).getByLabelText('رقم الآية (اختياري)'), '9')
    await userEvent.type(within(form).getByLabelText('المعنى'), 'راحة')
    await userEvent.click(within(form).getByRole('button', { name: 'حفظ' }))
    expect(repos.gameContent.all()).toEqual([expect.objectContaining({ kind: 'word', s: 78, a: 9, word: 'سُبَاتًا', meaning: 'راحة' })])
  })

  it('fills the words and meanings of a range by itself, to tick and add', async () => {
    const book: Record<string, string> = { '14': '﴿ثَجَّاجࣰا﴾: منصَبًّا بِكَثْرِةٍ.', '20': '﴿سَرَابًا﴾: يَظُنُّ مَن يَراهُ مِن بُعْدٍ ماءً.' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ayahs: book }))))
    try {
      const { repos } = renderApp('/games/content', { students: [yusuf], ...seeded }, { now: NOW })
      await userEvent.click(screen.getByRole('tab', { name: /معاني الكلمات/ }))
      await userEvent.click(screen.getByRole('button', { name: '+ إضافة' }))
      const box = screen.getByRole('region', { name: 'ضيف كلمات من الآيات' })
      await userEvent.selectOptions(within(box).getByLabelText('السورة'), '٧٨. النبأ')
      await userEvent.type(within(box).getByLabelText('الآية أو من–لـ'), '14-20')
      await userEvent.click(await within(box).findByRole('checkbox', { name: 'ضيف سَرَابًا' }))
      const meaning = within(box).getByLabelText('معنى ثَجَّاجࣰا')
      await userEvent.clear(meaning)
      await userEvent.type(meaning, 'مطر كتير')
      await userEvent.click(within(box).getByRole('button', { name: 'ضيف الكلمة' }))
      expect(repos.gameContent.all()).toEqual([expect.objectContaining({ kind: 'word', s: 78, a: 14, word: 'ثَجَّاجࣰا', meaning: 'مطر كتير' })])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
