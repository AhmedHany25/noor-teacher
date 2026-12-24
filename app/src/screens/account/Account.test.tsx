import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Academy } from '../../domain/academy'
import type { Session } from '../../domain/attendance'
import { addDays, type Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { renderApp } from '../../test/renderApp'

const NOW = new Date('2026-12-22T10:00:00+02:00')
const nour: Academy = { id: 'a1', name: 'النور', currency: 'جنيه', payMode: 'hour', rate: 60, archived: false }
const mariam: Student = { id: 's1', name: 'مريم', academyId: 'a1', status: 'active', createdAt: 1, ledgerFresh: '2026-10-01' }
const g: Group = {
  id: 'g1',
  studentIds: ['s1'],
  startDate: '2026-10-01',
  slots: [
    { weekday: 3, time: '17:00' },
    { weekday: 6, time: '17:00' },
  ],
  durationMin: 30,
  pausedMonths: [],
  exceptions: {},
  archived: false,
}

function lessons(from: string, to: string): Session[] {
  const out: Session[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    if (wd === 3 || wd === 6) out.push({ id: `g1_${d}`, groupId: 'g1', date: d, time: '17:00', kind: 'regular', attendance: { s1: { status: 'p', billable: true } }, updatedAt: 1 })
  }
  return out
}

// Oct 3 → Oct 28 is one month of 8 lessons (240), Oct 31 → Nov 25 the next, and a third runs from Nov 28.
const data = { academies: [nour], students: [mariam], groups: [g], sessions: lessons('2026-10-03', '2026-12-20') }

describe('Account', () => {
  it('shows what the month should come to and who to receive from', () => {
    renderApp('/academies', data, { now: NOW })
    expect(screen.getByRole('region', { name: 'حساب ديسمبر' })).toHaveTextContent('المفروض تكسب في ديسمبر')
    const row = screen.getByRole('button', { name: /النور/ }).closest('li')!
    expect(row).toHaveTextContent('٤٨٠ جنيه')
    expect(row).toHaveTextContent('شهرين خلصوا لـمريم')
    expect(screen.queryByRole('link', { name: /ابدأ حساب كل طالب/ })).not.toBeInTheDocument()
  })

  it('records money, which pays the oldest month first', async () => {
    const { repos } = renderApp('/payments/new?payer=a1', data, { now: NOW })
    const amount = screen.getByLabelText('المبلغ بالجنيه')
    expect(amount).toHaveValue('480')
    await userEvent.clear(amount)
    await userEvent.type(amount, '300')
    const cover = screen.getByRole('region', { name: 'المبلغ هيغطي' })
    expect(within(cover).getAllByRole('listitem')[0]).toHaveTextContent('٢٤٠ جنيه')
    expect(within(cover).getAllByRole('listitem')[1]).toHaveTextContent('جزء منه')
    await userEvent.click(screen.getByRole('button', { name: 'سجّل' }))
    expect(repos.payments.all()[0]).toMatchObject({ payerKey: 'a1', amount: 300, currency: 'جنيه', ledger: true })
  })

  it('is frozen at zero until a student is started, then counts from that day', async () => {
    const frozen = { ...data, students: [{ ...mariam, ledgerFresh: undefined }] }
    const { repos } = renderApp('/academies', frozen, { now: NOW })
    expect(screen.getByRole('link', { name: /ابدأ حساب كل طالب من أول شهره الجديد/ })).toHaveAttribute('href', '/academies/start')
    expect(screen.queryByRole('button', { name: /النور/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /ابدأ حساب كل طالب/ }))
    const row = screen.getByText('مريم').closest('li')!
    fireEvent.change(within(row).getByLabelText('يوم بداية حساب مريم'), { target: { value: '2026-10-31' } })
    await userEvent.click(within(row).getByRole('button', { name: 'ابدأ' }))
    expect(repos.students.all()[0].ledgerFresh).toBe('2026-10-31')
    expect(screen.getByText('مريم').closest('li')).toHaveTextContent('بدأ من')
  })
})
