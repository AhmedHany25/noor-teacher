import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

const section = () => within(screen.getByRole('region', { name: 'تذكير من غير نت' }))

describe('reminders without internet', () => {
  it('asks the sender for its address, then takes the two calendar ids', async () => {
    const { repos } = renderApp('/settings')
    await userEvent.click(section().getByRole('button', { name: 'ابدأ الإعداد' }))
    expect(repos.profileNow().calendar).toEqual({ wanted: true })
    await userEvent.type(section().getByLabelText('معرّف تقويم الحصص'), ' abc@group.calendar.google.com ')
    await userEvent.click(section().getByRole('button', { name: 'حفظ معرّف تقويم الحصص' }))
    expect(repos.profileNow().calendar).toMatchObject({ lessons: 'abc@group.calendar.google.com' })
  })

  it('refuses the main calendar and the same calendar twice', async () => {
    const { repos } = renderApp('/settings', { profile: { calendar: { wanted: true, lessons: 'abc@group.calendar.google.com' } } })
    const input = section().getByLabelText('معرّف تقويم الالتزامات')
    await userEvent.type(input, 'me@gmail.com')
    await userEvent.click(section().getByRole('button', { name: 'حفظ معرّف تقويم الالتزامات' }))
    expect(section().getByText(/ماينفعش تقويمك الأساسي/)).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, 'abc@group.calendar.google.com')
    await userEvent.click(section().getByRole('button', { name: 'حفظ معرّف تقويم الالتزامات' }))
    expect(section().getByText(/ده معرّف التقويم التاني/)).toBeInTheDocument()
    expect(repos.profileNow().calendar?.commitments).toBeUndefined()
  })

  it('says what is wrong, or that it works', () => {
    const calendar = { wanted: true, lessons: 'abc@group.calendar.google.com' }
    renderApp('/settings', { profile: { calendar, calendarStatus: { email: 'x@y', problem: 'read-only' } } })
    expect(section().getByRole('status')).toHaveTextContent('متشارك للقراية بس')
  })
})
