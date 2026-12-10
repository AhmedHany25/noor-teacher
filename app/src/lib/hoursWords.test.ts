import { describe, expect, it } from 'vitest'
import { hoursWords } from './format'

describe('hoursWords', () => {
  it('says hours the way people say them', () => {
    expect(hoursWords(30)).toBe('نص ساعة')
    expect(hoursWords(15)).toBe('ربع ساعة')
    expect(hoursWords(45)).toBe('٤٥ دقيقة')
    expect(hoursWords(60)).toBe('ساعة')
    expect(hoursWords(90)).toBe('ساعة ونص')
    expect(hoursWords(135)).toBe('ساعتين وربع')
    expect(hoursWords(190)).toBe('٣ ساعات و١٠ دقيقة')
  })
})
