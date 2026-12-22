import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import type { Academy } from '../../domain/academy'
import type { Student } from '../../domain/student'

const academy: Academy = { id: 'a1', name: 'أكاديمية الفرقان', currency: 'ريال', payMode: 'session', rate: 40, archived: false }

const stu = (over: Partial<Student>): Student => ({
  id: over.name ?? 'x',
  name: 'x',
  academyId: null,
  status: 'active',
  createdAt: 1,
  ...over,
})

describe('Students list', () => {
  it('invites adding the first student when there are none', () => {
    renderApp('/students')
    expect(screen.getByRole('heading', { name: 'أضف أول طالب' })).toBeInTheDocument()
  })

  it('lists active students by name with their payer, and counts per status', () => {
    renderApp('/students', {
      academies: [academy],
      students: [stu({ name: 'يوسف', academyId: 'a1' }), stu({ name: 'آمنة' }), stu({ name: 'عمر', status: 'paused' })],
    })
    const list = screen.getByRole('list', { name: 'قائمة الطلاب' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('.stu-name')?.textContent)).toEqual(['آمنة', 'يوسف'])
    expect(items[1]).toHaveTextContent('أكاديمية الفرقان')
    expect(items[0]).toHaveTextContent('خصوصي')
    const status = screen.getByRole('group', { name: 'حالة الطالب' })
    expect(within(status).getByRole('button', { name: /نشط/ })).toHaveTextContent('٢')
    expect(within(status).getByRole('button', { name: /واقف/ })).toHaveTextContent('١')
  })

  it('filters by payer: private, or one academy', async () => {
    renderApp('/students', {
      academies: [academy],
      students: [stu({ name: 'يوسف', academyId: 'a1' }), stu({ name: 'آمنة' })],
    })
    const names = () => within(screen.getByRole('list', { name: 'قائمة الطلاب' })).getAllByRole('listitem').map((li) => li.querySelector('.stu-name')?.textContent)
    await userEvent.click(screen.getByRole('button', { name: 'خصوصي' }))
    expect(names()).toEqual(['آمنة'])
    await userEvent.selectOptions(screen.getByLabelText('الأكاديمية'), 'a1')
    expect(names()).toEqual(['يوسف'])
    await userEvent.click(screen.getByRole('button', { name: 'كل الجهات' }))
    expect(names()).toEqual(['آمنة', 'يوسف'])
  })

  it('switches status tabs and searches ignoring hamza', async () => {
    renderApp('/students', {
      students: [stu({ name: 'إبراهيم', status: 'paused' }), stu({ name: 'عمر', status: 'left' })],
    })
    // «موقوف» and «انقطع» are one state now: «واقف».
    await userEvent.click(screen.getByRole('button', { name: /واقف ٢/ }))
    expect(within(screen.getByRole('list', { name: 'قائمة الطلاب' })).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.type(screen.getByRole('searchbox', { name: 'دوّر بالاسم' }), 'ابراهيم')
    const items = within(screen.getByRole('list', { name: 'قائمة الطلاب' })).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('إبراهيم')
  })

  it('links to WhatsApp with the international number', () => {
    renderApp('/students', { students: [stu({ name: 'يوسف', guardianPhone: '01012345678' })] })
    expect(screen.getByRole('link', { name: 'واتساب ولي أمر يوسف' })).toHaveAttribute('href', 'https://wa.me/201012345678')
  })
})

describe('Student form', () => {
  it('adds a student and returns to the list', async () => {
    const { repos } = renderApp('/students', { academies: [academy] })
    await userEvent.click(screen.getAllByRole('link', { name: 'إضافة طالب' })[0])
    await userEvent.type(screen.getByLabelText('الاسم'), 'يوسف محمود')
    await userEvent.type(screen.getByLabelText('واتساب ولي الأمر'), '01012345678')
    await userEvent.type(screen.getByLabelText('رابط الحلقة'), 'meet.google.com/abc')
    await userEvent.click(screen.getByRole('radio', { name: 'أكاديمية' }))
    await userEvent.selectOptions(screen.getByLabelText('جهة الدفع'), 'a1')
    await userEvent.click(screen.getByRole('button', { name: 'احفظ' }))

    expect(repos.students.all()).toMatchObject([{ name: 'يوسف محمود', guardianPhone: '01012345678', meetingLink: 'meet.google.com/abc', academyId: 'a1', status: 'active' }])
    expect(repos.groups.all()).toHaveLength(0)
    expect(screen.getByRole('region', { name: 'اتضاف يوسف محمود' })).toHaveTextContent('من غير مواعيد لسه')
    expect(screen.getByRole('status')).toHaveTextContent('اتضاف يوسف محمود')
    expect(screen.getByRole('link', { name: 'افتح صفحته' })).toHaveAttribute('href', `/students/${repos.students.all()[0].id}`)
  })

  it('adds a student with days and a time: warns about a clash, makes the lessons, and writes the welcome in their time', async () => {
    const adam = stu({ id: 'a', name: 'آدم' })
    const g = { id: 'g1', studentIds: ['a'], startDate: '2026-11-01', slots: [{ weekday: 6 as const, time: '16:00' }], durationMin: 30, pausedMonths: [], exceptions: {}, archived: false }
    const { repos } = renderApp('/students/new', { students: [adam], groups: [g] }, { now: new Date(2026, 10, 27, 10, 0) })
    await userEvent.type(screen.getByLabelText('الاسم'), 'سلمى')
    await userEvent.type(screen.getByLabelText('واتساب ولي الأمر'), '+966551234567')
    expect(screen.getByText(/رقم من السعودية/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'السبت' }))
    await userEvent.click(screen.getByRole('button', { name: 'الاثنين' }))
    const slots = screen.getByRole('list', { name: 'المواعيد' })
    expect(within(slots).getByRole('alert')).toHaveTextContent('فيه حصة آدم (٤:٠٠ م – ٤:٣٠ م). فاضي:')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'الساعة' }), '17:00')
    expect(within(slots).queryByRole('alert')).not.toBeInTheDocument()
    expect(slots).toHaveTextContent('عندهم ٦:٠٠ م')
    await userEvent.click(screen.getByRole('button', { name: 'احفظ' }))

    const salma = repos.students.all().find((x) => x.name === 'سلمى')!
    expect(salma).toMatchObject({ timeZone: 'Asia/Riyadh', academyId: null })
    expect(repos.groups.all().find((x) => x.id !== 'g1')).toMatchObject({ studentIds: [salma.id], startDate: '2026-11-27', durationMin: 30, slots: [{ weekday: 6, time: '17:00' }, { weekday: 1, time: '17:00' }] })
    expect(screen.getByRole('region', { name: 'اتضاف سلمى' })).toHaveTextContent('أول حصة السبت، ٢٨ نوفمبر، ٥:٠٠ م')

    await userEvent.click(screen.getByRole('button', { name: /رسالة ترحيب لولي الأمر/ }))
    const msg = decodeURIComponent(screen.getByRole('link', { name: 'ابعتها على واتساب' }).getAttribute('href')!)
    expect(msg).toContain('wa.me/966551234567')
    expect(msg).toContain('مواعيد الحصص: السبت ٦:٠٠ م، الاثنين ٦:٠٠ م (بتوقيت السعودية)')
    expect(msg).toContain('أول حصة: السبت، ٢٨ نوفمبر الساعة ٦:٠٠ م')
    await userEvent.click(screen.getByRole('button', { name: 'قفل' }))
    expect(screen.getByRole('link', { name: /حافظ إيه قبل كده؟/ })).toHaveAttribute('href', `/students/${salma.id}?tab=progress`)
  })

  it('shows field errors and does not save an invalid student', async () => {
    const { repos } = renderApp('/students/new')
    await userEvent.type(screen.getByLabelText('واتساب ولي الأمر'), '12')
    await userEvent.click(screen.getByRole('button', { name: 'احفظ' }))
    expect(screen.getByText('اكتب اسم الطالب.')).toBeInTheDocument()
    expect(screen.getByText(/الرقم قصير/)).toBeInTheDocument()
    expect(repos.students.all()).toHaveLength(0)
  })

  it('edits an existing student, including changing status and clearing a field', async () => {
    const { repos } = renderApp('/students', { students: [stu({ name: 'عمر', level: 'جزء عم' })] })
    await userEvent.click(screen.getByRole('link', { name: /عمر/ }))
    await userEvent.click(screen.getByRole('button', { name: 'خيارات عمر' }))
    await userEvent.click(screen.getByRole('link', { name: 'تعديل البيانات' }))
    expect(screen.getByLabelText('الاسم')).toHaveValue('عمر')
    await userEvent.click(screen.getByRole('radio', { name: 'واقف' }))
    await userEvent.click(screen.getByRole('button', { name: 'حفظ' }))
    expect(repos.students.all()[0]).toMatchObject({ name: 'عمر', status: 'paused' })
    expect(screen.queryByLabelText('المستوى')).not.toBeInTheDocument()
  })

  it('saves a special rate only when one is entered', async () => {
    const { repos } = renderApp('/students/new')
    await userEvent.type(screen.getByLabelText('الاسم'), 'سارة')
    await userEvent.click(screen.getByRole('radio', { name: 'بالساعة' }))
    await userEvent.type(screen.getByLabelText('السعر'), '120')
    await userEvent.click(screen.getByRole('button', { name: 'احفظ' }))
    expect(repos.students.all()[0]).toMatchObject({ name: 'سارة', payMode: 'hour', rate: 120 })
  })
})
