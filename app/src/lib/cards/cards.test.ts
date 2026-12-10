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

describe('verdictFor', () => {
  it('picks the words by the number of mistakes', async () => {
    const { verdictFor } = await import('./common')
    expect(verdictFor(0)).toEqual({ mood: 'perfect', text: 'اللهم بارك، مفيش ولا غلطة النهارده' })
    expect(verdictFor(1).text).toBe('أحسنت، بارك الله فيك')
    expect(verdictFor(2).mood).toBe('good')
    expect(verdictFor(3)).toEqual({ mood: 'ok', text: 'أحسنت، بس فيه أحسن من كده' })
    expect(verdictFor(4)).toEqual({ mood: 'sad', text: 'ركّز على المواضع دي، ومحتاجين تركيز أكتر من كده' })
    // The teacher's own words and limit.
    expect(verdictFor(3, { goodMax: 3, good: 'برافو' })).toEqual({ mood: 'good', text: 'برافو' })
  })
})
