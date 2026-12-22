import { describe, expect, it } from 'vitest'
import { parseGoTo } from './goTo'

describe('روح لـ', () => {
  it('finds a surah by name, with or without «ال», marks or «سورة», and an ayah', () => {
    expect(parseGoTo('النبأ ١٦')).toEqual({ s: 78, a: 16 })
    expect(parseGoTo('نبا')).toEqual({ s: 78, a: 1 })
    expect(parseGoTo('سورة الملك')).toEqual({ s: 67, a: 1 })
    expect(parseGoTo('الفاتحة 9')).toEqual({ s: 1, a: 7 })
  })
  it('opens a Madinah page or a juz', () => {
    expect(parseGoTo('صفحة ٥٨٢')).toEqual({ s: 78, a: 1 })
    expect(parseGoTo('604')).toEqual({ s: 112, a: 1 })
    expect(parseGoTo('جزء ٣٠')).toEqual({ s: 78, a: 1 })
  })
  it('says why when it cannot', () => {
    expect(parseGoTo('صفحة ٧٠٠')).toEqual({ error: 'الصفحات من ١ لـ ٦٠٤' })
    expect(parseGoTo('جزء ٤٠')).toEqual({ error: 'الأجزاء من ١ لـ ٣٠' })
    expect(parseGoTo('كلام')).toHaveProperty('error')
    expect(parseGoTo('  ')).toBeUndefined()
  })
})
