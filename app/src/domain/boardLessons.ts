import { BOARD_W, itemId, type BoardAyah, type BoardItem, type BoardPage, type BoardSlot, type BoardText, type SlotKind } from './board'

/**
 * Ready lessons: board pages the teacher opens in one tap and teaches from. Every Quran word is taken
 * from the mushaf text by its place (surah, ayah, word number), never typed here, so it is always exact;
 * the places were checked against public/quran.txt (see boardLessons.test.ts).
 */
/** `template`: designed pages with empty places the teacher fills; `ready`: a full lesson, as an example. */
export type BoardLesson = { id: string; kind: 'template' | 'ready'; title: string; hint: string; pages: () => BoardPage[] }

/** The colours the app already uses for these rules (notes and mushaf). */
export const GHUNNA = '#1f9d55'
export const NO_GHUNNA = '#2563eb'
const WARN = '#e11d48'

const text = (y: number, s: string, size = 44, o: { w?: number; x?: number; color?: string; pill?: boolean } = {}): BoardText => {
  const w = o.w ?? 880
  return {
    id: itemId(),
    t: 'text',
    x: o.x ?? Math.round((BOARD_W - w) / 2),
    y,
    w,
    text: s,
    size,
    ...(o.color ? { color: o.color } : {}),
    ...(o.pill && o.color ? { bg: `${o.color}1f` } : {}),
  }
}
const title = (s: string, color = NO_GHUNNA) => text(110, s, 84, { color, pill: true, w: 760 })
const ayah = (y: number, s: number, a: number, o: { from?: number; until?: number; marks?: [number, string][]; w?: number; x?: number; size?: number } = {}): BoardAyah => {
  const w = o.w ?? 900
  return {
    id: itemId(),
    t: 'ayah',
    x: o.x ?? Math.round((BOARD_W - w) / 2),
    y,
    w,
    s,
    a,
    size: o.size ?? 58,
    ...(o.from != null ? { from: o.from } : {}),
    ...(o.until != null ? { until: o.until } : {}),
    ...(o.marks ? { marks: o.marks.map(([wi, c]) => ({ w: wi, c })) } : {}),
  }
}
/** Two words of an ayah, the second (or both) coloured: the place of the rule. */
const pair = (y: number, s: number, a: number, at: number, c: string, x?: number) =>
  ayah(y, s, a, {
    from: at,
    until: at + 1,
    marks: [
      [at, c],
      [at + 1, c],
    ],
    w: 560,
    x,
    size: 64,
  })

