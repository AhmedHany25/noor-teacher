import { describe, expect, it } from 'vitest'
import { parseMeanings, surahFileUrl } from './meanings'

describe('word meanings', () => {
  it('reads the words and meanings of an ayah', () => {
    expect(parseMeanings('﴿ٱلۡمُعۡصِرَ ٰ\u2060تِ﴾: السُّحُبِ المُمْطِرَةِ.\n\n﴿ثَجَّاجࣰا﴾: منصَبًّا بِكَثْرِةٍ.', 14)).toEqual([
      { a: 14, word: 'ٱلۡمُعۡصِرَٰتِ', meaning: 'السُّحُبِ المُمْطِرَةِ' },
      { a: 14, word: 'ثَجَّاجࣰا', meaning: 'منصَبًّا بِكَثْرِةٍ' },
    ])
    expect(parseMeanings('', 3)).toEqual([])
  })

  it('reads one surah file', () => {
    expect(surahFileUrl('gharib', 'x', 78)).toMatch(/\/gharib\/ar\/x\/078\.json$/)
  })
})
