/** Lesson pictures of the mistakes to send the student on WhatsApp: built-in designs and the teacher's own. */
import { fillName, type CardBase, type CardDesign } from '../../domain/cardDesign'
import { mushafCard } from './mushaf'
import { notebook } from './notebook'
import { photoCard } from './photo'
import { stars } from './stars'
import { heroCard, type Medal } from './hero'
import { render, type CardInput, type Layout, type Tone } from './common'

export type { CardInput, CardLevel, FaceKind, Tone, Verdicts } from './common'
export { DEFAULT_VERDICTS, REPEATED, levelFor, levelsFrom } from './common'

export type CardStyle = 'notebook' | 'stars' | 'mushaf' | 'hero-gold' | 'hero-silver' | 'hero-bronze'

export const CARD_STYLES: { id: CardStyle; label: string }[] = [
  { id: 'notebook', label: 'مفكرة' },
  { id: 'stars', label: 'شهادة نجوم (مفيش غلطات)' },
  { id: 'mushaf', label: 'مصحف' },
  { id: 'hero-gold', label: 'مفكرة البطل 🥇' },
  { id: 'hero-silver', label: 'مفكرة البطل 🥈' },
  { id: 'hero-bronze', label: 'مفكرة البطل 🥉' },
]

const isHero = (d: string): d is `hero-${Medal}` => d.startsWith('hero-')

export const TONES: { id: Tone; label: string }[] = [
  { id: 'playful', label: 'ألوان مرحة' },
  { id: 'calm', label: 'ألوان هادية' },
]

const LAYOUTS: Record<CardBase, Layout> = { notebook, stars, mushaf: mushafCard, photo: photoCard }

/** Calm colours from 13 years old, playful for younger students or when the age is not known; the teacher can switch. */
export function toneFor(student: { age?: number; cardTone?: Tone }): Tone {
  if (student.cardTone) return student.cardTone
  return student.age && student.age >= 13 ? 'calm' : 'playful'
}

function loadImage(src: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(undefined)
    img.src = src
  })
}

/** Draws the picture in a built-in design, or in one of the teacher's own designs. */
export async function studentCard(design: CardStyle | CardDesign, input: CardInput): Promise<Blob | null> {
  // The hero notebook has its own medal and child, so no strip of emoji on top.
  if (typeof design === 'string' && isHero(design)) return render(heroCard, { ...input, emoji: undefined, face: undefined, image: await loadImage(`/cards/${design}.webp`) })
  // No mistakes: the star certificate (unless the level picks another design). With mistakes: never (it is a celebration).
  if (input.mood === 'perfect') return render(stars, input)
  if (typeof design === 'string') return render(LAYOUTS[design === 'stars' ? 'notebook' : design], input)
  const own: CardInput = {
    ...input,
    title: design.title?.trim() ? fillName(design.title.trim(), input.name) : undefined,
    closing: design.closing?.trim() ? fillName(design.closing.trim(), input.name) : undefined,
    color: design.color,
    stickers: design.stickers,
    place: design.place,
    panel: design.panel,
    image: design.photo ? await loadImage(design.photo) : undefined,
  }
  return render(LAYOUTS[design.base === 'stars' ? 'notebook' : design.base], own)
}
