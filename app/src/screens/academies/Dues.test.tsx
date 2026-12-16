import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Academy } from '../../domain/academy'
import type { Session } from '../../domain/attendance'
import type { Payment } from '../../domain/dues'
import type { Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const furqan: Academy = { id: 'a1', name: 'الفرقان', currency: 'ريال', payMode: 'session', rate: 40, archived: false }
const yusuf: Student = { id: 's1', name: 'يوسف', academyId: 'a1', status: 'active', createdAt: 1 }
const sara: Student = { id: 's2', name: 'سارة', academyId: null, status: 'active', createdAt: 1, payMode: 'month', rate: 600 }
const g = (id: string, sid: string): Group => ({
  id,
  studentIds: [sid],
  startDate: '2026-10-01',
  slots: [{ weekday: 5, time: '17:00' }],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
})
const ses = (groupId: string, sid: string, date: string): Session => ({
  id: `${groupId}_${date}`,
  groupId,
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { [sid]: { status: 'p', billable: true } },
  updatedAt: 1,
})

// Once a week each: a month is 4 lessons. Yusuf has 3 of November's 4, Sara 1 (paid by the month).
const seed = {
  academies: [furqan],
  students: [yusuf, sara],
  groups: [g('g1', 's1'), g('g2', 's2')],
  sessions: [ses('g1', 's1', '2026-11-06'), ses('g1', 's1', '2026-11-13'), ses('g1', 's1', '2026-11-20'), ses('g2', 's2', '2026-11-06')],
}
// Friday 27 November: today's lessons are still to come.
const NOW = new Date(2026, 10, 27, 12, 0)

/** A payer's line on the page, opened to show everything about it. */
function payer(name: string) {
  const region = screen.getByRole('region', { name })
  const line = within(region).getAllByRole('button')[0]
  if (line.getAttribute('aria-expanded') === 'false') fireEvent.click(line)
  return screen.getByRole('region', { name })
}

describe('Dues screen', () => {
  it("shows this month's account: done, expected by the month's end, and what is not received yet", () => {
    renderApp('/academies', seed, { now: NOW })
    const out = screen.getByRole('region', { name: 'حساب الشهر ده' })
    expect(within(out).getByRole('heading', { name: 'حساب شهر نوفمبر' })).toBeInTheDocument()
    expect(out).toHaveTextContent('اتعمل ٤ من ٨ حصص')
    const plan = within(out).getByRole('list', { name: 'المتوقع للشهر' })
    // Yusuf's 4th lesson is today: 120 of 160 riyals; Sara's month is paid in full.
    expect(plan).toHaveTextContent('١٢٠ ريال')
    expect(plan).toHaveTextContent('من ١٦٠ ريال متوقع')
    expect(plan).toHaveTextContent('من ٦٠٠ جنيه متوقع')
    expect(plan).not.toHaveTextContent('لو مفيش عجز')
    expect(within(out).getByLabelText('اللي لسه ماستلمتوش')).toHaveTextContent('١٢٠ ريال + ٦٠٠ جنيه')
    const months = within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })
    expect(months).toHaveTextContent('يوسف')
    expect(months).toHaveTextContent('نوفمبر: ٣ من ٤ حصص · فاضل حصة واحدة')
    expect(months).toHaveTextContent('١٢٠ ريال')
    expect(payer('سارة')).toHaveTextContent('خصوصي')
  })

  it('a cancelled lesson that cannot be made up this month is the shortfall', () => {
    const cancelled = { ...g('g1', 's1'), exceptions: { '2026-11-27': { type: 'cancel' as const, by: 'student' as const } } }
    renderApp('/academies', { ...seed, groups: [cancelled, g('g2', 's2')] }, { now: NOW })
    const out = screen.getByRole('region', { name: 'حساب الشهر ده' })
    expect(out).toHaveTextContent('اتلغى حصة واحدة')
    expect(within(out).getByRole('list', { name: 'المتوقع للشهر' })).toHaveTextContent('لو مفيش عجز: ١٦٠ ريال (العجز ٤٠ ريال)')
  })

  it('a month from before is an old account: it finishes first, and this month waits for it', async () => {
    // October's month began on 30 October, so 6, 13 and 20 November finish it.
    const late = { ...seed, sessions: [ses('g1', 's1', '2026-10-30'), ...seed.sessions] }
    renderApp('/academies', late, { now: NOW })
    const out = screen.getByRole('region', { name: 'حساب الشهر ده' })
    expect(within(out).getByRole('link', { name: /حساب قديم/ })).toHaveTextContent('١٦٠ ريال')
    expect(within(out).getByLabelText('اللي لسه ماستلمتوش')).not.toHaveTextContent('ريال')
    // Today's lesson starts November's month; the other three will not fit.
    expect(within(out).getByRole('list', { name: 'المتوقع للشهر' })).toHaveTextContent('لو مفيش عجز: ١٦٠ ريال (العجز ١٢٠ ريال)')
    await userEvent.click(within(out).getByRole('link', { name: /حساب قديم/ }))
    expect(screen.getByRole('region', { name: 'الفرقان' })).toHaveTextContent('أكتوبر: ٤ من ٤ حصص · خلص')
    await userEvent.click(within(screen.getByRole('region', { name: 'الفرقان' })).getByRole('link', { name: 'تسجيل مبلغ من الفرقان' }))
    expect(screen.getByRole('button', { name: 'حساب شهر' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('الشهر اللي اتدفع')).toHaveValue('2026-10')
    expect(screen.getByLabelText('المبلغ')).toHaveValue('160')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(screen.getByRole('heading', { name: 'مفيش حساب قديم' })).toBeInTheDocument()
  })

  it('«اقفله على كده»: the month ends as it is, with its money received or still owed', async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    await userEvent.click(within(payer('الفرقان')).getByRole('button', { name: 'اقفله على كده' }))
    const closing = screen.getByRole('group', { name: 'قفل شهر نوفمبر لـيوسف' })
    expect(closing).toHaveTextContent('هيتقفل على ٣ حصص')
    expect(within(closing).getByLabelText('المبلغ اللي استلمته')).toHaveValue('120')
    await userEvent.click(within(closing).getByRole('button', { name: 'أيوه، استلمت' }))
    expect(repos.students.all().find((x) => x.id === 's1')!.cycleCuts).toEqual(['2026-11-20|17:00|g1_2026-11-20'])
    expect(repos.payments.all()).toMatchObject([{ payerKey: 'a1', amount: 120, settled: { s1: '2026-11-20|17:00|g1_2026-11-20' } }])
    expect(screen.getByRole('status')).toHaveTextContent('اتقفل شهر نوفمبر ليوسف'.replace('ليوسف', 'لـيوسف'))
  })

  it('«اقفله على كده» without the money: the month waits in the old account', async () => {
    const late = { ...seed, sessions: [...seed.sessions] }
    const { repos } = renderApp('/academies', late, { now: new Date(2026, 11, 2, 12, 0) })
    // In December, November's unfinished month is old.
    const out = screen.getByRole('region', { name: 'حساب الشهر ده' })
    await userEvent.click(within(out).getByRole('link', { name: /حساب قديم/ }))
    await userEvent.click(within(screen.getByRole('region', { name: 'الفرقان' })).getByRole('button', { name: 'اقفله على كده' }))
    await userEvent.click(screen.getByRole('button', { name: 'لسه، خليها عليه' }))
    expect(repos.payments.all()).toEqual([])
    expect(screen.getByRole('region', { name: 'الفرقان' })).toHaveTextContent('نوفمبر: ٣ من ٤ حصص · اتقفل')
  })

  it("sets how many lessons make a student's month", async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    await userEvent.click(within(payer('الفرقان')).getByText('حصص الشهر لكل طالب'))
    const input = screen.getByLabelText('حصص الشهر لـيوسف')
    expect(input).toHaveAttribute('placeholder', '٤')
    await userEvent.type(input, '8')
    fireEvent.blur(input)
    expect(repos.students.all().find((x) => x.id === 's1')!.cycleLessons).toBe(8)
  })

  it('records money from any academy, even one with nothing on this page or stopped', async () => {
    const ahl: Academy = { id: 'a9', name: 'أهل القرآن', currency: 'جنيه', payMode: 'session', rate: 50, archived: true }
    renderApp('/academies', { ...seed, academies: [furqan, ahl] }, { now: NOW })
    expect(screen.queryByRole('region', { name: 'أهل القرآن' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'استلمت مبلغ' }))
    expect(screen.getByRole('option', { name: 'أهل القرآن (متوقفة)' })).toBeInTheDocument()
  })

  it('offers sharing the statement and downloading it', () => {
    renderApp('/academies', seed, { now: NOW })
    const card = payer('الفرقان')
    const wa = within(card).getByRole('link', { name: 'إرسال الكشف واتساب' })
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('كشف حساب: الفرقان')
    expect(within(card).getByRole('button', { name: 'تحميل Excel' })).toBeInTheDocument()
  })

  it('keeps academy management on the same screen', () => {
    renderApp('/academies', seed, { now: NOW })
    expect(within(screen.getByRole('list', { name: 'الأكاديميات' })).getByRole('link', { name: /الفرقان/ })).toHaveAttribute('href', '/academies/a1')
  })

  it('moves lessons of an old month to this month, whatever their dates', async () => {
    // Yusuf started on 30 October: by itself it is October's month, still running in November.
    const late = { ...seed, sessions: [ses('g1', 's1', '2026-10-30'), ses('g1', 's1', '2026-11-06')] }
    const { repos } = renderApp('/academies/old', late, { now: NOW })
    const furqanOld = screen.getByRole('region', { name: 'الفرقان' })
    expect(furqanOld).toHaveTextContent('أكتوبر: ٢ من ٤ حصص')
    await userEvent.click(within(furqanOld).getByRole('button', { name: 'انقل حصص لشهر نوفمبر' }))
    const panel = screen.getByRole('group', { name: 'نقل حصص يوسف لشهر نوفمبر' })
    // The last lesson is picked; picking the first takes the one after it too.
    await userEvent.click(within(panel).getAllByRole('checkbox')[0])
    await userEvent.click(within(panel).getByRole('button', { name: 'انقل حصتين' }))
    expect(repos.students.all().find((x) => x.id === 's1')!.cycleStarts).toEqual({ '2026-10-30|17:00|g1_2026-10-30': '2026-11' })
    expect(screen.getByRole('heading', { name: 'مفيش حساب قديم' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'ارجع للمستحقات' }))
    expect(within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })).toHaveTextContent('نوفمبر: ٢ من ٤ حصص')
  })

  it('an academy paid by the month: one amount for each student month', async () => {
    const monthly = { ...seed, academies: [{ ...furqan, payMode: 'month' as const, rate: 300 }] }
    const { repos } = renderApp('/payments/new?payer=a1', monthly, { now: NOW })
    expect(screen.getByLabelText('الشهر اللي اتدفع')).toHaveValue('2026-11')
    expect(screen.getByLabelText('المبلغ')).toHaveValue('300')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.payments.all()[0].settled).toEqual({ s1: expect.stringContaining('2026-11-20') })
  })

  it('shows what is still owed after payments, student by student', () => {
    const paid: Payment = { id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-11-07', resetsCycle: true }
    const omar: Student = { id: 's3', name: 'عمر', academyId: 'a1', status: 'active', createdAt: 1 }
    renderApp(
      '/academies',
      { ...seed, students: [yusuf, sara, omar], groups: [...seed.groups, g('g3', 's3')], sessions: [...seed.sessions, ses('g3', 's3', '2026-11-13')], payments: [paid] },
      { now: NOW },
    )
    expect(within(payer('الفرقان')).getAllByRole('button')[0]).toHaveTextContent('١٢٠ ريال')
    const months = within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })
    expect(months).toHaveTextContent('يوسفنوفمبر: ٣ من ٤ حصص · فاضل حصة واحدة٨٠ ريال')
    expect(months).toHaveTextContent('عمرنوفمبر: ١ من ٤ حصص · فاضل ٣ حصص٤٠ ريال')
  })

  it('counts lessons taken before the app in the month', () => {
    const students = [{ ...yusuf, openingLessons: { count: 1, date: '2026-11-01', minutes: 30 } }, sara]
    renderApp('/academies', { ...seed, students }, { now: NOW })
    const months = within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })
    expect(months).toHaveTextContent('نوفمبر: ٤ من ٤ حصص · خلص')
    expect(months).toHaveTextContent('١٦٠ ريال')
  })

  it('records money for some students, and «باقي حصص» keeps the last lessons for later', async () => {
    const omar: Student = { id: 's3', name: 'عمر', academyId: 'a1', status: 'active', createdAt: 1 }
    const more = { ...seed, students: [yusuf, sara, omar], groups: [...seed.groups, g('g3', 's3')], sessions: [...seed.sessions, ses('g3', 's3', '2026-11-06')] }
    const { repos } = renderApp('/payments/new?payer=a1', more, { now: NOW })
    expect(screen.getByLabelText('المبلغ')).toHaveValue('160')
    await userEvent.click(screen.getByRole('button', { name: 'بالتفصيل لكل طالب' }))
    const y = screen.getByRole('group', { name: 'يوسف' })
    await userEvent.click(within(y).getByRole('button', { name: 'باقي حصص' }))
    const left = within(y).getByRole('spinbutton')
    await userEvent.clear(left)
    await userEvent.type(left, '2')
    expect(y).toHaveTextContent('يعني اتحاسبت على حصة واحدة')
    await userEvent.click(within(screen.getByRole('group', { name: 'عمر' })).getByRole('button', { name: 'مادفعتش' }))
    expect(screen.getByLabelText('المبلغ')).toHaveValue('40')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.payments.all()[0]).toMatchObject({ payerKey: 'a1', amount: 40, date: '2026-11-27', settled: { s1: expect.stringContaining('2026-11-06') } })
    const months = within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })
    expect(months).toHaveTextContent('يوسفنوفمبر: ٣ من ٤ حصص · فاضل حصة واحدة٨٠ ريال')
    expect(months).toHaveTextContent('عمر')
  })

  it('records a received payment for every unpaid lesson', async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    await userEvent.click(within(payer('الفرقان')).getByRole('link', { name: 'تسجيل مبلغ مستلم' }))
    expect(screen.getByLabelText('المبلغ')).toHaveValue('120')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.payments.all()).toMatchObject([{ payerKey: 'a1', amount: 120, currency: 'ريال', date: '2026-11-27', settled: { s1: expect.any(String) } }])
    expect(screen.getByRole('status')).toHaveTextContent('تم تسجيل المبلغ')
    // The month is still running (3 of 4), but nothing in it is owed.
    expect(within(payer('الفرقان')).getAllByRole('button')[0]).toHaveTextContent('الشهر ده اتدفع ✓')
  })

  it('sends what is unpaid, month by month, in the WhatsApp statement', () => {
    renderApp('/academies', seed, { now: NOW })
    const wa = within(payer('الفرقان')).getByRole('link', { name: 'إرسال الكشف واتساب' })
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('• يوسف، نوفمبر: ٣ حصص = ١٢٠ ريال')
  })

  it('puts who owes first, with «استلمت» on the line, and who is clear after', async () => {
    const paid: Payment = { id: 'p1', payerKey: 'student:s2', amount: 600, currency: 'جنيه', date: '2026-11-20', resetsCycle: true }
    renderApp('/academies', { ...seed, payments: [paid] }, { now: NOW })
    const owes = screen.getByRole('region', { name: 'عليهم فلوس' })
    expect(owes).toHaveTextContent('الفرقان')
    expect(owes).toHaveTextContent('٣ حصص')
    expect(within(owes).getByRole('link', { name: 'تسجيل مبلغ من الفرقان' })).toHaveAttribute('href', '/payments/new?payer=a1')
    const clear = screen.getByRole('region', { name: 'خالصين' })
    expect(clear).toHaveTextContent('سارة')
    expect(clear).toHaveTextContent('الشهر ده اتدفع ✓')
    // The details stay closed until the line is tapped.
    expect(screen.queryByRole('link', { name: 'تسجيل مبلغ مستلم' })).not.toBeInTheDocument()
  })

  it('says nothing is left to receive when everyone paid', () => {
    const paid: Payment[] = [
      { id: 'p1', payerKey: 'student:s2', amount: 600, currency: 'جنيه', date: '2026-11-20', resetsCycle: true },
      { id: 'p2', payerKey: 'a1', amount: 120, currency: 'ريال', date: '2026-11-20', resetsCycle: true },
    ]
    renderApp('/academies', { ...seed, payments: paid }, { now: NOW })
    expect(screen.getByRole('region', { name: 'حساب الشهر ده' })).toHaveTextContent('مفيش فلوس لسه ماستلمتهاش من الشهر ده.')
    expect(screen.queryByRole('region', { name: 'عليهم فلوس' })).not.toBeInTheDocument()
  })

  it('an academy can start its account clean from a day: lessons before it count as paid', async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    const card = payer('الفرقان')
    await userEvent.click(within(card).getByText('بداية الحساب'))
    fireEvent.change(within(card).getByLabelText('بداية الحساب'), { target: { value: '2026-11-10' } })
    expect(repos.academies.all()[0].trackFrom).toBe('2026-11-10')
    // 6 November is paid; 13 and 20 are left.
    expect(within(payer('الفرقان')).getAllByRole('button')[0]).toHaveTextContent('٨٠ ريال')
    await userEvent.click(within(payer('الفرقان')).getByRole('button', { name: 'شيل البداية' }))
    expect(repos.academies.all()[0].trackFrom).toBeUndefined()
  })

  it('looks back at past months: lessons, what they came to, and what is paid', async () => {
    // October's month (30 Oct, 6, 13, 20 Nov) is done; 160 riyals, 40 paid.
    const late = { ...seed, sessions: [ses('g1', 's1', '2026-10-30'), ...seed.sessions] }
    const paid: Payment = { id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-10-31', resetsCycle: true }
    renderApp('/academies', { ...late, payments: [paid] }, { now: NOW })
    await userEvent.click(screen.getByText('شهور فاتت'))
    const past = screen.getByRole('list', { name: 'شهور فاتت' })
    expect(past).toHaveTextContent('أكتوبر ٢٠٢٦')
    expect(past).toHaveTextContent('٤ حصص')
    expect(past).toHaveTextContent('اتعمل ١٦٠ ريال · اتدفع ٤٠ ريال · فاضل ١٢٠ ريال')
  })

  it('says how many past lessons are not recorded, since they are not counted', () => {
    renderApp('/academies', { ...seed, sessions: seed.sessions.filter((x) => x.date !== '2026-11-20') }, { now: NOW })
    expect(screen.getByRole('link', { name: /حصة فاتت ومتسجلتش/ })).toHaveAttribute('href', '/attendance?status=none&preset=month')
  })

  it('counts a make-up lesson in the month', () => {
    const makeup = { ...ses('g1', 's1', '2026-11-24'), kind: 'makeup' as const }
    renderApp('/academies', { ...seed, sessions: [...seed.sessions, makeup] }, { now: NOW })
    expect(within(payer('الفرقان')).getByRole('group', { name: 'حساب الشهر ده' })).toHaveTextContent('نوفمبر: ٤ من ٤ حصص · خلص')
  })

  it('shows on Today the months that are done and not paid yet', () => {
    const makeup = { ...ses('g1', 's1', '2026-11-24'), kind: 'makeup' as const }
    renderApp('/', { ...seed, sessions: [...seed.sessions, makeup] }, { now: NOW })
    const card = screen.getByRole('region', { name: 'شهور خلصت' })
    expect(card).toHaveTextContent('يوسف خلص شهر نوفمبر (الفرقان)')
    expect(card).toHaveTextContent('١٦٠ ريال')
    expect(within(card).getByRole('link', { name: 'تسجيل مبلغ من الفرقان' })).toHaveAttribute('href', '/payments/new?payer=a1')
  })
})
