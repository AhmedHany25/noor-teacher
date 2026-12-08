/**
 * The teacher's own designs for the mistakes picture: a built-in design with their words and colour,
 * or their own background picture with the mistakes written on it. Kept in users/{uid}/cardDesigns.
 */
export type CardBase = 'notebook' | 'stars' | 'mushaf' | 'photo'
export type TextPlace = 'top' | 'middle' | 'bottom'

export type CardDesign = {
  id: string
  name: string
  base: CardBase
  /** The heading; «{الاسم}» becomes the student's name. Empty = the design's own heading. */
  title?: string
  /** The closing line; «{الاسم}» becomes the student's name. */
  closing?: string
  /** The main colour (frame, circles, marks), as #rrggbb. */
  color?: string
  /** Stars and stickers: on, off, or as the colours of the student's age (undefined). */
  stickers?: boolean
  /** The background picture (a small JPEG data URL), for the photo design. */
  photo?: string
  /** Where the writing sits on the picture. */
  place?: TextPlace
  /** A light panel behind the writing so it reads on any picture. */
  panel?: boolean
}

export type CardDesignInput = Omit<CardDesign, 'id'>

export const NAME_FIELD = '{الاسم}'

export const fillName = (text: string, name: string) => text.split(NAME_FIELD).join(name)

export const BASE_TEXT: Record<CardBase, string> = { notebook: 'مفكرة', stars: 'شهادة نجوم', mushaf: 'مصحف', photo: 'صورة من عندك' }

export const PLACE_TEXT: Record<TextPlace, string> = { top: 'فوق', middle: 'في النص', bottom: 'تحت' }

/** Colours offered in the design form; any other colour can be picked too. */
export const DESIGN_COLORS = ['#e0524d', '#f2b632', '#1d7a5f', '#2f6fd6', '#8a5cd6', '#e86aa0', '#23305a']

export function validateDesign(d: CardDesignInput): string | undefined {
  if (!d.name.trim()) return 'اكتب اسم للتصميم.'
  if (d.base === 'photo' && !d.photo) return 'اختار صورة الخلفية.'
  return undefined
}
