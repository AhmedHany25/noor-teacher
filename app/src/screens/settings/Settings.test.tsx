import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

const oldBackup = {
  app: 'noor-teacher',
  v: 1,
  db: {
    settings: { currency: 'جنيه' },
    academies: [{ id: 'A1', name: 'الفرقان' }],
    students: [
      { id: 'S1', name: 'يوسف', academy: 'A1', mode: 'session', rate: 40 },
      { id: 'S2', name: 'سارة', academy: '', mode: 'month', rate: 600 },
    ],
    groups: [{ id: 'G1', students: ['S1'], date: '2026-10-02', time: '17:00', dur: 30, repeat: 'weekly', days: ['5'] }],
    attendance: { 'G1|2026-10-02': { st: { S1: 'p' } } },
    plans: [{ id: 'P1' }],
  },
}

const file = (content: string, name = 'backup.json') => new File([content], name, { type: 'application/json' })

describe('Import from the old site', () => {
  it('shows a summary first and imports only after confirming', async () => {
    const { repos } = renderApp('/settings')
    await userEvent.upload(screen.getByLabelText('اختيار ملف النسخة الاحتياطية'), file(JSON.stringify(oldBackup)))

    const summary = await screen.findByRole('region', { name: 'ملخص الاستيراد' })
    expect(summary).toHaveTextContent('٢ طالب')
    expect(summary).toHaveTextContent('١ حلقة')
    expect(summary).toHaveTextContent('١ حصة مسجلة')
    expect(repos.students.all()).toHaveLength(0)

    await userEvent.click(within(summary).getByRole('button', { name: 'استيراد' }))
    expect(
      repos.students
        .all()
        .map((s) => s.name)
        .sort(),
    ).toEqual(['سارة', 'يوسف'])
    expect(repos.sessions.all()).toHaveLength(1)
    expect(await repos.loadLegacy()).toHaveProperty('plans')
    expect(screen.getByRole('status')).toHaveTextContent('تم استيراد البيانات')
    expect(screen.queryByRole('region', { name: 'ملخص الاستيراد' })).not.toBeInTheDocument()
  })

  it('can be cancelled', async () => {
    const { repos } = renderApp('/settings')
    await userEvent.upload(screen.getByLabelText('اختيار ملف النسخة الاحتياطية'), file(JSON.stringify(oldBackup)))
    await userEvent.click(await screen.findByRole('button', { name: 'إلغاء' }))
    expect(screen.queryByRole('region', { name: 'ملخص الاستيراد' })).not.toBeInTheDocument()
    expect(repos.students.all()).toHaveLength(0)
  })

  it('explains a wrong file', async () => {
    renderApp('/settings')
    await userEvent.upload(screen.getByLabelText('اختيار ملف النسخة الاحتياطية'), file('hello'))
    expect(await screen.findByRole('alert')).toHaveTextContent('الملف مش JSON صالح.')
  })

  it('warns when the app already has students', async () => {
    renderApp('/settings', { students: [{ id: 'x', name: 'موجود', academyId: null, status: 'active', createdAt: 1 }] })
    await userEvent.upload(screen.getByLabelText('اختيار ملف النسخة الاحتياطية'), file(JSON.stringify(oldBackup)))
    expect(await screen.findByRole('region', { name: 'ملخص الاستيراد' })).toHaveTextContent('ممكن يتكرروا')
  })
})

describe('Backup', () => {
  it('offers downloading a full backup', async () => {
    renderApp('/settings')
    await waitFor(() => expect(screen.getByRole('button', { name: 'تنزيل نسخة احتياطية' })).toBeEnabled())
  })
})

describe('Appearance', () => {
  it('shows the top bar with the name, search and quick add in the new design', async () => {
    localStorage.clear()
    renderApp('/')
    expect(screen.getByRole('link', { name: /أحمد، الإعدادات/ })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('link', { name: 'ابحث عن طالب' })).toHaveAttribute('href', '/students?find')
    await userEvent.click(screen.getByLabelText('إضافة'))
    expect(screen.getByRole('menuitem', { name: 'طالب جديد' })).toHaveAttribute('href', '/students/new')
    expect(screen.getAllByRole('link', { name: /^الإشعارات/ })).toHaveLength(1)
  })

  it('starts on the new design over the dusk sky, and remembers another background', async () => {
    localStorage.clear()
    renderApp('/settings')
    expect(screen.getByRole('radio', { name: 'الجديد' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'سما المغرب' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'ليل' }))
    expect(document.documentElement.dataset.sky).toBe('night')
    expect(localStorage.getItem('noor-sky')).toBe('night')
    expect(screen.getByText('صورة من عندك')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('وضوح الكروت'), { target: { value: '90' } })
    expect(localStorage.getItem('noor-glass')).toBe('90')
    expect(document.documentElement.style.getPropertyValue('--glass-alpha')).toBe('0.9')
    await userEvent.click(screen.getByRole('button', { name: 'البحر' }))
    expect(document.documentElement.dataset.sky).toBe('sea')
    expect(within(screen.getByRole('group', { name: 'لون التطبيق' })).getByRole('button', { name: 'تركواز' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(screen.getByRole('group', { name: 'لون التطبيق' })).getByRole('button', { name: 'بنفسجي' }))
    expect(document.documentElement.dataset.accent).toBe('violet')
    expect(localStorage.getItem('noor-accent')).toBe('violet')
    await userEvent.click(screen.getByLabelText('خط أتقل وأوضح'))
    expect(document.documentElement.hasAttribute('data-bold')).toBe(true)
    localStorage.clear()
  })

  it('switches between auto, light and dark in the classic design and remembers the choice', async () => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    renderApp('/settings')
    await userEvent.click(screen.getByRole('radio', { name: 'الكلاسيكي' }))
    expect(document.documentElement.dataset.design).toBe('classic')
    expect(localStorage.getItem('noor-design')).toBe('classic')
    expect(screen.getByRole('radio', { name: 'تلقائي' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'ليلي' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('noor-theme')).toBe('dark')

    await userEvent.click(screen.getByRole('radio', { name: 'فاتح' }))
    expect(document.documentElement.dataset.theme).toBe('light')

    await userEvent.click(screen.getByRole('radio', { name: 'تلقائي' }))
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(localStorage.getItem('noor-theme')).toBeNull()
    localStorage.clear()
  })
})

describe('Ready notes and their colours', () => {
  it('adds a note with a colour, recolours a ready one and removes the own one', async () => {
    const { repos } = renderApp('/settings')
    const box = screen.getByRole('region', { name: 'الملاحظات الجاهزة وألوانها' })
    await userEvent.type(within(box).getByRole('textbox', { name: 'ملاحظة جديدة' }), 'الوقف هنا')
    await userEvent.click(within(box).getByRole('radio', { name: 'لون #2563eb' }))
    await userEvent.click(within(box).getByRole('button', { name: 'إضافة' }))
    expect(repos.profileNow().noteKinds).toEqual([{ text: 'الوقف هنا', color: '#2563eb' }])

    fireEvent.change(within(box).getByLabelText('لون «إدغام»'), { target: { value: '#ff0000' } })
    expect(repos.profileNow().noteKinds).toContainEqual({ text: 'إدغام', color: '#ff0000' })

    await userEvent.click(within(box).getByRole('button', { name: 'امسح «الوقف هنا»' }))
    expect(repos.profileNow().noteKinds).toEqual([{ text: 'إدغام', color: '#ff0000' }])
  })
})
