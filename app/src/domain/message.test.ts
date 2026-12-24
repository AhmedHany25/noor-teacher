import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { compareText, parentMessage } from './message'
import { mistakeLog, previousMistakeCount, repeatedMistakes } from './notes'

describe('parentMessage', () => {
  it('names the marked word when it is known', () => {
    const text = parentMessage({
      name: 'يوسف',
      dateText: 'اليوم',
      status: 'p',
      note: {
        mistakes: [
          { s: 78, a: 1, w: 1, type: 'hifz' },
          { s: 78, a: 3, type: 'tajweed' },
        ],
      },
      wordOf: (s, a, w) => (s === 78 && a === 1 && w === 1 ? 'يَتَسَآءَلُونَ' : undefined),
    })
    expect(text).toContain(['⚠️ مواضع تحتاج تركيز: موضعين إجمالًا', '', '📌 سورة النبأ:', '١. آية ١: «يَتَسَآءَلُونَ»', '٢. آية ٣'].join('\n'))
    expect(text).not.toContain('حفظ)')
  })

  it('lists the places by surah in mushaf order, with the right reading and whole surahs to review', () => {
    const text = parentMessage({
      name: 'يوسف',
      dateText: 'اليوم',
      status: 'p',
      note: {
        mistakes: [
          { s: 78, a: 9, type: 'pronunciation', note: 'سُباتًا بضم السين' },
          { s: 1, a: 4, type: 'tajweed' },
          { s: 78, a: 2, type: 'hifz' },
        ],
        reviewSurahs: [114],
      },
    })
    expect(text).toContain(
      [
        '⚠️ مواضع تحتاج تركيز: ٣ مواضع إجمالًا',
        '',
        '📌 سورة الفاتحة:',
        '١. آية ٤',
        '',
        '📌 سورة النبأ:',
        '٢. آية ٢',
        '٣. آية ٩ ← ملاحظة: سُباتًا بضم السين',
        '',
        '🔁 سورة الناس كاملة تحتاج مراجعة',
      ].join('\n'),
    )
  })

  it('counts joined words as one place, and names a passage to review', () => {
    const text = parentMessage({
      name: 'يوسف',
      dateText: 'السبت، ١٢ ديسمبر',
      status: 'p',
      note: { mistakes: [{ s: 54, a: 15, w: 0, w2: 1, type: 'hifz', note: 'إدغام' }], reviewPassages: [{ s: 54, from: 9, to: 17 }] },
      wordOf: (_s, _a, w) => ['ولقد', 'تركناها'][w],
    })
    expect(text).toContain('مواضع تحتاج تركيز: موضع واحد إجمالًا')
    expect(text).toContain('١. آية ١٥: «ولقد تركناها» ← ملاحظة: إدغام')
    expect(text).toContain('إدغام (موضع واحد)')
    expect(text).toContain('🔁 سورة القمر من آية ٩ لآية ١٧ تحتاج مراجعة')
  })

  it('summarises a lesson the student attended', () => {
    const text = parentMessage({
      name: 'يوسف',
      dateText: 'الجمعة، ٢٧ نوفمبر',
      status: 'p',
      note: {
        memorized: { from: { s: 78, a: 11 }, to: { s: 78, a: 20 } },
        reviewed: { from: { s: 114, a: 1 }, to: { s: 113, a: 5 } },
        rating: 'very_good',
        homeworkStatus: 'partial',
        mistakes: [{ s: 78, a: 12, type: 'tajweed' }],
        homework: 'حفظ النبأ ٢١–٣٠',
        note: 'تحسن واضح في المخارج',
      },
    })
    expect(text.split('\n')).toEqual([
      'السلام عليكم ورحمة الله وبركاته',
      'تقرير حصة يوسف، الجمعة، ٢٧ نوفمبر',
      '',
      '✅ الحضور: حضر',
      '📖 الحفظ الجديد: النبأ ١١–٢٠ (١٠ آيات)',
      '🔁 المراجعة: من الناس لحد الفلق',
      '⭐ التقييم: جيد جدًا',
      '📝 الواجب السابق: جزء منه',
      '',
      '⚠️ مواضع تحتاج تركيز: موضع واحد إجمالًا',
      '',
      '📌 سورة النبأ:',
      '١. آية ١٢',
      '',
      '🏠 الواجب للحصة الجاية: حفظ النبأ ٢١–٣٠',
      '💬 ملاحظة: تحسن واضح في المخارج',
      '',
      'بارك الله في يوسف وزاده حرصًا 🌿',
    ])
  })

  it('keeps it short when nothing was noted', () => {
    expect(parentMessage({ name: 'عمر', dateText: 'السبت', status: 'p' })).toContain('✅ الحضور: حضر')
  })

  it('writes a kind note for an absence or an excuse', () => {
    expect(parentMessage({ name: 'عمر', dateText: 'السبت', status: 'a' })).toContain('افتقدنا عمر في حصة اليوم')
    expect(parentMessage({ name: 'عمر', dateText: 'السبت', status: 'e' })).toContain('تم تسجيل اعتذار عمر')
  })
})

