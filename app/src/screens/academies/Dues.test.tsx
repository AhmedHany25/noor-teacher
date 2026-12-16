import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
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

const seed = {
  academies: [furqan],
  students: [yusuf, sara],
  groups: [g('g1', 's1'), g('g2', 's2')],
  sessions: [ses('g1', 's1', '2026-10-30'), ses('g1', 's1', '2026-11-06'), ses('g1', 's1', '2026-11-13'), ses('g2', 's2', '2026-11-06')],
}
const NOW = new Date(2026, 10, 27, 12, 0)

/** A payer's line on the page, opened to show everything about it. */
function payer(name: string) {
  const region = screen.getByRole('region', { name })
  const line = within(region).getAllByRole('button')[0]
  if (line.getAttribute('aria-expanded') === 'false') fireEvent.click(line)
  return screen.getByRole('region', { name })
}

describe('Dues screen', () => {
  it("shows this month's dues per payer with a per-student breakdown", () => {
    renderApp('/academies', seed, { now: NOW })
    expect(screen.getByRole('heading', { level: 2, name: 'نوفمبر ٢٠٢٦' })).toBeInTheDocument()
    const furqanCard = payer('الفرقان')
    expect(furqanCard).toHaveTextContent('نوفمبر ٢٠٢٦: ٨٠ ريال')
    expect(furqanCard).toHaveTextContent('يوسف')
    expect(furqanCard).toHaveTextContent('حصتين')
    const saraCard = payer('سارة')
    expect(saraCard).toHaveTextContent('٦٠٠ جنيه')
    expect(saraCard).toHaveTextContent('خصوصي')
  })

  it('shows totals per currency for the month', () => {
    renderApp('/academies', seed, { now: NOW })
    const totals = screen.getByRole('list', { name: 'إجمالي الشهر' })
    expect(totals).toHaveTextContent('٨٠ ريال')
    expect(totals).toHaveTextContent('٦٠٠ جنيه')
  })

  it("forecasts the month from the lessons still on the schedule, and keeps what's unpaid from all months apart", async () => {
    renderApp('/academies', seed, { now: NOW })
    const forecast = screen.getByRole('group', { name: 'المتوقع للشهر' })
    // Today's lesson (27th) is still to come: 2 done + 1 = 120 riyals expected, 80 so far.
    expect(forecast).toHaveTextContent('١٢٠ ريال')
    expect(screen.getByRole('list', { name: 'إجمالي الشهر' })).toHaveTextContent('٨٠ ريال')
    // October's lesson is unpaid too, so the academy owes 120 overall, on top of Sara's month.
    const out = screen.getByRole('region', { name: 'ليك برة' })
    expect(within(out).getByRole('list', { name: 'اللي لسه ماستلمتوش' })).toHaveTextContent('١٢٠ ريال')
    expect(out).toHaveTextContent('عند جهتين')
    expect(within(screen.getByRole('region', { name: 'عليهم فلوس' })).getByRole('button', { name: /الفرقان/ })).toHaveTextContent('١٢٠ ريال')
  })

  it('records money from any academy, even one with nothing on this page or stopped', async () => {
    const ahl: Academy = { id: 'a9', name: 'أهل القرآن', currency: 'جنيه', payMode: 'session', rate: 50, archived: true }
    renderApp('/academies', { ...seed, academies: [furqan, ahl] }, { now: NOW })
    expect(screen.queryByRole('region', { name: 'أهل القرآن' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'استلمت مبلغ' }))
    expect(screen.getByRole('option', { name: 'أهل القرآن (متوقفة)' })).toBeInTheDocument()
  })

  it('moves between months', async () => {
    renderApp('/academies', seed, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'الشهر السابق' }))
    expect(screen.getByRole('heading', { level: 2, name: 'أكتوبر ٢٠٢٦' })).toBeInTheDocument()
    expect(payer('الفرقان')).toHaveTextContent('٤٠ ريال')
    expect(screen.queryByRole('region', { name: 'سارة' })).not.toBeInTheDocument()
  })

  it('shows what is still owed overall, after payments', () => {
    const paid: Payment = { id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-10-31', resetsCycle: true }
    renderApp('/academies', { ...seed, payments: [paid] }, { now: NOW })
    expect(payer('الفرقان')).toHaveTextContent('٨٠ ريال')
  })

  it('lists what each student still has unpaid, in lessons', () => {
    const paid: Payment = { id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-10-31', resetsCycle: true }
    const omar: Student = { id: 's3', name: 'عمر', academyId: 'a1', status: 'active', createdAt: 1 }
    renderApp(
      '/academies',
      { ...seed, students: [yusuf, sara, omar], groups: [...seed.groups, g('g3', 's3')], sessions: [...seed.sessions, ses('g3', 's3', '2026-11-06')], payments: [paid] },
      { now: NOW },
    )
    const unpaid = within(payer('الفرقان')).getByRole('group', { name: 'لسه ماتدفعش' })
    expect(unpaid).toHaveTextContent('٣ حصص')
    expect(unpaid).toHaveTextContent('يوسف')
    expect(unpaid).toHaveTextContent('حصتين = ٨٠ ريال')
    expect(unpaid).toHaveTextContent('عمر')
    expect(unpaid).toHaveTextContent('حصة واحدة = ٤٠ ريال')
  })

  it('counts lessons taken before the app as unpaid', () => {
    const students = [{ ...yusuf, openingLessons: { count: 3, date: '2026-11-01', minutes: 90 } }, sara]
    renderApp('/academies', { ...seed, students, payments: [{ id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-10-31', resetsCycle: true }] }, { now: NOW })
    expect(within(payer('الفرقان')).getByRole('group', { name: 'لسه ماتدفعش' })).toHaveTextContent('٥ حصص')
    expect(payer('الفرقان')).toHaveTextContent('٢٠٠ ريال')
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
    expect(repos.payments.all()[0]).toMatchObject({ payerKey: 'a1', amount: 40, date: '2026-11-27', settled: { s1: expect.stringContaining('2026-10-30') } })
    const unpaid = within(payer('الفرقان')).getByRole('group', { name: 'لسه ماتدفعش' })
    expect(unpaid).toHaveTextContent('يوسف')
    expect(unpaid).toHaveTextContent('حصتين = ٨٠ ريال')
    expect(unpaid).toHaveTextContent('عمر')
  })

  it('records a received payment for every unpaid lesson by default', async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    await userEvent.click(within(payer('الفرقان')).getByRole('link', { name: 'تسجيل مبلغ مستلم' }))
    expect(screen.getByLabelText('المبلغ')).toHaveValue('120')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.payments.all()).toMatchObject([{ payerKey: 'a1', amount: 120, currency: 'ريال', date: '2026-11-27', settled: { s1: expect.any(String) } }])
    expect(screen.getByRole('status')).toHaveTextContent('تم تسجيل المبلغ')
    expect(payer('الفرقان')).toHaveTextContent('خالص ✓')
  })

  it('sends what is unpaid in the WhatsApp statement', () => {
    renderApp('/academies', seed, { now: NOW })
    const wa = within(payer('الفرقان')).getByRole('link', { name: 'إرسال الكشف واتساب' })
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('• يوسف: ٣ حصص = ١٢٠ ريال')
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

  it('puts who owes first, with «استلمت» on the line, and who is clear after', async () => {
    const paid: Payment = { id: 'p1', payerKey: 'student:s2', amount: 600, currency: 'جنيه', date: '2026-11-20', resetsCycle: true }
    renderApp('/academies', { ...seed, payments: [paid] }, { now: NOW })
    const owes = screen.getByRole('region', { name: 'عليهم فلوس' })
    expect(owes).toHaveTextContent('الفرقان')
    expect(owes).toHaveTextContent('٣ حصص')
    expect(within(owes).getByRole('link', { name: 'تسجيل مبلغ من الفرقان' })).toHaveAttribute('href', '/payments/new?payer=a1')
    const clear = screen.getByRole('region', { name: 'خالصين' })
    expect(clear).toHaveTextContent('سارة')
    expect(clear).toHaveTextContent('خالص ✓')
    // The details stay closed until the line is tapped.
    expect(screen.queryByRole('link', { name: 'تسجيل مبلغ مستلم' })).not.toBeInTheDocument()
  })

  it('says all is paid when nobody owes anything', () => {
    const paid: Payment[] = [
      { id: 'p1', payerKey: 'student:s2', amount: 600, currency: 'جنيه', date: '2026-11-20', resetsCycle: true },
      { id: 'p2', payerKey: 'a1', amount: 120, currency: 'ريال', date: '2026-11-20', resetsCycle: true },
    ]
    renderApp('/academies', { ...seed, payments: paid }, { now: NOW })
    expect(screen.getByRole('region', { name: 'ليك برة' })).toHaveTextContent('كله خالص')
    expect(screen.queryByRole('region', { name: 'عليهم فلوس' })).not.toBeInTheDocument()
  })

  it('an academy paid by the month: pick the month and its lessons are marked paid', async () => {
    const monthly = { ...seed, academies: [{ ...furqan, payMode: 'month' as const, rate: 300 }] }
    const { repos } = renderApp('/payments/new?payer=a1', monthly, { now: NOW })
    expect(screen.getByRole('button', { name: 'شهر كامل' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('الشهر اللي اتدفع')).toHaveValue('2026-10')
    await userEvent.type(screen.getByLabelText('المبلغ'), '300')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.payments.all()[0].settled).toEqual({ s1: expect.stringContaining('2026-10-30') })
  })

  it('«صفّر» empties «استلمت» for the month, and can be brought back', async () => {
    const paid = { ...seed, payments: [{ id: 'p1', payerKey: 'a1', amount: 40, currency: 'ريال', date: '2026-11-02' }] }
    const { repos } = renderApp('/academies', paid, { now: NOW })
    expect(screen.getByText(/استلمت في نوفمبر/).parentElement).toHaveTextContent('٤٠ ريال')
    await userEvent.click(screen.getByRole('button', { name: 'صفّر' }))
    expect(repos.profileNow().receivedHidden).toEqual(['p1'])
    expect(screen.getByText(/استلمت في نوفمبر/).parentElement).not.toHaveTextContent('٤٠ ريال')
    await userEvent.click(screen.getByRole('button', { name: /رجّع اللي اتصفّر/ }))
    expect(repos.profileNow().receivedHidden).toEqual([])
  })

  it('an academy can start its account clean from a day: lessons before it count as paid', async () => {
    const { repos } = renderApp('/academies', seed, { now: NOW })
    const card = payer('الفرقان')
    expect(within(card).getByRole('group', { name: 'لسه ماتدفعش' })).toHaveTextContent('٣ حصص')
    await userEvent.click(within(card).getByText('بداية الحساب'))
    fireEvent.change(within(card).getByLabelText('بداية الحساب'), { target: { value: '2026-11-10' } })
    expect(repos.academies.all()[0].trackFrom).toBe('2026-11-10')
    // Only the lesson of 13 Nov is left.
    expect(within(payer('الفرقان')).getByRole('group', { name: 'لسه ماتدفعش' })).toHaveTextContent('حصة واحدة')
    await userEvent.click(within(payer('الفرقان')).getByRole('button', { name: 'شيل البداية' }))
    expect(repos.academies.all()[0].trackFrom).toBeUndefined()
  })

  it('starts every account from the first of this month in one tap', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { repos } = renderApp('/academies', seed, { now: NOW })
    await userEvent.click(screen.getByRole('button', { name: 'ابدأ كل الحسابات من أول نوفمبر ٢٠٢٦' }))
    expect(repos.academies.all()[0].trackFrom).toBe('2026-11-01')
    expect(repos.students.all().find((x) => x.id === 's2')!.trackFrom).toBe('2026-11-01')
  })
})