const idgham = (): BoardPage[] => {
  const letters = 'ي ر م ل و ن'.split(' ')
  const p1: BoardItem[] = [
    title('درس الإدغام 📘'),
    text(290, 'الإدغام: نُدخل النون الساكنة أو التنوين في الحرف الذي بعدها، فيصيران حرفًا واحدًا مشدّدًا', 44),
    text(540, 'حروفه ستة، مجموعة في كلمة:', 46),
    text(640, 'يَرْمَلُونَ', 130, { color: WARN, pill: true, w: 620 }),
    ...letters.map((l, i) => text(930, l, 96, { x: 820 - i * 150, w: 120, color: 'رل'.includes(l) ? NO_GHUNNA : GHUNNA, pill: true })),
    text(1130, '🟢 الأخضر: إدغام بغُنّة', 42, { color: GHUNNA }),
    text(1210, '🔵 الأزرق: إدغام بغير غُنّة', 42, { color: NO_GHUNNA }),
    text(1340, '💡 الإدغام لا يكون إلا في كلمتين', 44, { color: WARN }),
  ]
  const p2: BoardItem[] = [
    title('الإدغام نوعان'),
    text(270, '١. إدغام بغُنّة', 62, { color: GHUNNA, pill: true, w: 600 }),
    text(390, 'حروفه أربعة، في كلمة:', 44),
    text(470, 'يَنْمُو', 120, { color: GHUNNA, w: 500 }),
    text(660, 'نُدغم ونُخرج الغُنّة من الأنف بمقدار حركتين', 42),
    text(820, '٢. إدغام بغير غُنّة', 62, { color: NO_GHUNNA, pill: true, w: 600 }),
    text(940, 'حرفان فقط:', 44),
    text(1010, 'ل      ر', 120, { color: NO_GHUNNA, w: 500 }),
    text(1200, 'نُدغم بلا غُنّة، ونُشدّد اللام أو الراء', 42),
    text(1350, '✋ جرّب تقرأ كل نوع بصوتك', 42, { color: WARN }),
  ]
  const p3: BoardItem[] = [
    title('أمثلة الإدغام بغُنّة 🟢', GHUNNA),
    text(250, 'النون الساكنة أو التنوين، وبعدها حرف من «يَنْمُو»', 38),
    pair(340, 2, 8, 2, GHUNNA),
    pair(520, 16, 53, 2, GHUNNA),
    pair(700, 23, 55, 4, GHUNNA),
    pair(880, 13, 11, 33, GHUNNA),
    pair(1060, 88, 2, 0, GHUNNA),
    pair(1240, 88, 8, 1, GHUNNA),
    text(1440, 'غُنّة بمقدار حركتين 🎵', 42, { color: GHUNNA }),
  ]
  const p4: BoardItem[] = [
    title('أمثلة الإدغام بغير غُنّة 🔵'),
    text(250, 'النون الساكنة أو التنوين، وبعدها لام أو راء', 38),
    pair(360, 2, 5, 3, NO_GHUNNA),
    pair(570, 18, 65, 9, NO_GHUNNA),
    pair(780, 2, 2, 5, NO_GHUNNA),
    pair(990, 2, 173, 23, NO_GHUNNA),
    text(1220, 'لاحظ الشدّة على اللام والراء، ومفيش غُنّة', 42, { color: NO_GHUNNA }),
  ]
  const one = (y: number, s: number, a: number, at: number, x: number) => ayah(y, s, a, { from: at, until: at, marks: [[at, WARN]], w: 400, x, size: 68 })
  const p5: BoardItem[] = [
    title('انتبه! ⚠️', WARN),
    text(260, 'لو النون الساكنة والحرف في كلمة واحدة: لا إدغام، نُظهر النون', 44),
    one(470, 2, 85, 37, 520),
    one(470, 61, 4, 9, 80),
    one(720, 13, 4, 9, 520),
    one(720, 6, 99, 22, 80),
    text(1000, 'الدنيا، بنيان، صنوان، قنوان: نقرأ النون واضحة', 42),
    text(1120, 'واسمه: إظهار مُطلَق', 56, { color: WARN, pill: true, w: 600 }),
  ]
  const p6: BoardItem[] = [
    title('تدريب 📝', WARN),
    text(250, 'علّم على الإدغام بالقلم، وقل: بغُنّة ولا بغير غُنّة؟', 42),
    ayah(380, 112, 4),
    ayah(680, 111, 5),
    ayah(980, 104, 1),
    text(1330, '🟢 بغُنّة        🔵 بغير غُنّة', 44),
  ]
  const p7: BoardItem[] = [
    title('الحل ✅', GHUNNA),
    ayah(250, 112, 4, {
      marks: [
        [1, NO_GHUNNA],
        [2, NO_GHUNNA],
      ],
    }),
    text(450, 'يَكُن لَّهُ: بغير غُنّة (لام)', 40, { color: NO_GHUNNA }),
    ayah(590, 111, 5, {
      marks: [
        [2, GHUNNA],
        [3, GHUNNA],
        [4, GHUNNA],
      ],
    }),
    text(790, 'حَبْلٌ مِّن، ومِن مَّسَد: بغُنّة (ميم)', 40, { color: GHUNNA }),
    ayah(930, 104, 1, {
      marks: [
        [0, NO_GHUNNA],
        [1, NO_GHUNNA],
        [2, NO_GHUNNA],
        [3, NO_GHUNNA],
      ],
    }),
    text(1130, 'وَيْلٌ لِّكُلِّ، وهُمَزَةٍ لُّمَزَةٍ: بغير غُنّة (لام)', 40, { color: NO_GHUNNA }),
    text(1320, '🌟 أحسنت يا بطل!', 64, { color: WARN }),
  ]
  return [p1, p2, p3, p4, p5, p6, p7].map((items) => ({ items }))
}

