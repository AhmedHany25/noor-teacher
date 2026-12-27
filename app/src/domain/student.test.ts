import { describe, expect, it } from 'vitest'
import { filterStudents, firstName, lessonLink, meetingUrl, normalizeArabic, validateStudent, whatsappNumber, type Student, type StudentInput } from './student'

describe('lesson links', () => {
  it('accepts pasted links with or without https, and rejects junk', () => {
    expect(meetingUrl('meet.google.com/abc-defg-hij')).toBe('https://meet.google.com/abc-defg-hij')
    expect(meetingUrl(' https://us02web.zoom.us/j/123?pwd=x ')).toBe('https://us02web.zoom.us/j/123?pwd=x')
    expect(meetingUrl('zoom')).toBeNull()
    expect(meetingUrl('javascript:alert(1)')).toBeNull()
    expect(meetingUrl('')).toBeNull()
  })

  it("opens the first of the lesson's students that has a link", () => {
    const a = { id: 'a', name: 'أ', academyId: null, status: 'active', createdAt: 1 } as Student
    const b = { ...a, id: 'b', meetingLink: 'meet.google.com/x' }
    expect(lessonLink(['a', 'b'], [a, b])).toBe('https://meet.google.com/x')
    expect(lessonLink(['a'], [a, b])).toBeNull()
  })
})

describe('whatsappNumber', () => {
  it('turns an Egyptian local number into international form using the default country', () => {
    expect(whatsappNumber('01012345678', undefined, 'Africa/Cairo')).toBe('201012345678')
  })

  it("uses the student's own country when set", () => {
    expect(whatsappNumber('0501234567', 'Asia/Riyadh', 'Africa/Cairo')).toBe('966501234567')
  })

  it('keeps numbers that start with + or 00 as they are', () => {
    expect(whatsappNumber('+971 50 123 4567', 'Africa/Cairo', 'Africa/Cairo')).toBe('971501234567')
    expect(whatsappNumber('00965 9123 4567', undefined, 'Africa/Cairo')).toBe('96591234567')
  })

  it('accepts Arabic-Indic digits and separators', () => {
    expect(whatsappNumber('٠١٠-١٢٣٤-٥٦٧٨', undefined, 'Africa/Cairo')).toBe('201012345678')
  })

  it('does not add the country code twice', () => {
    expect(whatsappNumber('201012345678', undefined, 'Africa/Cairo')).toBe('201012345678')
  })

  it('returns null for empty or too-short input', () => {
    expect(whatsappNumber('', undefined, 'Africa/Cairo')).toBeNull()
    expect(whatsappNumber('123', undefined, 'Africa/Cairo')).toBeNull()
  })
})

describe('normalizeArabic', () => {
  it('ignores hamza forms, taa marbuta, alef maqsura, tashkeel and case', () => {
    expect(normalizeArabic('أَحْمَد')).toBe(normalizeArabic('احمد'))
    expect(normalizeArabic('فاطمة')).toBe(normalizeArabic('فاطمه'))
    expect(normalizeArabic('مصطفى')).toBe(normalizeArabic('مصطفي'))
    expect(normalizeArabic('Omar')).toBe('omar')
  })
})

const s = (over: Partial<Student>): Student => ({
  id: over.id ?? over.name ?? 'x',
  name: 'x',
  academyId: null,
  status: 'active',
  createdAt: 0,
  ...over,
})

describe('filterStudents', () => {
  const list = [s({ name: 'يوسف أحمد' }), s({ name: 'إبراهيم', status: 'paused' }), s({ name: 'آدم', status: 'left' }), s({ name: 'أمينة' })]

  it('keeps only the requested status, sorted by Arabic name', () => {
    expect(filterStudents(list, { status: 'active', query: '' }).map((x) => x.name)).toEqual(['أمينة', 'يوسف أحمد'])
  })

  it('searches across hamza variants within the status', () => {
    expect(filterStudents(list, { status: 'paused', query: 'ابراهيم' }).map((x) => x.name)).toEqual(['إبراهيم'])
  })

  it('matches part of a name', () => {
    expect(filterStudents(list, { status: 'active', query: 'احمد' }).map((x) => x.name)).toEqual(['يوسف أحمد'])
  })
})

describe('validateStudent', () => {
  const ok: StudentInput = { name: 'يوسف', academyId: null, status: 'active' }

  it('accepts a minimal valid student', () => {
    expect(validateStudent(ok)).toEqual({})
  })

  it('requires a name', () => {
    expect(validateStudent({ ...ok, name: '   ' }).name).toBeDefined()
  })

  it('rejects a phone number that cannot be used on WhatsApp', () => {
    expect(validateStudent({ ...ok, guardianPhone: '12' }).guardianPhone).toBeDefined()
  })

  it('rejects a negative or non-numeric rate and a silly age', () => {
    expect(validateStudent({ ...ok, rate: -5 }).rate).toBeDefined()
    expect(validateStudent({ ...ok, age: 0 }).age).toBeDefined()
    expect(validateStudent({ ...ok, age: 120 }).age).toBeDefined()
  })
})

describe('where the lesson reminder goes', () => {
  it('prefers the group, then the chosen number, then the guardian', async () => {
    const { reminderTarget, validateStudent } = await import('./student')
    expect(reminderTarget({ reminderTo: 'chat.whatsapp.com/Zx9', guardianPhone: '01012345678' }, 'Africa/Cairo')).toEqual({ group: 'https://chat.whatsapp.com/Zx9' })
    expect(reminderTarget({ reminderTo: '01122334455', guardianPhone: '01012345678' }, 'Africa/Cairo')).toEqual({ phone: '201122334455' })
    expect(reminderTarget({ guardianPhone: '01012345678' }, 'Africa/Cairo')).toEqual({ phone: '201012345678' })
    expect(reminderTarget({}, 'Africa/Cairo')).toBeNull()
    expect(validateStudent({ name: 'يوسف', academyId: null, status: 'active', reminderTo: 'شات' }).reminderTo).toBeTruthy()
  })
})

describe('the name to call a student by', () => {
  it('is the first word, or two words that make one name', () => {
    expect(firstName('يوسف أحمد')).toBe('يوسف')
    expect(firstName(' عبد الرحمن محمد ')).toBe('عبد الرحمن')
    expect(firstName('عبدالله سالم')).toBe('عبدالله')
    expect(firstName('أبو بكر سالم')).toBe('أبو بكر')
    expect(firstName('أم كلثوم علي')).toBe('أم كلثوم')
    expect(firstName('نور الدين محمود')).toBe('نور الدين')
    expect(firstName('سيف الإسلام أحمد')).toBe('سيف الإسلام')
    expect(firstName('فتح الله عمر')).toBe('فتح الله')
    expect(firstName('نور محمد')).toBe('نور')
    expect(firstName('عبد')).toBe('عبد')
  })
})