describe('repeatedMistakes', () => {
  const ses = (date: string, mistakes: { s: number; a: number }[]): Session => ({
    id: date,
    groupId: 'g',
    date,
    time: '09:00',
    kind: 'regular',
    attendance: { s1: { status: 'p', billable: true } },
    notes: { s1: { mistakes: mistakes.map((m) => ({ ...m, type: 'hifz' as const })) } },
    updatedAt: 1,
  })

  it('lists ayahs that were mistakes in two or more lessons, most frequent first', () => {
    const sessions = [
      ses('1', [
        { s: 78, a: 12 },
        { s: 78, a: 5 },
      ]),
      ses('2', [{ s: 78, a: 12 }]),
      ses('3', [
        { s: 78, a: 12 },
        { s: 78, a: 5 },
      ]),
      ses('4', [{ s: 1, a: 2 }]),
    ]
    expect(repeatedMistakes(sessions, 's1')).toEqual([
      { s: 78, a: 12, count: 3 },
      { s: 78, a: 5, count: 2 },
    ])
  })
})

describe('mistakeLog', () => {
  const ses = (date: string, mistakes: { s: number; a: number }[], reviewSurahs?: number[]): Session => ({
    id: date,
    groupId: 'g',
    date,
    time: '09:00',
    kind: 'regular',
    attendance: { s1: { status: 'p', billable: true } },
    notes: { s1: { mistakes: mistakes.map((m) => ({ ...m, type: 'hifz' as const })), reviewSurahs } },
    updatedAt: 1,
  })

  it('lists earlier lessons newest first, optionally for one surah, without the current lesson', () => {
    const sessions = [
      ses('2026-11-01', [
        { s: 78, a: 5 },
        { s: 1, a: 2 },
      ]),
      ses('2026-11-08', [{ s: 1, a: 3 }], [78]),
      ses('2026-11-15', [{ s: 78, a: 1 }]),
    ]
    expect(mistakeLog(sessions, 's1', { surah: 78, skipSessionId: '2026-11-15' })).toEqual([
      { sessionId: '2026-11-08', date: '2026-11-08', mistakes: [], reviewSurahs: [78], reviewPassages: [] },
      { sessionId: '2026-11-01', date: '2026-11-01', mistakes: [{ s: 78, a: 5, type: 'hifz' }], reviewSurahs: [], reviewPassages: [] },
    ])
    expect(mistakeLog(sessions, 's1').map((e) => e.date)).toEqual(['2026-11-15', '2026-11-08', '2026-11-01'])
  })
})

describe('comparing with the last lesson', () => {
  it('praises fewer mistakes and asks for focus on more', () => {
    expect(compareText(6, 3)).toBe('الحصة اللي فاتت ٦ مواضع، النهارده ٣ مواضع: تحسّن واضح 👏')
    expect(compareText(2, 2)).toBe('نفس عدد الحصة اللي فاتت (موضعين)، نكمّل تركيز 💪')
    expect(compareText(1, 4)).toContain('محتاجين تركيز أكتر')
    expect(compareText(undefined, 4)).toBeUndefined()
    const text = parentMessage({ name: 'يوسف', dateText: 'اليوم', status: 'p', note: { mistakes: [{ s: 1, a: 2, type: 'hifz' }] }, previous: 3 })
    expect(text).toContain('📊 الحصة اللي فاتت ٣ مواضع، النهارده موضع واحد: تحسّن واضح 👏')
  })

  it('counts the mistakes of the last attended lesson', () => {
    const ses = (date: string, status: 'p' | 'a', n: number): Session => ({
      id: date,
      groupId: 'g',
      date,
      time: '09:00',
      kind: 'regular',
      attendance: { s1: { status, billable: true } },
      notes: n ? { s1: { mistakes: Array.from({ length: n }, (_, i) => ({ s: 1, a: i + 1, type: 'hifz' as const })) } } : undefined,
      updatedAt: 1,
    })
    const list = [ses('2026-11-01', 'p', 5), ses('2026-11-08', 'p', 0), ses('2026-11-15', 'a', 0)]
    expect(previousMistakeCount(list, 's1', '2026-11-20')).toBe(0)
    expect(previousMistakeCount(list, 's1', '2026-11-05')).toBe(5)
    expect(previousMistakeCount(list, 's1', '2026-11-01')).toBeUndefined()
  })
})
