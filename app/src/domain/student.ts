import { COUNTRIES, countryOf } from './countries'
import type { Task } from './notes'

export type PayMode = 'session' | 'hour' | 'month'
export type StudentStatus = 'active' | 'paused' | 'left'

export type OpeningLessons = { count: number; date: string; minutes: number }

export type Student = {
  id: string
  name: string
  guardianPhone?: string
  /** The student's online lesson link (Zoom, Meet, …). */
  meetingLink?: string
  /** Where lesson reminders go: a WhatsApp number or a WhatsApp group link. Empty = the guardian's number. */
  reminderTo?: string
  timeZone?: string // empty = same as the teacher
  academyId: string | null // null = private student
  payMode?: PayMode // overrides the academy's mode
  rate?: number // overrides the academy's rate
  level?: string
  age?: number
  /** How games look for this student: «صغير» (big celebrations, tapping) or «كبير». Unset: by age. */
  playStyle?: PlayStyle
  notes?: string
  status: StudentStatus
  /** Stopped: since when, and until when (the day back); no `pausedUntil` = for a time not set. */
  pausedAt?: string
  pausedUntil?: string
  /** Brothers and sisters share one id, so one can come in another's place. */
  familyId?: string
  createdAt: number
  /** Private students only: start of the current unpaid batch (see Academy.trackFrom). */
  trackFrom?: string
  /** How many lessons make the student's month; empty = 4 weeks of their weekly lessons. */
  cycleLessons?: number
  /** Months the teacher closed by hand before they were finished: the last lesson of each (a lesson key). */
  cycleCuts?: string[]
  /** Lessons moved by hand to a later month: the first lesson moved (a lesson key) → that month's name "YYYY-MM". */
  cycleStarts?: Record<string, string>
  /** Lessons taken in the current unpaid batch before using the app; count in dues until the next payment. */
  openingLessons?: OpeningLessons
  /** The account (ledger.ts) counts lessons from this one (a lesson key); before it all is settled. '' = from the first lesson. */
  ledgerStart?: string
  /** Money already received toward the student's first month in the account. */
  ledgerPaid?: number
  /** Private students only: money the family had with the teacher (+) or owed (−) when the account started. */
  ledgerOpening?: number
  /** Private students only: the teacher checked this account once. */
  ledgerReviewed?: boolean
  /**
   * «ابدأ حسابه»: the day (YYYY-MM-DD) the teacher started this student's account afresh, at the start of a new month.
   * Lessons before it are settled, nothing is owed or paid toward the month it starts.
   */
  ledgerFresh?: string
  /** Deleted by the teacher (ms): hidden everywhere, kept only so past lessons and dues stay right. */
  deletedAt?: number
  /** When each monthly report was sent to the parent: month (YYYY-MM) → ms since epoch. */
  reportsSent?: Record<string, number>
  /** What to prepare for the lesson on `date`, written by hand (homework given in a later lesson replaces it). */
  task?: Task & { date: string }
  /** Old word mistakes the teacher marked as fixed: "s:a:w" → day cleared. A new mistake there after that day shows again. */
  clearedWords?: Record<string, string>
  /** Surahs the student knew before (or outside) the lessons, marked by hand on the memorisation map. */
  memorizedSurahs?: number[]
  /** The design of the mistakes picture sent to the student, and its colours (default by age). */
  /** A built-in design (notebook, stars, mushaf) or the id of one of the teacher's own designs. */
  cardStyle?: string
  cardTone?: 'playful' | 'calm'
  /** How this student's mistakes video looks (see domain/mistakeVideo). */
  videoLook?: 'green' | 'blue'
}

/** The editable part of a student (what the form produces). */
export type StudentInput = Omit<Student, 'id' | 'createdAt' | 'trackFrom' | 'cycleCuts' | 'cycleStarts' | 'reportsSent' | 'openingLessons' | 'ledgerStart' | 'ledgerPaid' | 'ledgerOpening' | 'ledgerReviewed' | 'ledgerFresh' | 'deletedAt' | 'task'>

