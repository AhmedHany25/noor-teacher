import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { surahName } from '../domain/quran'

/** Picks a surah with the surah picker labelled `label` inside `scope`: opens it, searches, taps the result. */
export async function pickSurah(scope: HTMLElement, label: string, n: number) {
  await userEvent.click(within(scope).getByRole('button', { name: label }))
  const dialog = screen.getByRole('dialog', { name: label })
  await userEvent.type(within(dialog).getByLabelText('دوّر على سورة'), String(n))
  await userEvent.click(within(dialog).getAllByRole('option').find((o) => o.textContent?.includes(surahName(n)))!)
}
