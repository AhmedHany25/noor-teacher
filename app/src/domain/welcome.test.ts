import { describe, expect, it } from 'vitest'
import { firstLesson, welcomeText } from './welcome'

const SAT = '2026-12-19'

describe('firstLesson', () => {
  it('skips a slot today that already started', () => {
    const slots = [
      { weekday: 6 as const, time: '16:00' },
      { weekday: 2 as const, time: '16:00' },
    ]
    expect(firstLesson(slots, SAT, '20:00')).toEqual({ date: '2026-12-22', time: '16:00' })
    expect(firstLesson(slots, SAT, '10:00')).toEqual({ date: SAT, time: '16:00' })
  })
})

describe('welcomeText', () => {
  it("names the family's own day when a late lesson is after midnight for them", () => {
    const text = welcomeText({ id: 's', name: 'سلمى', phone: null, slots: [{ weekday: 6, time: '23:30' }], first: { date: SAT, time: '23:30' }, tz: 'Asia/Riyadh' }, 'Africa/Cairo')
    expect(text).toContain('مواعيد الحصص: الأحد ١٢:٣٠ ص')
    expect(text).not.toContain('السبت')
  })

  it('keeps the teacher\'s days when the family is in the same zone', () => {
    const text = welcomeText({ id: 's', name: 'سلمى', phone: null, slots: [{ weekday: 6, time: '16:00' }], first: { date: SAT, time: '16:00' } }, 'Africa/Cairo')
    expect(text).toContain('مواعيد الحصص: السبت ٤:٠٠ م')
  })
})