export const STATUS_LABELS: Record<StudentStatus, string> = {
  active: 'نشط',
  // One state for the teacher: «واقف». The two values stay apart in the data (old records), and read the same.
  paused: 'واقف',
  left: 'واقف',
}

export const PAY_MODE_LABELS: Record<PayMode, string> = {
  session: 'بالحصة',
  hour: 'بالساعة',
  month: 'بالشهر',
}

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩'
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹'

function westernDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (c) => String(ARABIC_INDIC.indexOf(c) >= 0 ? ARABIC_INDIC.indexOf(c) : PERSIAN.indexOf(c)))
}

/**
 * Builds the number wa.me expects (digits only, with country code), or null if unusable.
 * Local numbers (leading 0) get the dial code of the student's country, else the teacher's.
 */
export function whatsappNumber(raw: string, studentTz: string | undefined, teacherTz: string): string | null {
  const s = westernDigits(raw.trim())
  if (!s) return null
  const hasPlus = s.startsWith('+')
  let digits = s.replace(/\D/g, '')
  if (hasPlus) return digits.length >= 8 ? digits : null
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
    return digits.length >= 8 ? digits : null
  }
  const dial = (countryOf(studentTz) ?? countryOf(teacherTz))?.dialCode ?? ''
  if (digits.startsWith('0')) digits = dial + digits.slice(1)
  else if (dial && !digits.startsWith(dial) && !COUNTRIES.some((c) => digits.startsWith(c.dialCode) && digits.length >= 11)) digits = dial + digits
  return digits.length >= 8 ? digits : null
}

/** Folds the spelling differences people make when typing Arabic names, for search. */
export function normalizeArabic(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '') // tashkeel, dagger alef, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

export function filterStudents(list: Student[], f: { status: StudentStatus; query: string }): Student[] {
  const q = normalizeArabic(f.query)
  return list.filter((s) => s.status === f.status && (!q || normalizeArabic(s.name).includes(q))).sort((a, b) => a.name.localeCompare(b.name, 'ar'))
}

/** A usable https link from what the teacher pasted («meet.google.com/abc» works too), or null. */
export function meetingUrl(raw: string | undefined): string | null {
  const s = raw?.trim()
  if (!s) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!u.hostname.includes('.')) return null
    return u.href
  } catch {
    return null
  }
}

/** A WhatsApp group invite link («chat.whatsapp.com/…»), made https, or null. */
export function whatsappGroupUrl(raw: string | undefined): string | null {
  const m = raw?.trim().match(/(?:https?:\/\/)?chat\.whatsapp\.com\/([A-Za-z0-9]+)/i)
  return m ? `https://chat.whatsapp.com/${m[1]}` : null
}

/**
 * The name to call a student by: the first word, or the first two when they make one name together:
 * «عبد الرحمن», «أبو بكر», «أم كلثوم», «نور الدين», «سيف الإسلام», «فتح الله».
 */
export function firstName(name: string): string {
  const [first = '', second] = name.trim().split(/\s+/)
  const joined = !!second && (/^(عبد|أبو|ابو|أبي|أم|ام)$/.test(first) || /^(الدين|الله|الإسلام|الاسلام)$/.test(second))
  return joined ? `${first} ${second}` : first
}

/** Where the student's lesson reminder is sent: their group, a chosen number, or the guardian's number. */
export function reminderTarget(s: Pick<Student, 'reminderTo' | 'guardianPhone' | 'timeZone'>, teacherTz: string): { group: string } | { phone: string } | null {
  const group = whatsappGroupUrl(s.reminderTo)
  if (group) return { group }
  const phone = (s.reminderTo?.trim() && whatsappNumber(s.reminderTo, s.timeZone, teacherTz)) || (s.guardianPhone ? whatsappNumber(s.guardianPhone, s.timeZone, teacherTz) : null)
  return phone ? { phone } : null
}

