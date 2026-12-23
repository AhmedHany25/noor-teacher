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
  it('offers a background photo in «المظهر»', () => {
    renderApp('/settings', {})
    const photo = screen.getByRole('region', { name: 'صورة الخلفية' })
    expect(within(photo).getByLabelText('اختار صورة')).toHaveAttribute('accept', 'image/*')
  })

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
  it('brings back everything from a backup of this app: commitments, games content, designs, boards and preferences', async () => {
    const backup = {
      app: 'noor-teacher-app',
      v: 1,
      exportedAt: 1,
      data: {
        students: [],
        academies: [],
        groups: [],
        sessions: [],
        payments: [],
        legacy: {},
        commitments: [{ id: 'k1', title: 'تسميع على الشيخ', kind: 'recite', slots: [] }],
        gameContent: [{ id: 'c1', kind: 'word', surah: 78, word: 'مهادا', meaning: 'فرش' }],
        cardDesigns: [{ id: 'd1', name: 'رمضان', base: 'notebook', color: '#8a5cd6' }],
        boards: [{ id: 'general', strokes: [] }],
        profile: { boardPhrases: ['أحسنت'] },
      },
    }
    const { repos } = renderApp('/settings')
    await userEvent.upload(screen.getByLabelText('اختيار ملف النسخة الاحتياطية'), file(JSON.stringify(backup)))
    const summary = await screen.findByRole('region', { name: 'ملخص الاستيراد' })
    expect(summary).toHaveTextContent('١ التزام')
    expect(summary).toHaveTextContent('إعداداتك')
    await userEvent.click(within(summary).getByRole('button', { name: 'استيراد' }))
    expect(repos.commitments.all().map((c) => c.id)).toEqual(['k1'])
    expect(repos.gameContent.all().map((c) => c.id)).toEqual(['c1'])
    expect(repos.cardDesigns.all().map((c) => c.id)).toEqual(['d1'])
    expect(repos.boards.all().map((c) => c.id)).toEqual(['general'])
    expect(repos.profileNow().boardPhrases).toEqual(['أحسنت'])
  })

  it('offers downloading a full backup', async () => {
    renderApp('/settings')
    await waitFor(() => expect(screen.getByRole('button', { name: 'تنزيل نسخة احتياطية' })).toBeEnabled())
  })
})

describe('Appearance', () => {
  it('shows quick add, the bell and the teacher\'s initial beside the day on Today', async () => {
    localStorage.clear()
    renderApp('/')
    expect(screen.getByRole('link', { name: /أحمد، المزيد والإعدادات/ })).toHaveAttribute('href', '/more')
    await userEvent.click(screen.getByLabelText('إضافة'))
    const sheet = screen.getByRole('dialog', { name: 'إضافة' })
    for (const [name, href] of [
      ['طالب جديد', '/students/new'],
      ['التزام جديد', '/commitments/new'],
      ['حلقة جديدة', '/groups/new'],
      ['حصة تجريبية', '/trial/new'],
      ['نقل حصة لموعد تاني', '/reschedule?mode=move'],
      ['تغيير موعد طالب', '/reschedule?mode=change'],
      ['مبلغ استلمته', '/payments/new'],
    ])
      expect(within(sheet).getByRole('link', { name })).toHaveAttribute('href', href)
    await userEvent.click(within(sheet).getByRole('button', { name: 'قفل' }))
    expect(screen.queryByRole('dialog', { name: 'إضافة' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^الإشعارات/ })).toHaveLength(1)
  })

  it('switches between the three looks and remembers the choice', async () => {
    localStorage.clear()
    renderApp('/settings')
    const looks = screen.getByRole('group', { name: 'الشكل' })
    expect(within(looks).getByRole('button', { name: /الكلاسيكي/ })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(looks).getByRole('button', { name: /ورق المصحف/ }))
    expect(document.documentElement.dataset.look).toBe('paper')
    expect(localStorage.getItem('noor-look')).toBe('paper')
    await userEvent.click(within(looks).getByRole('button', { name: /ليلة/ }))
    expect(document.documentElement.dataset.look).toBe('night')
    await userEvent.click(screen.getByLabelText('خط أتقل وأوضح'))
    expect(document.documentElement.hasAttribute('data-bold')).toBe(true)
    localStorage.clear()
  })

  it('starts light, switches to dark or the system\'s, and remembers the choice', async () => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    renderApp('/settings')
    expect(screen.getByRole('radio', { name: 'فاتح' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'ليلي' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('noor-theme')).toBe('dark')

    await userEvent.click(screen.getByRole('radio', { name: 'تلقائي' }))
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(localStorage.getItem('noor-theme')).toBe('auto')

    await userEvent.click(screen.getByRole('radio', { name: 'فاتح' }))
    expect(document.documentElement.dataset.theme).toBe('light')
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
