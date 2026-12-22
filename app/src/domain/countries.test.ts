import { describe, expect, it } from 'vitest'
import { countryFromPhone } from './countries'

describe('countryFromPhone', () => {
  it('finds the country of an international number, and nothing for a local one', () => {
    expect(countryFromPhone('+966 55 123 4567')?.name).toBe('السعودية')
    expect(countryFromPhone('00971501234567')?.name).toBe('الإمارات')
    expect(countryFromPhone('+٢٠١٠١٢٣٤٥٦٧٨')?.name).toBe('مصر')
    expect(countryFromPhone('01012345678')).toBeUndefined()
  })
})
