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
    const block = screen.getByRole('region', { name: 'التصميمات' })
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
    await userEvent.click(within(ladder).getByRole('radio', { name: /مصحف/ }))
    await userEvent.click(within(ladder).getByRole('button', { name: 'أكتر' }))
    let saved: { cardVerdicts?: { levels?: unknown[] } } = {}
    repos.profile.subscribe((p) => (saved = p))()
    expect(saved.cardVerdicts?.levels?.[1]).toMatchObject({ upTo: 3, design: 'mushaf' })
  })

  it('is reached from the lessons part of Settings, with a row straight to the repeated-mistake rule', async () => {
    renderApp('/settings')
    const lessons = screen.getByRole('region', { name: 'الحصص' })
    expect(within(lessons).getByRole('link', { name: /صورة الأخطاء/ })).toHaveAttribute('href', '/designs')
    expect(within(lessons).getByRole('link', { name: /الغلطة المتكررة/ })).toHaveAttribute('href', '/designs#repeat')
  })
})

describe('designs on the picture page', () => {
  it('gives each design to one level only, and deletes an own design after asking', async () => {
    const mine: CardDesign = { id: 'd1', name: 'رمضان', base: 'notebook', color: '#8a5cd6' }
    const { repos } = renderApp('/designs', { cardDesigns: [mine] })
    const ladder = screen.getByRole('region', { name: 'حسب عدد الغلطات' })
    await userEvent.click(within(ladder).getAllByRole('button', { expanded: false })[1])
    // Gold is the no-mistakes level's: it cannot be picked here too.
    expect(within(ladder).getByRole('radio', { name: /مفكرة البطل 🥇/ })).toBeDisabled()
    expect(within(ladder).getByRole('radio', { name: /رمضان/ })).toBeEnabled()

    const list = screen.getByRole('list', { name: 'تصميماتك' })
    await userEvent.click(within(list).getByRole('button', { name: 'حذف رمضان' }))
    await userEvent.click(within(list).getByRole('button', { name: 'أيوه، احذفه' }))
    expect(repos.cardDesigns.all()).toEqual([])
  })

  it('sets when a mistake is repeated', async () => {
    const { repos } = renderApp('/designs')
    const sec = screen.getByRole('region', { name: 'الغلطة المتكررة' })
    await userEvent.click(within(sec).getByRole('radio', { name: 'نفس الكلمة' }))
    await userEvent.click(within(sec).getByRole('button', { name: 'أكتر' }))
    let saved: { repeatRule?: unknown } = {}
    repos.profile.subscribe((p) => (saved = p))()
    expect(saved.repeatRule).toMatchObject({ by: 'word', times: 2 })
  })
})
