/**
 * The app's font, chosen in Settings › المظهر and kept on this device. Only the chosen font is downloaded
 * (each one is its own small file set); Amiri, the default, ships with the app.
 * Some fonts draw smaller or larger than others at the same size, so each has a scale that makes them read alike.
 */
export type FontId = 'amiri' | 'naskh-classic' | 'ruqaa' | 'alexandria' | 'cairo' | 'tajawal' | 'plex' | 'naskh'

export type FontChoice = { id: FontId; label: string; hint: string; family: string; scale: number; load: () => Promise<unknown> }

export const FONTS: FontChoice[] = [
  { id: 'amiri', label: 'أميري', hint: 'نسخ كلاسيكي، قريب من خط المصحف', family: "'Amiri', 'Traditional Arabic', serif", scale: 1.12, load: () => Promise.resolve() },
  {
    id: 'naskh-classic',
    label: 'نسخ',
    hint: 'نسخ تقليدي واضح، زي خط الكتب',
    family: "'Scheherazade New', 'Traditional Arabic', serif",
    scale: 1.08,
    load: () => Promise.all([import('@fontsource/scheherazade-new/arabic-400.css'), import('@fontsource/scheherazade-new/arabic-700.css')]),
  },
  {
    id: 'ruqaa',
    label: 'رقعة',
    hint: 'خط اليد المعروف، حلو للعناوين',
    family: "'Aref Ruqaa', 'Traditional Arabic', serif",
    scale: 1.2,
    load: () => Promise.all([import('@fontsource/aref-ruqaa/arabic-400.css'), import('@fontsource/aref-ruqaa/arabic-700.css')]),
  },
  {
    id: 'alexandria',
    label: 'Alexandria',
    hint: 'حديث وواضح، حروفه عريضة',
    family: "'Alexandria', 'Segoe UI', sans-serif",
    scale: 0.94,
    load: () => Promise.all([import('@fontsource/alexandria/arabic-400.css'), import('@fontsource/alexandria/arabic-700.css')]),
  },
  {
    id: 'cairo',
    label: 'القاهرة',
    hint: 'بسيط ومريح للقراية الكتير',
    family: "'Cairo', 'Segoe UI', sans-serif",
    scale: 1,
    load: () => Promise.all([import('@fontsource/cairo/arabic-400.css'), import('@fontsource/cairo/arabic-700.css')]),
  },
  {
    id: 'tajawal',
    label: 'تجوّل',
    hint: 'خفيف وناعم',
    family: "'Tajawal', 'Segoe UI', sans-serif",
    scale: 1.05,
    load: () => Promise.all([import('@fontsource/tajawal/arabic-400.css'), import('@fontsource/tajawal/arabic-700.css')]),
  },
  {
    id: 'plex',
    label: 'IBM Plex',
    hint: 'مرتب ورسمي',
    family: "'IBM Plex Sans Arabic', 'Segoe UI', sans-serif",
    scale: 0.98,
    load: () => Promise.all([import('@fontsource/ibm-plex-sans-arabic/arabic-400.css'), import('@fontsource/ibm-plex-sans-arabic/arabic-700.css')]),
  },
  {
    id: 'naskh',
    label: 'نسخ حديث',
    hint: 'نسخ هادي وسهل على الشاشة',
    family: "'Noto Naskh Arabic', 'Traditional Arabic', serif",
    scale: 1.02,
    load: () => Promise.all([import('@fontsource/noto-naskh-arabic/arabic-400.css'), import('@fontsource/noto-naskh-arabic/arabic-700.css')]),
  },
]

export const FONT_KEY = 'noor-font'
export const FONT_DEFAULT: FontId = 'amiri'

export function getFont(): FontChoice {
  let id: string | null = null
  try {
    id = localStorage.getItem(FONT_KEY)
  } catch {
    // Storage blocked: the default.
  }
  return FONTS.find((f) => f.id === id) ?? FONTS[0]
}

export function saveFont(id: FontId) {
  try {
    if (id === FONT_DEFAULT) localStorage.removeItem(FONT_KEY)
    else localStorage.setItem(FONT_KEY, id)
  } catch {
    // Storage blocked: the choice lasts this visit only.
  }
}
