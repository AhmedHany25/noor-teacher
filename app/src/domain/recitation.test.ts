import { describe, expect, it } from 'vitest'
import { ayahAudioUrl, muyassarUrl, plainTafsir, questionAyahs } from './recitation'

describe('reciter audio', () => {
  it('points at one file per ayah', () => {
    expect(ayahAudioUrl('Husary_128kbps', 78, 16)).toBe('https://everyayah.com/data/Husary_128kbps/078016.mp3')
  })

  it('plays the asked ayah with its answer, inside the surah', () => {
    expect(questionAyahs({ type: 'next', s: 78, a: 16 })).toEqual({
      s: 78,
      from: 16,
      to: 17,
    })
    expect(questionAyahs({ type: 'prev', s: 78, a: 16 })).toEqual({
      s: 78,
      from: 15,
      to: 16,
    })
    expect(questionAyahs({ type: 'four', s: 78, a: 38 })).toEqual({
      s: 78,
      from: 38,
      to: 40,
    })
    expect(questionAyahs({ type: 'name', s: 78, a: 5 })).toEqual({
      s: 78,
      from: 5,
      to: 5,
    })
    expect(questionAyahs({ type: 'cnt', s: 78 })).toBeNull()
  })
})

describe('التفسير الميسّر', () => {
  it('asks for one ayah and keeps only the words', () => {
    expect(muyassarUrl(78, 16)).toBe('https://api.quran.com/api/v4/tafsirs/16/by_ayah/78:16')
    expect(plainTafsir('<p>وأنزلنا&nbsp;من السحب</p> <sup>1</sup>')).toBe('وأنزلنا من السحب 1')
  })
})
