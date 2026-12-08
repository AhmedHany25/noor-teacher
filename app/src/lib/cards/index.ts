/** Lesson pictures to send on WhatsApp: three designs for the student, and a tidy report for the parents. */
import { mushafCard } from './mushaf'
import { notebook } from './notebook'
import { parentCard } from './parent'
import { stars } from './stars'
import { render, type CardInput, type Tone } from './common'

export type { CardInput, Tone } from './common'

export type CardStyle = 'notebook' | 'stars' | 'mushaf'

export const CARD_STYLES: { id: CardStyle; label: string }[] = [
  { id: 'notebook', label: 'مفكرة' },
  { id: 'stars', label: 'شهادة نجوم' },
  { id: 'mushaf', label: 'مصحف' },
]

export const TONES: { id: Tone; label: string }[] = [
  { id: 'playful', label: 'ألوان مرحة' },
  { id: 'calm', label: 'ألوان هادية' },
]

/** Calm colours from 13 years old, playful for younger students or when the age is not known; the teacher can switch. */
export function toneFor(student: { age?: number; cardTone?: Tone }): Tone {
  if (student.cardTone) return student.cardTone
  return student.age && student.age >= 13 ? 'calm' : 'playful'
}

export function studentCard(style: CardStyle, input: CardInput): Promise<Blob | null> {
  return render(style === 'stars' ? stars : style === 'mushaf' ? mushafCard : notebook, input)
}

export function parentPicture(input: CardInput): Promise<Blob | null> {
  return render(parentCard, { ...input, tone: 'calm' }, 800)
}
