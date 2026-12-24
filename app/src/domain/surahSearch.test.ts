import { describe, expect, it } from 'vitest'
import { searchSurahs } from './surahSearch'

describe('searchSurahs', () => {
  it('finds a surah by its name, with or without «ال» and hamza', () => {
    expect(searchSurahs('النبأ')[0]).toBe(78)
    expect(searchSurahs('نبا')[0]).toBe(78)
    expect(searchSurahs('سورة الإخلاص')[0]).toBe(112)
    expect(searchSurahs('الاخلاص')[0]).toBe(112)
  })
  it('finds it by another name children use', () => {
    expect(searchSurahs('عم')[0]).toBe(78)
    expect(searchSurahs('تبارك')[0]).toBe(67)
  })
  it('finds it by its number, in either digits', () => {
    expect(searchSurahs('78')[0]).toBe(78)
    expect(searchSurahs('١١٤')[0]).toBe(114)
  })
  it('puts names starting with what was typed first', () => {
    const r = searchSurahs('ال')
    expect(r.length).toBe(114)
    expect(searchSurahs('فل')[0]).toBe(113)
  })
})
