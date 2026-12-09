import { describe, expect, it } from 'vitest'
import { freeTimeFriendlyText, freeTimeText, intervalText, spokenSpan, weekPlan } from './freeTime'
import type { Group } from './schedule'

const g = (id: string, slots: Group['slots'], durationMin = 60, over: Partial<Group> = {}): Group => ({
  id,
  studentIds: ['s1'],
  startDate: '2026-11-01',
  slots,
  durationMin,
  pausedMonths: [],
  exceptions: {},
  archived: false,
  ...over,
})

const groups = [
  g('a', [
    { weekday: 6, time: '15:00' },
    { weekday: 2, time: '18:00' },
  ]), // Sat 3–4 pm, Tue 6–7 pm
  g('b', [{ weekday: 6, time: '15:30' }], 60), // overlaps on Saturday: 3:30–4:30
  g('c', [{ weekday: 6, time: '20:00' }], 30),
  g('old', [{ weekday: 0, time: '15:00' }], 60, { endDate: '2026-10-01' }),
]
const work = { from: '14:00', to: '23:00' }

describe('weekPlan', () => {
  const plan = weekPlan(groups, '2026-11-27', work)
  const sat = plan[0]

  it('starts the week on Saturday and merges overlapping lessons', () => {
    expect(sat.weekday).toBe(6)
    expect(sat.busy).toEqual([
      { from: 15 * 60, to: 16 * 60 + 30 },
      { from: 20 * 60, to: 20 * 60 + 30 },
    ])
    expect(sat.lessons).toBe(3)
    expect(sat.minutes).toBe(150)
  })

  it('finds the free gaps inside working hours', () => {
    expect(sat.free.map(intervalText)).toEqual(['٢:٠٠ م – ٣:٠٠ م', '٤:٣٠ م – ٨:٠٠ م', '٨:٣٠ م – ١١:٠٠ م'])
  })

  it('leaves out ended groups and treats an empty day as all free', () => {
    const sun = plan[1]
    expect(sun.weekday).toBe(0)
    expect(sun.busy).toEqual([])
    expect(sun.free.map(intervalText)).toEqual(['٢:٠٠ م – ١١:٠٠ م'])
  })

  it('ignores gaps shorter than half an hour', () => {
    const tight = weekPlan([g('x', [{ weekday: 6, time: '14:20' }], 60)], '2026-11-27', work)
    expect(tight[0].free.map(intervalText)).toEqual(['٣:٢٠ م – ١١:٠٠ م'])
  })
})

describe('the message to my teacher', () => {
  it('says times the way people talk', () => {
    expect(spokenSpan({ from: 18 * 60, to: 20 * 60 })).toBe('من ٦ لـ ٨ بالليل')
    expect(spokenSpan({ from: 17 * 60, to: 20 * 60 })).toBe('من ٥ العصر لـ ٨ بالليل')
    expect(spokenSpan({ from: 14 * 60, to: 17 * 60 + 30 })).toBe('من ٢ الضهر لـ ٥:٣٠ العصر')
    expect(spokenSpan({ from: 9 * 60, to: 11 * 60 })).toBe('من ٩ لـ ١١ الصبح')
    expect(spokenSpan({ from: 20 * 60, to: 1440 })).toBe('من ٨ لـ ١٢ بالليل')
  })

  it('greets, lists only the days with free time, and thanks', () => {
    const text = freeTimeFriendlyText(weekPlan(groups, '2026-11-27', work))
    const lines = text.split('\n')
    expect(lines[0]).toBe('السلام عليكم ورحمة الله وبركاته 🌿')
    expect(text).toContain('• *السبت*: من ٢ الضهر لـ ٣ العصر، ومن ٤:٣٠ العصر لـ ٨ بالليل، ومن ٨:٣٠ لـ ١١ بالليل')
    expect(lines.at(-1)).toBe('وجزاكم الله خيرًا 🤍')
    expect(text).not.toContain('مشغول')
  })
})

describe('freeTimeText', () => {
  it('lays the message out for WhatsApp: each day in bold with its free times under it, and the total', () => {
    const text = freeTimeText(weekPlan(groups, '2026-11-27', work))
    expect(text.startsWith('🗓️ *مواعيدي الفاضية*\n_بتوقيت مصر_\n\n')).toBe(true)
    expect(text).toContain('*السبت*\n▫️ من ٢:٠٠ م لـ ٣:٠٠ م\n▫️ من ٤:٣٠ م لـ ٨:٠٠ م\n▫️ من ٨:٣٠ م لـ ١١:٠٠ م\n\n')
    expect(text).toMatch(/\nالمجموع: .+ في الأسبوع$/)
  })
})