/** The link to open for a lesson: the first of its students that has one. */
export function lessonLink(studentIds: string[], students: Student[]): string | null {
  for (const id of studentIds) {
    const url = meetingUrl(students.find((s) => s.id === id)?.meetingLink)
    if (url) return url
  }
  return null
}

export type StudentErrors = Partial<Record<keyof StudentInput, string>>

export function validateStudent(input: StudentInput): StudentErrors {
  const e: StudentErrors = {}
  if (!input.name.trim()) e.name = 'اكتب اسم الطالب.'
  if (input.guardianPhone?.trim() && !whatsappNumber(input.guardianPhone, input.timeZone, 'Africa/Cairo')) e.guardianPhone = 'الرقم قصير. اكتبه كاملًا، مثل 01012345678.'
  if (input.reminderTo?.trim() && !whatsappGroupUrl(input.reminderTo) && !whatsappNumber(input.reminderTo, input.timeZone, 'Africa/Cairo'))
    e.reminderTo = 'اكتب رقم واتساب كامل، أو الصق لينك الجروب (chat.whatsapp.com/…).'
  if (input.meetingLink?.trim() && !meetingUrl(input.meetingLink)) e.meetingLink = 'الرابط ده مش مظبوط. انسخه كامل من زوم أو ميت.'
  if (input.rate !== undefined && !(Number.isFinite(input.rate) && input.rate >= 0)) e.rate = 'السعر لازم يكون رقمًا موجبًا.'
  if (input.age !== undefined && !(Number.isInteger(input.age) && input.age >= 3 && input.age <= 99)) e.age = 'العمر بين ٣ و٩٩ سنة.'
  return e
}

export type PlayStyle = 'kid' | 'big'

/** The student's play style: as the teacher set it, else «صغير» under 10 years old. */
export function playStyleOf(st?: { playStyle?: PlayStyle; age?: number }): PlayStyle {
  if (st?.playStyle) return st.playStyle
  return st?.age !== undefined && st.age < 10 ? 'kid' : 'big'
}

/** The student's brothers and sisters still taking lessons. */
export function siblingsOf(s: Pick<Student, 'id' | 'familyId'>, students: Student[]): Student[] {
  if (!s.familyId) return []
  return students.filter((x) => x.id !== s.id && x.familyId === s.familyId && !x.deletedAt && x.status !== 'left')
}

/**
 * Saving a student's brothers and sisters: the family ids to write so they all share one.
 * Chosen siblings join the family (with their own families, if they had one); siblings left out leave it.
 */
export function familyChanges(s: Pick<Student, 'id' | 'familyId'>, chosen: string[], students: Pick<Student, 'id' | 'familyId'>[], newId: string): { id: string; familyId: string | undefined }[] {
  const before = new Set(s.familyId ? students.filter((x) => x.id !== s.id && x.familyId === s.familyId).map((x) => x.id) : [])
  const want = new Set(chosen.filter((id) => id !== s.id))
  const out = new Map<string, string | undefined>()
  if (!want.size) {
    if (s.familyId) out.set(s.id, undefined)
    // One left alone is no family.
    if (before.size === 1) for (const id of before) out.set(id, undefined)
  } else {
    const fid = s.familyId ?? students.find((x) => want.has(x.id) && x.familyId)?.familyId ?? newId
    if (s.familyId !== fid) out.set(s.id, fid)
    const joining = new Set(students.filter((x) => want.has(x.id)).map((x) => x.familyId).filter((f): f is string => !!f && f !== fid))
    for (const x of students) {
      if (x.id === s.id) continue
      if (want.has(x.id) || (x.familyId && joining.has(x.familyId))) {
        if (x.familyId !== fid) out.set(x.id, fid)
      } else if (before.has(x.id)) out.set(x.id, undefined)
    }
  }
  return [...out].map(([id, familyId]) => ({ id, familyId }))
}
