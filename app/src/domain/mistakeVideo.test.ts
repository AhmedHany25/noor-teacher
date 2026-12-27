import { afterEach, describe, expect, it } from 'vitest'
import {
  firstName,
  videoLookFor,
  audioUrl,
  partsRead,
  readings,
  readWindow,
  savedVideoChoice,
  saveVideoChoice,
  sceneAt,
  soundEnd,
  timesText,
  TIMING,
  videoAyahs,
  videoPlan,
  videoVoice,
  wordPieces,
  wordSpan,
} from './mistakeVideo'

describe('the mistakes video', () => {
  it('calls the child by the first name, two words for «عبد الرحمن»', () => {
    expect(firstName('يوسف أحمد')).toBe('يوسف')
    expect(firstName(' عبد الرحمن محمد ')).toBe('عبد الرحمن')
    expect(firstName('أبو بكر سالم')).toBe('أبو بكر')
    expect(firstName('عبد')).toBe('عبد')
  })

  it("keeps each student's look; the first time young children get the blue sky", () => {
    expect(videoLookFor({})).toBe('blue')
    expect(videoLookFor({ age: 8 })).toBe('blue')
    expect(videoLookFor({ age: 15 })).toBe('green')
    expect(videoLookFor({ age: 8, cardTone: 'calm' })).toBe('green')
    expect(videoLookFor({ age: 15, videoLook: 'blue' })).toBe('blue')
  })


  afterEach(() => localStorage.clear())

  it('offers the voices whose words can be cut; the first time it takes the mushaf’s reciter if it is one of them', () => {
    expect(videoVoice('Alafasy_128kbps')).toMatchObject({ qc: 7 })
    expect(videoVoice('Minshawy_Teacher_128kbps')).toMatchObject({ qdc: 168, kids: true })
    expect(videoVoice('Ayman_Sowaid_64kbps').id).toBe('Husary_Muallim_128kbps')
    localStorage.setItem('noor-reciter', 'Minshawy_Teacher_128kbps')
    expect(savedVideoChoice()).toEqual({ voice: 'Minshawy_Teacher_128kbps', reps: 3 })
    saveVideoChoice({ voice: 'Alafasy_128kbps', reps: 5 })
    expect(savedVideoChoice()).toEqual({ voice: 'Alafasy_128kbps', reps: 5 })
    localStorage.setItem('noor-mistake-video', JSON.stringify({ voice: 'gone', reps: 40 }))
    expect(savedVideoChoice()).toEqual({ voice: 'Minshawy_Teacher_128kbps', reps: 3 })
    expect([1, 2, 3, 10].map(timesText)).toEqual(['مرة واحدة', 'مرتين', '٣ مرات', '١٠ مرات'])
  })

  it('reads quran.com’s three kinds of recording address', () => {
    expect(audioUrl('//mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/078014.mp3')).toBe(
      'https://mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/078014.mp3',
    )
    expect(audioUrl('Alafasy/mp3/078014.mp3')).toBe('https://verses.quran.com/Alafasy/mp3/078014.mp3')
    expect(audioUrl('https://x.org/a.mp3')).toBe('https://x.org/a.mp3')
  })

  it('groups the mistakes by ayah, in mushaf order, and counts the same words once', () => {
    const ayahs = videoAyahs([
      { s: 78, a: 17, w: 3, type: 'tajweed', note: 'مد حركتين' },
      { s: 78, a: 14, w: 2, type: 'tajweed', note: 'غنة' },
      { s: 78, a: 14, w: 0, w2: 1, type: 'hifz' },
      { s: 78, a: 14, w: 2, type: 'pronunciation', note: 'القاف' },
      { s: 78, a: 14, w: 2, type: 'tajweed', note: 'غنة' },
      { s: 78, a: 20, type: 'hifz', note: 'نسيها' },
      { s: 78, a: 20, type: 'hifz' },
    ])
    expect(ayahs).toEqual([
      { s: 78, a: 14, whole: false, words: [{ from: 0, to: 1 }, { from: 2, to: 2, note: 'غنة، القاف' }] },
      { s: 78, a: 17, whole: false, words: [{ from: 3, to: 3, note: 'مد حركتين' }] },
      // The note written on the ayah as a whole shows too.
      { s: 78, a: 20, whole: true, words: [], notes: ['نسيها'] },
    ])
  })

  it('cuts a word from the ayah’s recording, and guesses a word quran.com has no timing for', () => {
    const seg = [
      [0, 1, 0, 1000],
      [1, 2, 1010, 2000],
      [3, 4, 3010, 4000],
    ]
    expect(wordSpan(seg, 4, 1, 1, 5)).toEqual({ start: 0.98, end: 2.07 })
    // The third word has no timing: it is the gap between the second and the fourth.
    expect(wordSpan(seg, 4, 2, 2, 5)).toEqual({ start: 1.97, end: 3.08 })
    // Two words read together, and the last one to the end of the recording.
    expect(wordSpan(seg, 4, 0, 1, 5)).toEqual({ start: 0, end: 2.07 })
    expect(wordSpan([], 4, 1, 1, 5)).toBeUndefined()
  })

  it('ends the ayah where the sheikh stops reading, not after the silence left for the student', () => {
    const samples = new Float32Array(100 * 10) // 10 seconds at 100 samples a second
    samples.fill(0.3, 0, 400) // reading for 4 seconds, then silence
    samples[700] = 0.005 // a faint noise in the silence does not count
    expect(soundEnd(samples, 100)).toBe(4.34)
    expect(soundEnd(new Float32Array(500), 100)).toBe(5)
  })

  it('finds the sheikh’s word and then the children’s, when they repeat each ayah after him', () => {
    // النبأ ١ in المنشاوي مع الأطفال: he reads the two words, then they do.
    const seg = [
      [0, 1, 0, 1526],
      [1, 2, 1526, 5170],
      [2, 1, 5170, 6762],
      [3, 2, 6762, 10183],
    ]
    expect(readings(seg, 10.3).map((r) => [r.begin, r.end, r.segments.length])).toEqual([
      [0, 5.17, 2],
      [5.17, 10.3, 2],
    ])
    expect(wordPieces(seg, 2, 1, 1, 10.3, true)).toEqual([
      // His word stops where they start, not a breath into their voices.
      { start: 1.496, end: 5.17 },
      { start: 6.732, end: 10.253 },
    ])
    // Without the children the same timings are one reading: the word is cut once.
    expect(wordPieces([[0, 1, 0, 1000], [1, 2, 1000, 2000]], 2, 1, 1, 3)).toEqual([{ start: 0.97, end: 2.07 }])
    // A long ayah read part by part: each word is in his reading of the part and theirs.
    const parts = [
      [0, 1, 0, 1000],
      [1, 2, 1000, 2000],
      [2, 1, 2500, 3500],
      [3, 2, 3500, 4500],
      [4, 3, 5000, 6000],
      [5, 3, 6500, 7500],
    ]
    expect(wordPieces(parts, 3, 2, 2, 8, true)).toEqual([
      { start: 4.97, end: 6.07 },
      { start: 6.47, end: 7.57 },
    ])
  })

  it('reads only the parts of a long ayah that hold the wrong words, the sheikh’s and then the children’s', () => {
    // He reads words 1–2, they repeat them; he reads 3–4, they repeat; he reads 5, they repeat.
    const seg = [
      [0, 1, 0, 1000],
      [1, 2, 1000, 2000],
      [2, 1, 2200, 3200],
      [3, 2, 3200, 4200],
      [4, 3, 4500, 5500],
      [5, 4, 5500, 6500],
      [6, 3, 6800, 7800],
      [7, 4, 7800, 8800],
      [8, 5, 9000, 10000],
      [9, 5, 10200, 11200],
    ]
    const ayah = (from: number) => ({ s: 2, a: 282, whole: false, words: [{ from, to: from }] })
    expect(partsRead(seg, 12, ayah(3))).toEqual({ window: { from: 2, to: 3 }, read: [{ start: 4.47, end: 8.95 }] })
    expect(partsRead(seg, 12, { ...ayah(0), words: [{ from: 0, to: 0 }, { from: 4, to: 4 }] })).toEqual({
      window: { from: 0, to: 4 },
      read: [
        { start: 0, end: 4.35 },
        { start: 8.97, end: 11.35 },
      ],
    })
  })

  it('plans the ayah, then each wrong word as many times as chosen, then the ayah again', () => {
    const ayahs = videoAyahs([
      { s: 78, a: 14, w: 2, type: 'tajweed' },
      { s: 78, a: 20, type: 'hifz' },
    ])
    const plan = videoPlan(ayahs, [
      { duration: 6, spans: [[{ start: 2, end: 3 }]] },
      { duration: 4, spans: [] },
    ])
    const kinds = plan.scenes.map((x) => (x.kind === 'word' ? `word${x.rep}` : x.kind === 'ayah' && x.again ? 'again' : x.kind))
    expect(kinds).toEqual(['intro', 'ayah', 'word1', 'word2', 'word3', 'again', 'ayah', 'again', 'outro'])
    expect(plan.reps).toBe(3)
    // The voice: the whole ayah, the cut word three times, the ayah again; the second ayah twice.
    expect(plan.cues.map((c) => [c.ayah, c.offset, c.duration])).toEqual([
      [0, 0, 6],
      [0, 2, 1],
      [0, 2, 1],
      [0, 2, 1],
      [0, 0, 6],
      [1, 0, 4],
      [1, 0, 4],
    ])
    expect(plan.cues[0].at).toBe(TIMING.intro)
    // Scenes follow each other with no gap, and the video ends with the last scene.
    plan.scenes.slice(1).forEach((x, i) => expect(x.start).toBeCloseTo(plan.scenes[i].end))
    expect(plan.duration).toBeCloseTo(plan.scenes[plan.scenes.length - 1].end)
    expect(sceneAt(plan, 0.5).kind).toBe('intro')
  })

  it('says the word five times when the teacher chose five, the sheikh’s and the children’s pieces one after the other', () => {
    const [ayah] = videoAyahs([{ s: 78, a: 1, w: 1, type: 'tajweed' }])
    const plan = videoPlan([ayah], [{ duration: 10, spans: [[{ start: 1.5, end: 5.2 }, { start: 6.7, end: 10.2 }]] }], 5)
    expect(plan.scenes.filter((x) => x.kind === 'word')).toHaveLength(5)
    const [, his, theirs] = plan.cues
    expect(his).toMatchObject({ offset: 1.5 })
    expect(theirs).toMatchObject({ offset: 6.7 })
    expect(theirs.at).toBeCloseTo(his.at + 3.7 + TIMING.betweenPieces)
  })

  it('reads a long ayah only around its wrong words', () => {
    const [ayah] = videoAyahs([{ s: 2, a: 282, w: 40, type: 'tajweed' }])
    expect(readWindow(128, ayah)).toEqual({ from: 32, to: 48 })
    expect(readWindow(44, ayah)).toEqual({ from: 32, to: 43 })
    const plan = videoPlan([ayah], [{ duration: 140, spans: [[{ start: 50, end: 51 }]], read: [{ start: 40, end: 58 }] }])
    expect(plan.cues[0]).toMatchObject({ offset: 40, duration: 18 })
    expect(sceneAt(plan, plan.duration + 1).kind).toBe('outro')
  })
})
