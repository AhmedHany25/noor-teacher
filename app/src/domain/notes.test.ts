import { describe, expect, it } from 'vitest'
import type { Session } from './attendance'
import { missingTasks, partRanges, taskFor, taskParts, taskText, suggestedStart, toggleWordMistake, wordMistakeCounts, type LessonNote, type Task } from './notes'

const ses = (date: string, note: LessonNote, sid = 's1'): Session => ({
  id: `g_${date}`,
  groupId: 'g',
  date,
  time: '17:00',
  kind: 'regular',
  attendance: { [sid]: { status: 'p', billable: true } },
  notes: { [sid]: note },
  updatedAt: 1,
})

describe('suggestedStart', () => {
  it('continues after the last memorised ayah', () => {
    const history = [ses('2026-11-06', { memorized: { from: { s: 2, a: 1 }, to: { s: 2, a: 10 } } })]
    expect(suggestedStart(history, 's1', '2026-11-13')).toEqual({ s: 2, a: 11 })
  })

  it('moves to the previous surah for a child memorising Juz Amma from the end', () => {
    const history = [
      ses('2026-11-06', { memorized: { from: { s: 114, a: 1 }, to: { s: 114, a: 6 } } }),
      ses('2026-11-13', { memorized: { from: { s: 113, a: 1 }, to: { s: 113, a: 5 } } }),
    ]
    expect(suggestedStart(history, 's1', '2026-11-20')).toEqual({ s: 112, a: 1 })
  })

  it('ignores this lesson and later ones, and other students', () => {
    const history = [
      ses('2026-11-06', { memorized: { from: { s: 2, a: 1 }, to: { s: 2, a: 10 } } }),
      ses('2026-11-13', { memorized: { from: { s: 2, a: 11 }, to: { s: 2, a: 20 } } }),
      ses('2026-11-10', { memorized: { from: { s: 50, a: 1 }, to: { s: 50, a: 5 } } }, 's2'),
    ]
    expect(suggestedStart(history, 's1', '2026-11-13')).toEqual({ s: 2, a: 11 })
  })

  it('has no suggestion without history', () => {
    expect(suggestedStart([], 's1', '2026-11-13')).toBeUndefined()
  })
})

describe('taskFor', () => {
  it('finds the most recent homework given before this lesson', () => {
    const history = [ses('2026-11-06', { homework: 'حفظ النبأ ١–١٠' }), ses('2026-11-09', { rating: 'good' }), ses('2026-11-13', { homework: 'مراجعة النبأ' })]
    expect(taskFor(history, { id: 's1' }, '2026-11-13')).toEqual({ date: '2026-11-06', text: 'حفظ النبأ ١–١٠' })
    expect(taskFor(history, { id: 's1' }, '2026-11-20')).toEqual({ date: '2026-11-13', text: 'مراجعة النبأ' })
    expect(taskFor(history, { id: 's1' }, '2026-11-06')).toBeUndefined()
  })
  it('prefers what the teacher wrote by hand, until a later lesson gives new homework', () => {
    const next = { memorize: { from: { s: 78, a: 1 }, to: { s: 78, a: 10 } }, recite: { from: { s: 79, a: 1 }, to: { s: 79, a: 46 } } }
    const history = [ses('2026-11-06', { homework: 'قديم' }), ses('2026-11-13', { next, homework: 'التجويد' })]
    const byHand = (date: string, text?: string) => ({ id: 's1', task: { date, ...(text ? { text } : {}) } })
    expect(taskFor(history, byHand('2026-11-10', 'بإيدي'), '2026-11-13')?.text).toBe('بإيدي')
    expect(taskFor(history, byHand('2026-11-10', 'بإيدي'), '2026-11-09')?.text).toBe('قديم')
    expect(taskText(taskFor(history, byHand('2026-11-13', 'بإيدي'), '2026-11-20')!)).toBe('الجديد النبأ ١–١٠، الماضي القريب النازعات كاملة، التجويد')
    expect(taskFor(history, byHand('2026-11-20'), '2026-11-20')).toBeUndefined()
  })
})

