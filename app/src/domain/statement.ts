import type { CycleLine, PayerBatch, PayerDues } from './dues'
import { hoursWords } from '../lib/format'

const AR = '٠١٢٣٤٥٦٧٨٩'
const ar = (n: number | string) =>
  String(n)
    .replace(/[0-9]/g, (d) => AR[Number(d)])
    .replace('.', '٫')

export function money(n: number, currency: string): string {
  return `${ar(Math.round(n * 100) / 100)} ${currency}`
}

const hours = hoursWords

function lineDetail(l: PayerDues['lines'][number]): string {
  if (l.mode === 'hour') return hours(l.minutes)
  if (l.mode === 'month') return 'شهري'
  return `${ar(l.lessons)} ${l.lessons === 1 ? 'حصة' : l.lessons <= 10 ? 'حصص' : 'حصة'}`
}

/** Plain-text monthly statement, ready to paste into WhatsApp. */
export function statementText(p: PayerDues, monthLabel: string): string {
  const lines = [
    `كشف حساب: ${p.name}`,
    monthLabel,
    '',
    ...p.lines.map((l) => `• ${l.name}: ${lineDetail(l)} = ${money(l.amount, p.currency)}`),
    '',
    `الإجمالي: ${money(p.total, p.currency)}`,
  ]
  return lines.join('\n')
}

/** What is still owed, lesson by lesson count, ready to paste into WhatsApp. */
export function unpaidStatementText(name: string, b: PayerBatch, currency: string): string {
  const count = (n: number) => `${ar(n)} ${n === 1 ? 'حصة' : n <= 10 ? 'حصص' : 'حصة'}`
  return [
    `كشف حساب: ${name}`,
    'الحصص اللي لسه ماتحاسبتش عليها',
    '',
    ...b.lines.map((l) => `• ${l.name}: ${count(l.lessons)} = ${money(l.amount, currency)}`),
    ...(b.credit ? ['', `مستلم تحت الحساب: ${money(b.credit, currency)}`] : []),
    '',
    `الإجمالي: ${money(b.total, currency)}`,
  ].join('\n')
}

const cell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV with a BOM so Excel opens Arabic text correctly. */
export function statementCsv(p: PayerDues, month: string): string {
  const rows: (string | number)[][] = [
    ['الشهر', 'الجهة', 'الطالب', 'طريقة الحساب', 'السعر', 'عدد الحصص', 'الدقائق', 'المستحق', 'العملة'],
    ...p.lines.map((l) => [month, p.name, l.name, { session: 'بالحصة', hour: 'بالساعة', month: 'بالشهر' }[l.mode], l.rate, l.lessons, l.minutes, l.amount, p.currency]),
    [month, p.name, 'الإجمالي', '', '', p.lines.reduce((a, l) => a + l.lessons, 0), p.lines.reduce((a, l) => a + l.minutes, 0), p.total, p.currency],
  ]
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

/** What is still owed, month by month, ready to paste into WhatsApp. */
export function monthsStatementText(name: string, lines: CycleLine[], total: number, credit: number, currency: string, monthName: (m: string) => string): string {
  const count = (n: number) => `${ar(n)} ${n === 1 ? 'حصة' : n <= 10 ? 'حصص' : 'حصة'}`
  return [
    `كشف حساب: ${name}`,
    '',
    ...lines.filter((l) => l.lessons > 0).map((l) => `• ${l.name}، ${monthName(l.month)}: ${count(l.lessons)} = ${money(l.amount, currency)}`),
    ...(credit ? ['', `مستلم تحت الحساب: ${money(credit, currency)}`] : []),
    '',
    `الإجمالي: ${money(total, currency)}`,
  ].join('\n')
}

/** Every lesson of these months with its day and time, and whether it is paid; CSV with a BOM for Excel. */
export function monthsCsv(name: string, lines: CycleLine[], currency: string, monthName: (m: string) => string): string {
  const rows: (string | number)[][] = [['الشهر', 'الجهة', 'الطالب', 'التاريخ', 'الساعة', 'عدد الحصص', 'اتدفعت']]
  for (const l of lines) {
    for (const x of l.items) {
      const time = x.key.split('|')[1]
      rows.push([
        monthName(l.month),
        name,
        l.name,
        x.date,
        time === '00:00' && x.key.endsWith('opening') ? 'قبل التطبيق' : time,
        x.lessons,
        l.through && x.key <= l.through ? 'أيوه' : 'لأ',
      ])
    }
    rows.push([monthName(l.month), name, `${l.name}: لسه`, '', '', l.lessons, `${l.amount} ${currency}`])
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}
