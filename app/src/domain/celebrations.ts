/** What the student sees after an answer in a game, as the teacher set it in «إدارة الألعاب». */
import type { PlayStyle } from './student'

export type CelebEvent = 'ok' | 'streak' | 'fixed' | 'help' | 'bad'

/** A built-in tune («auto» = a different celebration tune each time), or none. */
export type CelebSound = 'auto' | 'stars' | 'hearts' | 'trophy' | 'confetti' | 'medal' | 'thumbs' | 'soft' | 'low' | 'none'

export type CelebEventSettings = { on?: boolean; words?: string[]; sound?: CelebSound }

export type CelebSettings = {
  /** «age»: big for «صغير», calm for «كبير». */
  size?: 'age' | 'calm' | 'big'
  events?: Partial<Record<CelebEvent, CelebEventSettings>>
}

export const CELEB_EVENTS: { id: CelebEvent; title: string; hint: string; words: string[]; sound: CelebSound }[] = [
  { id: 'ok', title: 'إجابة صح', hint: 'ألوان على الشاشة وكلمة كبيرة', words: ['أحسنت', 'ما شاء الله', 'بارك الله فيك', 'ممتاز', 'برافو', 'بطل'], sound: 'auto' },
  { id: 'streak', title: 'صح ورا بعض', hint: 'عند ٣ و٥ و١٠ إجابات صح ورا بعض: احتفال أكبر', words: ['ما شاء الله، ولا غلطة!', 'إنت نار!', 'كمّل كده'], sound: 'trophy' },
  { id: 'fixed', title: 'آية ضعيفة اتصلحت', hint: 'في «من غلطاته»: جاوب صح على آية كان بيغلط فيها', words: ['اتصلحت!', 'خلاص بقت في جيبك'], sound: 'medal' },
  { id: 'help', title: 'بمساعدة', hint: 'كلمة تشجيع وصوت هادي', words: ['قريب، كمّل', 'شاطر، المرة الجاية لوحدك'], sound: 'soft' },
  { id: 'bad', title: 'إجابة غلط', hint: 'هزة خفيفة وكلمة تشجيع، من غير صوت مزعج', words: ['ولا يهمك، جرّب تاني', 'ركّز، إنت تقدر', 'قريب!'], sound: 'low' },
]

export const SOUND_NAMES: Record<CelebSound, string> = {
  auto: 'متغيّر كل مرة',
  stars: 'نجوم',
  hearts: 'قلوب',
  trophy: 'كاس',
  confetti: 'ورق ملوّن',
  medal: 'ميدالية',
  thumbs: 'تمام',
  soft: 'نغمتين هاديين',
  low: 'نغمة واطية',
  none: 'من غير صوت',
}

export const STREAKS = [3, 5, 10]

/** The settings of one event, filled with the defaults. */
export function eventOf(s: CelebSettings | undefined, id: CelebEvent): { on: boolean; words: string[]; sound: CelebSound } {
  const d = CELEB_EVENTS.find((e) => e.id === id)!
  const x = s?.events?.[id]
  const words = (x?.words ?? d.words).map((w) => w.trim()).filter(Boolean)
  return { on: x?.on ?? true, words: words.length ? words : d.words, sound: x?.sound ?? d.sound }
}

/** How big celebrations are for this student. */
export function sizeFor(s: CelebSettings | undefined, style: PlayStyle): 'calm' | 'big' {
  const size = s?.size ?? 'age'
  return size === 'age' ? (style === 'kid' ? 'big' : 'calm') : size
}