describe('word mistakes', () => {
  it('counts lessons with a mistake on each word, optionally skipping the current lesson', () => {
    const list = [
      ses('2026-11-01', {
        mistakes: [
          { s: 78, a: 5, w: 2, type: 'hifz' },
          { s: 78, a: 6, type: 'hifz' },
        ],
      }),
      ses('2026-11-08', { mistakes: [{ s: 78, a: 5, w: 2, type: 'tajweed' }] }),
    ]
    expect(wordMistakeCounts(list, 's1').get('78:5:2')).toBe(2)
    expect(wordMistakeCounts(list, 's1', 'g_2026-11-08').get('78:5:2')).toBe(1)
    expect(wordMistakeCounts(list, 's1').size).toBe(1)
    // Cleared by the teacher after the last of them: no line until a new mistake there.
    expect(wordMistakeCounts(list, 's1', undefined, { '78:5:2': '2026-12-31' }).size).toBe(0)
    expect(wordMistakeCounts(list, 's1', undefined, { '78:5:2': '2026-11-01' }).get('78:5:2')).toBe(1)
  })

  it('toggles a word: same type removes it, another type replaces it', () => {
    const m = { s: 78, a: 5, w: 2, type: 'hifz' as const }
    const one = toggleWordMistake([], m)
    expect(one).toEqual([m])
    expect(toggleWordMistake(one, { ...m, type: 'tajweed' })).toEqual([{ ...m, type: 'tajweed' }])
    expect(toggleWordMistake(one, m)).toEqual([])
  })
})

describe('repeatChecker', () => {
  const ses = (id: string, date: string, mistakes: { s: number; a: number; w?: number }[]) =>
    ({ id, groupId: 'g', date, time: '09:00', kind: 'regular', attendance: {}, notes: { st: { mistakes: mistakes.map((m) => ({ ...m, type: 'hifz' })) } }, updatedAt: 1 }) as never
  const sessions = [
    ses('a', '2026-12-01', [
      { s: 1, a: 2, w: 0 },
      { s: 1, a: 2, w: 1 },
    ]),
    ses('b', '2026-12-04', [{ s: 1, a: 2, w: 0 }]),
    ses('c', '2026-12-20', [{ s: 1, a: 5, w: 0 }]),
  ]
  it('counts earlier lessons only, each lesson once, by ayah or by word, from a number of times', async () => {
    const { repeatChecker, repeatRule } = await import('./notes')
    const byAyah = repeatChecker(sessions, 'st', '2026-12-10', repeatRule())
    expect(byAyah({ s: 1, a: 2, w: 3 })).toBe(true)
    expect(byAyah({ s: 1, a: 5, w: 0 })).toBe(false) // only in a later lesson
    const byWord = repeatChecker(sessions, 'st', '2026-12-10', repeatRule({ by: 'word', times: 2 }))
    expect(byWord({ s: 1, a: 2, w: 0 })).toBe(true)
    expect(byWord({ s: 1, a: 2, w: 1 })).toBe(false)
    expect(repeatChecker(sessions, 'st', '2026-12-10', repeatRule({ on: false }))({ s: 1, a: 2, w: 0 })).toBe(false)
    // The teacher's own mark always counts, even with the rule off.
    expect(repeatChecker(sessions, 'st', '2026-12-10', repeatRule({ on: false }))({ s: 9, a: 9, w: 0, repeated: true })).toBe(true)
  })
})