const slot = (kind: SlotKind, y: number, h: number, hint: string, o: { w?: number; x?: number; size?: number } = {}): BoardSlot => {
  const w = o.w ?? 880
  return { id: itemId(), t: 'slot', kind, x: o.x ?? Math.round((BOARD_W - w) / 2), y, w, h, hint, size: o.size ?? (kind === 'ayah' ? 60 : 46) }
}
const badge = (y: number, s: string, color: string, w = 440) => text(y, s, 50, { color, pill: true, w })

/** A rule lesson to fill: cover, explanation, examples, exercise, and its answer. */
const ruleTemplate = (): BoardPage[] =>
  [
    [
      badge(70, '📘 درس اليوم', WARN, 400),
      slot('text', 180, 150, 'اسم الحكم (مثلًا: الإظهار)', { w: 820, size: 92 }),
      slot('image', 370, 420, 'صورة تعريفية تشد الطالب', { w: 760 }),
      badge(840, 'يعني إيه؟ 🤔', NO_GHUNNA, 400),
      slot('text', 940, 180, 'تعريف الحكم بجملة بسيطة'),
      badge(1170, 'حروفه 🔤', GHUNNA, 340),
      slot('text', 1270, 180, 'حروف الحكم (مثلًا: ء هـ ع ح غ خ)', { size: 96 }),
    ],
    [
      badge(70, 'الشرح 👨‍🏫', NO_GHUNNA),
      slot('text', 190, 200, 'القاعدة: إمتى بيحصل الحكم؟'),
      slot('image', 430, 400, 'صورة أو رسمة توضيحية', { w: 700 }),
      slot('text', 870, 200, 'إزاي ننطقه؟'),
      badge(1120, '💡 تذكّر', WARN, 340),
      slot('text', 1220, 200, 'جملة قصيرة يحفظها الطالب'),
    ],
    [badge(70, 'أمثلة من القرآن 🌟', GHUNNA, 560), ...[1, 2, 3, 4, 5].map((n, i) => slot('ayah', 200 + i * 270, 230, `مثال ${n}: اختار الآية ولوّن كلمات الحكم`))],
    [
      badge(70, 'تدريب 📝', WARN, 380),
      text(190, 'علّم على الحكم بالقلم، وقل اسمه', 42),
      ...[1, 2, 3].map((n, i) => slot('ayah', 300 + i * 340, 290, `آية التدريب ${n}`)),
      text(1340, '⭐ ⭐ ⭐', 90, { color: '#eab308', w: 500 }),
    ],
    [
      badge(70, 'الحل ✅', GHUNNA, 340),
      ...[1, 2, 3].map((n, i) => slot('ayah', 200 + i * 340, 290, `حل ${n}: نفس الآية والكلمات ملوّنة`)),
      text(1260, '🌟 أحسنت يا بطل!', 70, { color: WARN, w: 700 }),
    ],
  ].map((items) => ({ items }))

/** One page to review a rule quickly. */
const reviewTemplate = (): BoardPage[] => [
  {
    items: [
      slot('text', 60, 140, 'اسم الحكم', { w: 760, size: 84 }),
      badge(240, 'افتكر 🧠', NO_GHUNNA, 360),
      slot('text', 340, 190, 'القاعدة في سطر'),
      badge(570, 'أمثلة 🌟', GHUNNA, 360),
      slot('ayah', 670, 210, 'مثال ١'),
      slot('ayah', 900, 210, 'مثال ٢'),
      badge(1140, 'جرّب انت ✍️', WARN, 400),
      slot('ayah', 1240, 260, 'آية يطلّع منها الطالب الحكم'),
    ],
  },
]

export const BOARD_LESSONS: BoardLesson[] = [
  { id: 'rule-template', kind: 'template', title: 'قالب درس حكم', hint: 'غلاف بصورة، شرح، ٥ أمثلة، تدريب وحله · ٥ صفحات تملاها انت', pages: ruleTemplate },
  { id: 'review-template', kind: 'template', title: 'قالب مراجعة سريعة', hint: 'صفحة واحدة: القاعدة، مثالين، وتدريب', pages: reviewTemplate },
  { id: 'idgham', kind: 'ready', title: 'درس الإدغام', hint: 'النون الساكنة والتنوين: يرملون، بغنة وبغير غنة، أمثلة، انتبه، تدريب وحله · ٧ صفحات', pages: idgham },
]
