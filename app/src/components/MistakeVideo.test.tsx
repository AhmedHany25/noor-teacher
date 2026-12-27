import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MistakeVideo } from './MistakeVideo'

const make = vi.fn()
vi.mock('../lib/mistakeVideo', () => ({ makeMistakeVideo: (...args: unknown[]) => make(...args) }))

const quran = Array.from({ length: 114 }, () => ['كَلَّا سَيَعْلَمُونَ'])
const mistakes = [{ s: 78, a: 4, w: 0, type: 'hifz' as const }]
const group = { group: 'https://chat.whatsapp.com/AbC123' }
const base = { dateText: '', mistakes, quran, look: 'blue' as const, onLook: () => {}, target: group }

describe('the mistakes video button', () => {
  afterEach(() => {
    make.mockReset()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('lets the teacher pick the look, the voice and the repeats, makes the video with them and sends it to the group', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:video')
    URL.revokeObjectURL = vi.fn()
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const onLook = vi.fn()
    make.mockImplementation(async (_input, onProgress: (p: unknown) => void) => {
      onProgress({ stage: 'voice', done: 0, total: 1 })
      return { blob: new Blob(['mp4'], { type: 'video/mp4' }), duration: 32.3, voice: 'المنشاوي مع الأطفال' }
    })
    render(<MistakeVideo {...base} name="يوسف أحمد" dateText="الأحد، ٢٠ ديسمبر" onLook={onLook} />)
    expect(screen.getByRole('button', { name: 'ألوان الأطفال' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'الأخضر' }))
    expect(onLook).toHaveBeenCalledWith('green')
    expect(screen.getByText('الشيخ بيقرا الآية، وبعدها الكلمة الغلط ٣ مرات، وبعدها الآية تاني.')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('صوت الشيخ'), 'Minshawy_Teacher_128kbps')
    await userEvent.click(screen.getByRole('button', { name: 'أكتر' }))
    await userEvent.click(screen.getByRole('button', { name: 'أكتر' }))
    expect(screen.getByText('الشيخ بيقرا الآية، وبعدها الكلمة الغلط ٥ مرات، وبعدها الآية تاني، والأطفال بيرددوا وراه كل مرة.')).toBeInTheDocument()
    // Kept for the next video on this device.
    expect(JSON.parse(localStorage.getItem('noor-mistake-video') ?? '{}')).toEqual({ voice: 'Minshawy_Teacher_128kbps', reps: 5 })
    await userEvent.click(screen.getByRole('button', { name: /فيديو الأخطاء بصوت الشيخ/ }))
    expect(await screen.findByLabelText('فيديو أخطاء يوسف أحمد، مدته ٠:٣٢')).toBeInTheDocument()
    expect(make.mock.calls[0][0]).toMatchObject({ name: 'يوسف أحمد', mistakes, voice: 'Minshawy_Teacher_128kbps', reps: 5, look: 'blue' })
    expect(screen.getByRole('link', { name: 'تنزيل' })).toHaveAttribute('download', 'أخطاء-يوسف أحمد.mp4')
    expect(screen.getByRole('button', { name: /اعمل الفيديو تاني/ })).toBeInTheDocument()
    // No share sheet here (a computer): the video is downloaded and the group opens, to drop it in.
    await userEvent.click(screen.getByRole('button', { name: 'إرسال الفيديو على واتساب' }))
    expect(download).toHaveBeenCalled()
    expect(open).toHaveBeenCalledWith('https://chat.whatsapp.com/AbC123', '_blank', 'noopener')
    expect(screen.getByText(/الفيديو نزل على الجهاز: اسحبه من التنزيلات جوه الجروب اللي فتح على واتساب/)).toBeInTheDocument()
  })

  it('hands the video to the share sheet on a phone', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:video')
    URL.revokeObjectURL = vi.fn()
    const share = vi.fn(async () => {})
    Object.assign(navigator, { canShare: () => true, share })
    make.mockResolvedValue({ blob: new Blob(['mp4'], { type: 'video/mp4' }), duration: 20, voice: 'الحصري' })
    render(<MistakeVideo {...base} name="يوسف" />)
    await userEvent.click(screen.getByRole('button', { name: /فيديو الأخطاء بصوت الشيخ/ }))
    expect(await screen.findByText('بتفتح قايمة المشاركة والفيديو جاهز: اختار واتساب، وبعدين جروب الطالب.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'إرسال الفيديو على واتساب' }))
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: [expect.any(File)] }))
    Object.assign(navigator, { canShare: undefined, share: undefined })
  })

  it('says the word once at the least and ten times at the most', async () => {
    localStorage.setItem('noor-mistake-video', JSON.stringify({ voice: 'Husary_Muallim_128kbps', reps: 2 }))
    render(<MistakeVideo {...base} name="يوسف" />)
    await userEvent.click(screen.getByRole('button', { name: 'أقل' }))
    expect(screen.getByText('مرة واحدة')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'أقل' })).toBeDisabled()
  })

  it('says what went wrong when there is no internet for the voice', async () => {
    make.mockRejectedValue(Object.assign(new Error('offline'), { reason: 'offline' }))
    render(<MistakeVideo {...base} name="يوسف" />)
    await userEvent.click(screen.getByRole('button', { name: /فيديو الأخطاء بصوت الشيخ/ }))
    expect(await screen.findByText('مش قادر يحمّل صوت الشيخ. اتأكد إن النت شغال وجرّب تاني.', { selector: '.field-error' })).toBeInTheDocument()
  })
})
