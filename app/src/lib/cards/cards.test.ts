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
