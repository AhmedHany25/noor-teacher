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
    expect(levelFor(0)).toMatchObject({ mood: 'perfect', compare: 'اللهم بارك، مفيش ولا غلطة النهارده', emoji: '🥇🏅🏆🎆🎇🎊', face: 'happy' })
    expect(levelFor(1)).toMatchObject({ mood: 'good', compare: 'أحسنت، بارك الله فيك', emoji: '🥈🎊🎆', face: 'happy' })
    expect(levelFor(2).emoji).toBe('🥈🎊🎆')
    expect(levelFor(3)).toMatchObject({ mood: 'good', compare: 'أحسنت، بس فيه أحسن من كده', emoji: '🥉', face: 'none' })
    expect(levelFor(6).emoji).toBe('🥉')
    expect(levelFor(7)).toMatchObject({ mood: 'sad', face: 'sad' })
  })
  it('keeps the older settings: their words, «أحسنت» limit and sad face', async () => {
    const { levelFor } = await import('./common')
    expect(levelFor(3, { goodMax: 3, good: 'برافو' })).toMatchObject({ compare: 'برافو', emoji: '🥈🎊🎆' })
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
