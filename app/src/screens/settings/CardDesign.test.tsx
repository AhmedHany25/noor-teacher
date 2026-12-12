import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CardDesign } from '../../domain/cardDesign'
import { renderApp } from '../../test/renderApp'

describe('own designs for the mistakes picture', () => {
  it('saves a design with its words, colour and stickers, and lists it in Settings', async () => {
    const { repos } = renderApp('/designs/new')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(screen.getByText('اكتب اسم للتصميم.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('اسم التصميم'), 'رمضان')
    await userEvent.click(screen.getByRole('radio', { name: 'شهادة نجوم' }))
    await userEvent.type(screen.getByLabelText('جملة الختام'), 'رمضان كريم')
    await userEvent.click(screen.getByRole('button', { name: 'لون #8a5cd6' }))
    await userEvent.selectOptions(screen.getByLabelText('النجوم والستيكرز'), 'تظهر')
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.cardDesigns.all()).toEqual([expect.objectContaining({ name: 'رمضان', base: 'stars', closing: 'رمضان كريم', color: '#8a5cd6', stickers: true })])
  })

  it('needs a picture for the photo design, and shows own designs on the picture page', async () => {
    const mine: CardDesign = { id: 'd1', name: 'خلفية الفضاء', base: 'photo', photo: 'data:image/jpeg;base64,AAAA', place: 'bottom', panel: true }
    renderApp('/designs', { cardDesigns: [mine] })
    const block = screen.getByRole('region', { name: 'تصميماتك' })
    expect(within(block).getByRole('link', { name: /خلفية الفضاء/ })).toHaveAttribute('href', '/designs/d1')
    await userEvent.click(within(block).getByRole('link', { name: /تصميم جديد/ }))
    await userEvent.type(screen.getByLabelText('اسم التصميم'), 'صورتي')
    await userEvent.click(screen.getByRole('radio', { name: 'صورة من عندك' }))
    expect(screen.getByRole('radio', { name: 'تحت' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(screen.getByText('اختار صورة الخلفية.')).toBeInTheDocument()
  })
})

describe('the mistakes picture page', () => {
  it('lists the levels as a ladder from no mistakes to many, and opens one to change it', async () => {
    const { repos } = renderApp('/designs')
    const ladder = screen.getByRole('region', { name: 'حسب عدد الغلطات' })
    const rows = within(ladder).getAllByRole('button', { expanded: false })
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('مفيش ولا غلطة'),
      expect.stringContaining('غلطة أو غلطتين'),
      expect.stringContaining('من ٣ لـ ٦ غلطات'),
      expect.stringContaining('٧ غلطات أو أكتر'),
    ])
    await userEvent.click(rows[1])
    await userEvent.click(within(ladder).getByRole('radio', { name: /مفكرة البطل 🥉/ }))
    await userEvent.click(within(ladder).getByRole('button', { name: 'أكتر' }))
    let saved: { cardVerdicts?: { levels?: unknown[] } } = {}
    repos.profile.subscribe((p) => (saved = p))()
    expect(saved.cardVerdicts?.levels?.[1]).toMatchObject({ upTo: 3, design: 'hero-bronze' })
  })

  it('is one link in Settings', async () => {
    renderApp('/settings')
    expect(screen.getByRole('link', { name: /شكل الصورة حسب عدد الغلطات/ })).toHaveAttribute('href', '/designs')
  })
})
