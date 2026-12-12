/**
 * The whiteboard's looks. Pen colours belong to the look: a line remembers its colour's place (1st…4th),
 * so changing the look recolours what is already drawn and it always shows on the new paper.
 */
export type BoardTheme = {
  id: string
  name: string
  kids?: boolean
  /** Light pens on dark paper: the highlighter is painted normally instead of multiplied. */
  dark?: boolean
  /** CSS background of the 1000 × 1600 page. */
  paper: string
  /** Inset frame drawn around the page (box-shadow). */
  frame?: string
  /** Colour of the lines/grid pattern. */
  line: string
  text: string
  pens: [string, string, string, string]
  ayah: { bg: string; border: string; color: string; label: string }
  /** The tools bar's highlight. */
  accent: string
  /** Pictures in the page corners (emoji), in board units. */
  deco?: { e: string; x: number; y: number; s: number; r?: number }[]
}

/** Highlighter colours (yellow, green, pink, blue), see-through; a little fainter on dark paper. */
export const HL_COLORS = ['250, 204, 21', '74, 222, 128', '244, 114, 182', '96, 165, 250']
export const hlColor = (i: number, dark?: boolean) => `rgba(${HL_COLORS[i] ?? HL_COLORS[0]}, ${dark ? 0.34 : 0.45})`

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'white',
    name: 'أبيض',
    paper: '#ffffff',
    line: '#dbe4f0',
    text: '#1f2937',
    pens: ['#1f2937', '#e5484d', '#2563eb', '#1f9d55'],
    ayah: { bg: '#fffbea', border: '#f3e3a5', color: '#1f2937', label: '#8a6d1d' },
    accent: '#1d4ed8',
  },
  {
    id: 'notebook',
    name: 'كراسة',
    paper: 'linear-gradient(to left, transparent 0 905px, #fca5a5 905px 909px, transparent 909px), repeating-linear-gradient(to bottom, #fffdf5 0 78px, #bfdbfe 78px 81px)',
    line: 'transparent',
    text: '#1e3a8a',
    pens: ['#1e3a8a', '#dc2626', '#16a34a', '#7c3aed'],
    ayah: { bg: '#ffffffd9', border: '#bfdbfe', color: '#172554', label: '#1d4ed8' },
    accent: '#1e40af',
  },
  {
    id: 'chalk',
    name: 'سبورة طباشير',
    dark: true,
    paper: 'radial-gradient(ellipse at 30% 20%, #2f6b52, #1d4636 70%)',
    frame: 'inset 0 0 0 22px #8b5a2b, inset 0 0 0 28px #6b4220',
    line: 'rgba(255,255,255,0.14)',
    text: '#f8fafc',
    pens: ['#f8fafc', '#fde047', '#f9a8d4', '#7dd3fc'],
    ayah: { bg: 'rgba(255,255,255,0.07)', border: 'rgba(255,255,255,0.4)', color: '#ffffff', label: '#fde68a' },
    accent: '#166534',
  },
  {
    id: 'night',
    name: 'ليلي',
    dark: true,
    paper: '#111827',
    line: 'rgba(255,255,255,0.1)',
    text: '#f9fafb',
    pens: ['#f9fafb', '#fbbf24', '#60a5fa', '#34d399'],
    ayah: { bg: '#1f2937', border: '#374151', color: '#f9fafb', label: '#fbbf24' },
    accent: '#4338ca',
  },
  {
    id: 'space',
    name: 'فضاء',
    kids: true,
    dark: true,
    paper:
      'radial-gradient(circle at 20% 30%, #ffffff 2px, transparent 3px) 0 0 / 170px 170px, radial-gradient(circle at 70% 75%, #c7d2fe 1.6px, transparent 2.6px) 0 0 / 120px 120px, linear-gradient(#0b1437, #2e1065)',
    line: 'rgba(199,210,254,0.16)',
    text: '#ffffff',
    pens: ['#ffffff', '#facc15', '#22d3ee', '#f472b6'],
    ayah: { bg: 'rgba(15,23,42,0.75)', border: '#818cf8', color: '#ffffff', label: '#a5b4fc' },
    accent: '#7c3aed',
    deco: [
      { e: '🚀', x: 40, y: 40, s: 110, r: -20 },
      { e: '🪐', x: 840, y: 60, s: 120 },
      { e: '🌙', x: 860, y: 1440, s: 100 },
      { e: '⭐', x: 60, y: 1460, s: 80 },
      { e: '👨‍🚀', x: 470, y: 1470, s: 90 },
    ],
  },
  {
    id: 'garden',
    name: 'حديقة',
    kids: true,
    paper: 'linear-gradient(to top, #4ade80 0 70px, #86efac 70px 100px, transparent 100px), linear-gradient(#dbeafe, #f0fdf4 45%)',
    line: 'rgba(22,101,52,0.13)',
    text: '#14532d',
    pens: ['#14532d', '#e11d48', '#2563eb', '#ea580c'],
    ayah: { bg: '#ffffffd9', border: '#86efac', color: '#14532d', label: '#15803d' },
    accent: '#16a34a',
    deco: [
      { e: '☀️', x: 30, y: 30, s: 120 },
      { e: '🦋', x: 860, y: 60, s: 90, r: 15 },
      { e: '🌷', x: 60, y: 1440, s: 100 },
      { e: '🌻', x: 450, y: 1420, s: 110 },
      { e: '🌳', x: 830, y: 1390, s: 140 },
    ],
  },
  {
    id: 'sea',
    name: 'بحر',
    kids: true,
    paper: 'linear-gradient(to top, #0ea5e9 0 60px, #38bdf8 60px 95px, transparent 95px), linear-gradient(#f0f9ff, #bae6fd)',
    line: 'rgba(3,105,161,0.14)',
    text: '#0c4a6e',
    pens: ['#0c4a6e', '#e11d48', '#7c3aed', '#ea580c'],
    ayah: { bg: '#ffffffd9', border: '#7dd3fc', color: '#0c4a6e', label: '#0369a1' },
    accent: '#0284c7',
    deco: [
      { e: '🐳', x: 820, y: 40, s: 120 },
      { e: '🫧', x: 60, y: 60, s: 80 },
      { e: '🐠', x: 70, y: 1440, s: 100 },
      { e: '🐙', x: 460, y: 1430, s: 110 },
      { e: '🐚', x: 860, y: 1460, s: 80 },
    ],
  },
  {
    id: 'candy',
    name: 'ألوان',
    kids: true,
    paper: 'radial-gradient(#fbcfe8 4px, transparent 5px) 0 0 / 56px 56px, radial-gradient(#bfdbfe 4px, transparent 5px) 28px 28px / 56px 56px, #fffaf3',
    line: 'rgba(190,24,93,0.12)',
    text: '#581c87',
    pens: ['#581c87', '#db2777', '#0891b2', '#ea580c'],
    ayah: { bg: '#ffffffe6', border: '#f9a8d4', color: '#581c87', label: '#be185d' },
    accent: '#db2777',
    deco: [
      { e: '🎈', x: 40, y: 40, s: 110, r: -10 },
      { e: '🌈', x: 820, y: 50, s: 120 },
      { e: '🍭', x: 70, y: 1450, s: 100 },
      { e: '⭐', x: 470, y: 1460, s: 90 },
      { e: '🎁', x: 850, y: 1450, s: 100 },
    ],
  },
]

export const boardTheme = (id?: string): BoardTheme => BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]