describe('joined words', () => {
  const m = (w: number, over = {}) => ({ s: 54, a: 15, w, type: 'hifz' as const, ...over })
  it('swallows the mistakes on both words, keeping their note, and leaves the others', async () => {
    const { joinWords, neighbourMistake } = await import('./notes')
    const list = [m(0), m(1, { note: 'إدغام' }), m(5)]
    expect(neighbourMistake(list, 54, 15, 1)).toEqual({ from: 0, to: 1 })
    expect(neighbourMistake(list, 54, 15, 5)).toBeUndefined()
    expect(joinWords(list, { s: 54, a: 15, from: 0, to: 1 })).toEqual([m(5), m(0, { w2: 1, note: 'إدغام' })])
  })
  it('marks each word on the mushaf but gathers them as one place', async () => {
    const { wordMistakeCounts } = await import('./notes')
    const { noteKinds, surahFocus, wordMarks } = await import('./tajweed')
    const sessions = [
      { id: 'x', groupId: 'g', date: '2026-12-12', time: '09:00', kind: 'regular', attendance: {}, updatedAt: 1, notes: { s1: { mistakes: [m(0, { w2: 1, note: 'إدغام' })] } } },
    ] as never
    expect([...wordMistakeCounts(sessions, 's1')]).toEqual([
      ['54:15:0', 1],
      ['54:15:1', 1],
    ])
    expect(surahFocus(wordMarks(sessions, 's1', noteKinds(undefined)), 54)).toMatchObject([{ kind: { text: 'إدغام' }, places: [{ a: 15, w: 0, w2: 1 }] }])
  })
})

describe('«المطلوب» not written', () => {
  const at = (date: string, sid: string, status: 'p' | 'a', note?: LessonNote): Session => ({
    id: `g_${date}`,
    groupId: 'g',
    date,
    time: '17:00',
    kind: 'regular',
    attendance: { [sid]: { status, billable: true } },
    ...(note ? { notes: { [sid]: note } } : {}),
    updatedAt: 1,
  })
  const st = (id: string, task?: Task & { date: string }) => ({ id, status: 'active', ...(task ? { task } : {}) })
  const r = { from: { s: 78, a: 1 }, to: { s: 78, a: 10 } }

  it('lists students who came and got nothing for next time', () => {
    const sessions = [at('2026-12-20', 's1', 'p'), at('2026-12-20', 's2', 'p', { next: { memorize: r } }), at('2026-12-21', 's3', 'a')]
    expect(missingTasks(sessions, [st('s1'), st('s2'), st('s3')], '2026-12-15', '2026-12-21').map((x) => x.student.id)).toEqual(['s1'])
  })

  it('counts «المطلوب» written by hand after the lesson, and only the latest lesson', () => {
    const sessions = [at('2026-12-18', 's1', 'p'), at('2026-12-20', 's1', 'p', { homework: 'التجويد' }), at('2026-12-20', 's2', 'p')]
    expect(missingTasks(sessions, [st('s1'), st('s2', { date: '2026-12-22', far: r })], '2026-12-15', '2026-12-21')).toEqual([])
  })
})

describe('several passages in a part of «المطلوب»', () => {
  it('keeps them in order and writes them all in the message', () => {
    const t = taskParts({
      far: [
        { from: { s: 103, a: 1 }, to: { s: 114, a: 6 } },
        { from: { s: 78, a: 1 }, to: { s: 84, a: 25 } },
      ],
      memorize: [{ from: { s: 78, a: 16 }, to: { s: 78, a: 20 } }],
    })
    expect(partRanges(t, 'far')).toHaveLength(2)
    expect(partRanges(t, 'recite')).toEqual([])
    expect(taskText(t)).toBe('الجديد النبأ ١٦–٢٠، الماضي البعيد من العصر لحد الناس ومن النبأ لحد الانشقاق')
  })
})

describe('recitePlan', () => {
  it('lists the passages asked for in the order they are recited', async () => {
    const { recitePlan, passageQuery } = await import('./notes')
    const plan = recitePlan({
      far: { from: { s: 103, a: 1 }, to: { s: 114, a: 6 } },
      memorize: { from: { s: 78, a: 16 }, to: { s: 78, a: 20 } },
      more: { far: [{ from: { s: 78, a: 1 }, to: { s: 84, a: 25 } }] },
    })
    expect(plan.map((x) => `${x.label}: ${x.text}`)).toEqual(['الجديد: النبأ ١٦–٢٠', 'الماضي البعيد: من العصر لحد الناس', 'الماضي البعيد: من النبأ لحد الانشقاق'])
    expect(passageQuery(plan[0].range)).toEqual({ s: '78', a: '16', to: '20' })
    expect(passageQuery(plan[1].range)).toEqual({ s: '103', a: '1' })
  })
})
