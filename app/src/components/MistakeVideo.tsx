/**
 * «فيديو الأخطاء»: the sheikh reads each ayah with a mistake, then the wrong word as many times as the teacher
 * chose, then the ayah again, with the ayah and the word on screen. The teacher picks the voice (the children's
 * voices repeating after the sheikh among them) and, for each student, the look: green like the app, or the blue
 * sky for young children. Made on the device (the video library loads only then), to send
 * to the parents on WhatsApp.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { REPS, saveVideoChoice, savedVideoChoice, timesText, VIDEO_LOOKS, VIDEO_VOICES, videoVoice, type VideoChoice, type VideoLook } from '../domain/mistakeVideo'
import type { QuranText } from '../domain/mushaf'
import type { Mistake } from '../domain/notes'
import { toArabicDigits } from '../lib/format'
import type { VideoProgress } from '../lib/mistakeVideo'
import type { SendTarget } from '../lib/whatsappSend'
import { SendFileButton } from './WhatsAppSend'

type State =
  | { kind: 'idle' }
  | { kind: 'making'; progress?: VideoProgress }
  | { kind: 'done'; url: string; file: File; seconds: number }
  | { kind: 'error'; text: string }

const ERRORS: Record<string, string> = {
  offline: 'مش قادر يحمّل صوت الشيخ. اتأكد إن النت شغال وجرّب تاني.',
  unsupported: 'الجهاز ده مش بيعرف يعمل فيديو. جرّب من كروم على الموبايل أو الكمبيوتر.',
}

const clock = (seconds: number) => {
  const s = Math.round(seconds)
  return toArabicDigits(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
}

function progressText(p?: VideoProgress): string {
  if (!p) return 'بيجهّز...'
  if (p.stage === 'voice') return `بيحمّل صوت الشيخ: ${toArabicDigits(p.done)} من ${toArabicDigits(p.total)}`
  return `بيعمل الفيديو: ${toArabicDigits(Math.round((p.done / Math.max(1, p.total)) * 100))}٪`
}

type Props = {
  name: string
  dateText: string
  mistakes: Mistake[]
  quran: QuranText
  /** This student's look, and where a new pick is kept. */
  look: VideoLook
  onLook: (look: VideoLook) => void
  /** The student's group or number, where «إرسال الفيديو على واتساب» goes. */
  target: SendTarget
}

export function MistakeVideo({ name, dateText, mistakes, quran, look, onLook, target }: Props) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const abort = useRef<AbortController | null>(null)
  const url = useRef<string | null>(null)
  useEffect(
    () => () => {
      abort.current?.abort()
      if (url.current) URL.revokeObjectURL(url.current)
    },
    [],
  )
  const [choice, setChoice] = useState<VideoChoice>(savedVideoChoice)
  const voice = videoVoice(choice.voice)
  const repsLabel = useId()
  const lookLabel = useId()
  const choose = (next: Partial<VideoChoice>) =>
    setChoice((c) => {
      const out = { ...c, ...next }
      saveVideoChoice(out)
      return out
    })

  async function make() {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setState({ kind: 'making' })
    try {
      const { makeMistakeVideo } = await import('../lib/mistakeVideo')
      const res = await makeMistakeVideo({ name, dateText, mistakes, quran, voice: choice.voice, reps: choice.reps, look }, (progress) => setState({ kind: 'making', progress }), ctl.signal)
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = URL.createObjectURL(res.blob)
      setState({ kind: 'done', url: url.current, file: new File([res.blob], `أخطاء-${name}.mp4`, { type: 'video/mp4' }), seconds: res.duration })
    } catch (e) {
      if (ctl.signal.aborted) return setState({ kind: 'idle' })
      const reason = (e as { reason?: string }).reason ?? ''
      setState({ kind: 'error', text: ERRORS[reason] ?? 'حصلت مشكلة وهو بيعمل الفيديو. جرّب تاني.' })
    }
  }

  const status =
    state.kind === 'making'
      ? progressText(state.progress)
      : state.kind === 'done'
        ? `الفيديو جاهز، مدته ${clock(state.seconds)}`
        : state.kind === 'error'
          ? state.text
          : ''

  return (
    <div className="mistake-video">
      {state.kind === 'making' ? (
        <div className="mistake-video-making">
          <p className="field-hint">{status}</p>
          <progress max={1} value={state.progress ? (state.progress.stage === 'voice' ? 0.15 * (state.progress.done / Math.max(1, state.progress.total)) : 0.15 + 0.85 * (state.progress.done / Math.max(1, state.progress.total))) : 0} aria-label="الفيديو بيتعمل" />
          <button type="button" className="btn btn-quiet" onClick={() => abort.current?.abort()}>
            إلغاء
          </button>
        </div>
      ) : (
        <>
          <div className="mistake-video-options">
            <div className="field" role="group" aria-labelledby={lookLabel}>
              <span className="field-label" id={lookLabel}>
                شكل الفيديو
              </span>
              <div className="card-look">
                {VIDEO_LOOKS.map((x) => (
                  <button key={x.id} type="button" aria-pressed={look === x.id} onClick={() => onLook(x.id)}>
                    <span className={`video-look-dot video-look-${x.id}`} aria-hidden="true" />
                    {x.name}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="field-label">صوت الشيخ</span>
              <select value={choice.voice} onChange={(e) => choose({ voice: e.target.value })}>
                {VIDEO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field" role="group" aria-labelledby={repsLabel}>
              <span className="field-label" id={repsLabel}>
                الكلمة الغلط تتكرر
              </span>
              <div className="mistake-video-reps">
                <button type="button" className="chip" aria-label="أقل" disabled={choice.reps <= REPS.min} onClick={() => choose({ reps: choice.reps - 1 })}>
                  −
                </button>
                <b aria-live="polite">{timesText(choice.reps)}</b>
                <button type="button" className="chip" aria-label="أكتر" disabled={choice.reps >= REPS.max} onClick={() => choose({ reps: choice.reps + 1 })}>
                  +
                </button>
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-quiet" onClick={() => void make()}>
            🎬 {state.kind === 'done' ? 'اعمل الفيديو تاني' : 'فيديو الأخطاء بصوت الشيخ'}
          </button>
        </>
      )}
      {state.kind === 'idle' && (
        <p className="field-hint">
          الشيخ بيقرا الآية، وبعدها الكلمة الغلط {timesText(choice.reps)}، وبعدها الآية تاني{voice.kids && '، والأطفال بيرددوا وراه كل مرة'}.
        </p>
      )}
      {state.kind === 'error' && <p className="field-error">{state.text}</p>}
      <p className="sr-only" aria-live="polite">
        {state.kind === 'making' ? '' : status}
      </p>
      {state.kind === 'done' && (
        <div className="mistake-card">
          <video src={state.url} controls playsInline preload="metadata" aria-label={`فيديو أخطاء ${name}، مدته ${clock(state.seconds)}`} />
          <SendFileButton target={target} file={state.file} url={state.url} label="إرسال الفيديو على واتساب" it={{ name: 'الفيديو', feminine: false }} />
        </div>
      )}
    </div>
  )
}
