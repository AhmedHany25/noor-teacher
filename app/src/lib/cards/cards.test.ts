import { describe, expect, it } from 'vitest'
import { plain } from './common'
import { toneFor } from './index'

describe('lesson pictures', () => {
  it('picks calm colours from 13 years old unless the teacher chose otherwise', () => {
    expect(toneFor({})).toBe('playful')
    expect(toneFor({ age: 9 })).toBe('playful')
    expect(toneFor({ age: 15 })).toBe('calm')
    expect(toneFor({ age: 15, cardTone: 'playful' })).toBe('playful')
  })

  it('drops emoji in the calm colours', () => {
    expect(plain('بارك الله فيك 🌟', 'calm')).toBe('بارك الله فيك')
    expect(plain('بارك الله فيك 🌟', 'playful')).toBe('بارك الله فيك 🌟')
  })
})

describe('levelFor', () => {
  it('picks the level by the number of mistakes: gold, silver, bronze, then many', async () => {
    const { levelFor } = await import('./common')
    expect(levelFor(0)).toMatchObject({ mood: 'perfect', compare: 'اللهم بارك، مفيش ولا غلطة النهارده', design: 'hero-gold' })
    expect(levelFor(1)).toMatchObject({ mood: 'good', compare: 'أحسنت، بارك الله فيك', design: 'hero-silver' })
    expect(levelFor(3)).toMatchObject({ mood: 'good', compare: 'أحسنت، بس فيه أحسن من كده', design: 'hero-bronze' })
    expect(levelFor(6).design).toBe('hero-bronze')
    expect(levelFor(7)).toMatchObject({ mood: 'sad', face: 'sad', emoji: '⚠️', design: undefined })
  })
  it('shows the emoji inside the design unless switched off; the hero notebook starts without', async () => {
    const { levelFor, levelsFrom } = await import('./common')
    expect(levelFor(1)).toMatchObject({ emoji: '', face: 'none' })
    const levels = levelsFrom().map((l, i) => (i === 1 ? { ...l, showEmoji: true } : i === 3 ? { ...l, showEmoji: false } : l))
    expect(levelFor(1, { levels })).toMatchObject({ emoji: '🥈🎊🎆', face: 'happy' })
    expect(levelFor(9, { levels })).toMatchObject({ emoji: '', face: 'none' })
  })
  it('keeps the older settings: their words, «أحسنت» limit and sad face', async () => {
    const { levelFor } = await import('./common')
    expect(levelFor(3, { goodMax: 3, good: 'برافو' })).toMatchObject({ compare: 'برافو', design: 'hero-silver' })
    expect(levelFor(9, { sadFace: false, sad: 'ركّز' })).toMatchObject({ compare: 'ركّز', face: 'none', mood: 'good' })
  })
  it("uses the teacher's own levels, the last one for any number above", async () => {
    const { levelFor } = await import('./common')
    const levels = [
      { upTo: 4, text: 'كويس', emoji: '👍', face: 'none' as const },
      { upTo: 0, text: 'ممتاز', emoji: '🏆', face: 'happy' as const },
      { upTo: 10, text: 'لأ', emoji: '😟', face: 'sad' as const },
    ]
    expect(levelFor(0, { levels }).compare).toBe('ممتاز')
    expect(levelFor(4, { levels }).compare).toBe('كويس')
    expect(levelFor(40, { levels }).compare).toBe('لأ')
  })
})
