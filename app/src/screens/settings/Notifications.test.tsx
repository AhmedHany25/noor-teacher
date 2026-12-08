import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataProvider } from '../../data/DataProvider'
import { memoryRepos } from '../../data/memoryRepos'
import { NotificationsSection, type PushApi } from './NotificationsSection'

function setup(push: Partial<PushApi> = {}) {
  const repos = memoryRepos()
  const api: PushApi = {
    supported: () => true,
    enable: vi.fn(async () => 'token-123'),
    label: () => 'Android، Chrome',
    ...push,
  }
  render(
    <DataProvider repos={repos}>
      <NotificationsSection push={api} />
    </DataProvider>,
  )
  return { repos, api }
}

beforeEach(() => localStorage.clear())

describe('Notification settings', () => {
  it('registers this device and saves the default reminder choices', async () => {
    const { repos } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'تفعيل الإشعارات على الجهاز ده' }))
    expect(repos.devices.all()).toMatchObject([{ id: 'token-123', token: 'token-123', label: 'Android، Chrome' }])
    expect(repos.profileNow().notify).toMatchObject({ beforeOn: true, beforeMinutes: 15, eodOn: true, eodTime: '21:00', morningOn: false })
    expect(screen.getByText(/مفعّلة على الجهاز ده/)).toBeInTheDocument()
  })

  it('asks the server for a test notification', async () => {
    const { repos } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'تفعيل الإشعارات على الجهاز ده' }))
    await userEvent.click(screen.getByRole('button', { name: 'جرّب إشعار' }))
    expect(repos.profileNow().testPushAt).toEqual(expect.any(Number))
    expect(screen.getByText(/مستني الإشعار التجريبي/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'جرّب إشعار' })).toBeDisabled()
  })

  it('explains why it could not be enabled', async () => {
    setup({ enable: async () => Promise.reject(new Error('الإشعارات مقفولة. افتحها من إعدادات المتصفح للموقع ده.')) })
    await userEvent.click(screen.getByRole('button', { name: 'تفعيل الإشعارات على الجهاز ده' }))
    expect(screen.getByRole('alert')).toHaveTextContent('الإشعارات مقفولة')
  })

  it('changes reminder choices', async () => {
    const { repos } = setup()
    await userEvent.selectOptions(screen.getByLabelText('قبل الحصة بـ'), '30')
    await userEvent.click(screen.getByRole('checkbox', { name: 'ملخص الصبح بحصص اليوم' }))
    expect(repos.profileNow().notify).toMatchObject({ beforeMinutes: 30, morningOn: true })
  })

  it('tells the teacher when the browser cannot do notifications', () => {
    setup({ supported: () => false })
    expect(screen.getByText(/المتصفح ده مش بيدعم الإشعارات/)).toBeInTheDocument()
  })

  it("saves the teacher's own reminder text, with a preview, and can bring the original back", async () => {
    const { repos } = setup()
    await userEvent.click(screen.getByText('نص رسالة التذكير لأولياء الأمور'))
    const box = screen.getByLabelText('النص')
    await userEvent.clear(box)
    await userEvent.type(box, 'حصة ')
    await userEvent.click(screen.getByRole('button', { name: '+ اسم الطالب' }))
    expect(screen.getByText(/مافيهوش/)).toBeInTheDocument()
    await userEvent.type(box, ' الساعة ')
    await userEvent.click(screen.getByRole('button', { name: '+ الوقت' }))
    expect(screen.getByText('حصة يوسف الساعة ٦:٣٠ م')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'حفظ النص' }))
    expect(repos.profileNow().reminderTemplate).toBe('حصة {الاسم} الساعة {الوقت}')
    await userEvent.click(screen.getByRole('button', { name: 'رجّع النص الأصلي' }))
    expect(repos.profileNow().reminderTemplate).toBeNull()
  })
})
