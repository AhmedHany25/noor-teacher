import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import raw from '../../../public/quran.txt?raw'

vi.mock('../../lib/picFile', () => ({ picToDataUrl: async () => 'data:image/webp;base64,MINE', dataUrlBytes: (s: string) => s.length }))

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(raw))
})

describe('Illustrated tafsir', () => {
  it('shows the ready pictures of النبأ, opens one full screen and moves to the next', async () => {
    const user = userEvent.setup()
    renderApp('/tafsir-pics?s=78', {})
    expect(await screen.findByText(/٤٠ من ٤٠ آية ليها صور/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'اعرض صورة ١ للآية ١' }))
    const viewer = screen.getByRole('dialog', { name: 'التفسير المصوّر' })
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/tafsir/078/001.webp')
  })

  it('adds the teacher\'s picture and words, and goes back to the ready ones', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { repos } = renderApp('/tafsir-pics?s=78', {})
    const row = (await screen.findAllByRole('listitem'))[1] // آية ٢
    await user.upload(within(row).getByLabelText('اختار صورة للآية ٢'), new File(['x'], 'a.png', { type: 'image/png' }))
    await user.click(within(row).getByRole('button', { name: 'اكتب كلامك' }))
    await user.type(within(row).getByRole('textbox', { name: 'كلامك على الآية ٢' }), 'الخبر العظيم')
    await user.click(within(row).getByRole('button', { name: 'احفظ الكلام' }))
    let saved: unknown[] = []
    repos.tafsirPics.subscribe((l) => (saved = l), () => {})
    expect(saved).toEqual([expect.objectContaining({ id: '78:2', pics: ['/tafsir/078/002.webp', 'data:image/webp;base64,MINE'], text: 'الخبر العظيم' })])
    await user.click(within(row).getByRole('button', { name: 'رجّع الصور الجاهزة' }))
    repos.tafsirPics.subscribe((l) => (saved = l), () => {})
    expect(saved).toEqual([expect.objectContaining({ id: '78:2', text: 'الخبر العظيم' })])
    expect((saved[0] as { pics?: string[] }).pics).toBeUndefined()
  })

  it('opens the passage\'s pictures from the lesson\'s mushaf', async () => {
    const user = userEvent.setup()
    renderApp('/mushaf?s=78&a=1&to=3', {})
    await user.click(await screen.findByRole('button', { name: 'التفسير المصوّر' }))
    const viewer = screen.getByRole('dialog', { name: 'التفسير المصوّر' })
    expect(within(viewer).getByText('صورة ١ من ٣')).toBeInTheDocument()
    await user.click(within(viewer).getByRole('button', { name: 'اللي بعدها' }))
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/tafsir/078/002.webp')
  })
})
