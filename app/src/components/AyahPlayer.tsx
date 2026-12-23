import { useEffect, useRef, useState } from 'react'
import { RECITERS, ayahAudioUrl, saveReciter, savedReciter, type AyahRange } from '../domain/recitation'
import { ayahCount, surahName } from '../domain/quran'
import { SURAH_OPTIONS } from '../lib/rangeDraft'
import { Muyassar } from './Muyassar'
import { toArabicDigits } from '../lib/format'

const REPEATS = [1, 3, 5] as const

/**
 * Plays a passage ayah by ayah in the chosen reciter's voice; each ayah can repeat (for children memorising).
 * `onAyah` tells the page which ayah is playing, so it can show it. Give it a `key` per passage: a new passage starts fresh.
 */
export function AyahPlayer({
  range,
  onAyah,
  onRange,
  compact = false,
  young = true,
}: {
  range: AyahRange
  onAyah?: (s: number, a: number | null) => void
  /** Lets the teacher pick another passage (surah, from–to). */
  onRange?: (r: AyahRange) => void
  compact?: boolean
  /** A child: the tafsir starts on المختصر. */
  young?: boolean
}) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [reciter, setReciter] = useState(savedReciter)
  const [repeat, setRepeat] = useState<(typeof REPEATS)[number]>(1)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(range.from)
  const [failed, setFailed] = useState(false)
  const [picking, setPicking] = useState(false)
  const [meaning, setMeaning] = useState(false)
  // What the ended handler needs, always current.
  const live = useRef({ at, done: 0, repeat, reciter, range, onAyah })
  useEffect(() => {
    Object.assign(live.current, { repeat, reciter, range, onAyah })
  })

  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps

  function play(a: number) {
    const { reciter: r, range: g } = live.current
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.onended = ended
      audio.current.onerror = () => {
        setFailed(true)
        setPlaying(false)
        live.current.onAyah?.(live.current.range.s, null)
      }
    }
    live.current.at = a
    setAt(a)
    setFailed(false)
    audio.current.src = ayahAudioUrl(r, g.s, a)
    void audio.current.play().catch(() => {
      setFailed(true)
      setPlaying(false)
    })
    setPlaying(true)
    live.current.onAyah?.(g.s, a)
    // The next ayah starts loading now, so there is no gap.
    if (a < g.to) new Audio(ayahAudioUrl(r, g.s, a + 1)).preload = 'auto'
  }

  function ended() {
    const l = live.current
    l.done += 1
    if (l.done < l.repeat) return play(l.at)
    l.done = 0
    if (l.at < l.range.to) return play(l.at + 1)
    stop()
    setAt(l.range.from)
    l.at = l.range.from
  }

  function stop() {
    audio.current?.pause()
    live.current.done = 0
    setPlaying(false)
    live.current.onAyah?.(live.current.range.s, null)
  }

  function toggle() {
    if (playing) {
      audio.current?.pause()
      setPlaying(false)
      return
    }
    if (audio.current?.src && audio.current.currentTime > 0 && !audio.current.ended) {
      void audio.current
        .play()
        .then(() => setPlaying(true))
        .catch(() => setFailed(true))
      live.current.onAyah?.(range.s, at)
      return
    }
    play(at)
  }

  const where = `${surahName(range.s)} ${toArabicDigits(at)}`
  const span = range.from === range.to ? '' : ` من ${toArabicDigits(range.from)}–${toArabicDigits(range.to)}`
  return (
    <div className={compact ? 'ayah-player is-compact' : 'ayah-player'} role="group" aria-label="صوت القارئ">
      <button type="button" className="ap-play" onClick={toggle} aria-label={playing ? 'وقّف الصوت' : `شغّل ${where}`}>
        <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
      </button>
      <span className="ap-where" aria-live="polite">
        {failed ? 'مقدرتش أشغّل الصوت. اتأكد من النت.' : `${where}${span}`}
      </span>
      {!compact && range.from !== range.to && at > range.from && !playing && (
        <button type="button" className="ap-chip" onClick={() => play(range.from)} aria-label="من الأول">
          ⟲
        </button>
      )}
      <button
        type="button"
        className="ap-chip"
        aria-label={`كرّر كل آية ${toArabicDigits(repeat)} ${repeat === 1 ? 'مرة' : 'مرات'}`}
        onClick={() => {
          const next = REPEATS[(REPEATS.indexOf(repeat) + 1) % REPEATS.length]
          setRepeat(next)
          live.current.done = 0
        }}
      >
        {repeat === 1 ? 'مرة' : `×${toArabicDigits(repeat)}`}
      </button>
      {!compact && (
        <select
          className="ap-reciter"
          aria-label="القارئ"
          value={reciter}
          onChange={(e) => {
            setReciter(e.target.value)
            saveReciter(e.target.value)
            if (playing) {
              live.current.reciter = e.target.value
              play(at)
            }
          }}
        >
          {RECITERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      )}
      {!compact && (
        <div className="ap-more">
          {onRange && (
            <button type="button" className="ap-chip" aria-expanded={picking} onClick={() => setPicking(!picking)}>
              اختار المقطع
            </button>
          )}
          <button type="button" className="ap-chip" aria-expanded={meaning} onClick={() => setMeaning(!meaning)}>
            تفسير الآية
          </button>
        </div>
      )}
      {picking && onRange && (
        <PassagePicker
          range={range}
          onPick={(r) => {
            stop()
            setPicking(false)
            onRange(r)
          }}
        />
      )}
      {meaning && !compact && <Muyassar s={range.s} a={at} young={young} />}
    </div>
  )
}

/** A surah and from–to ayahs. */
function PassagePicker({ range, onPick }: { range: AyahRange; onPick: (r: AyahRange) => void }) {
  const [s, setS] = useState(range.s)
  const [from, setFrom] = useState(String(range.from))
  const [to, setTo] = useState(String(range.to))
  const [error, setError] = useState('')
  const n = ayahCount(s)
  const num = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
  return (
    <div className="ap-pick">
      <select aria-label="السورة" value={s} onChange={(e) => (setS(Number(e.target.value)), setFrom('1'), setTo(String(ayahCount(Number(e.target.value)))))}>
        {SURAH_OPTIONS}
      </select>
      <label>
        من آية <input inputMode="numeric" aria-label="من آية" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label>
        لـ <input inputMode="numeric" aria-label="لآية" value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          const f = num(from)
          const t = num(to)
          if (!(f >= 1 && t >= f && t <= n)) return setError(`${surahName(s)} فيها ${toArabicDigits(n)} آية. اكتب من آية كام لآية كام.`)
          onPick({ s, from: f, to: t })
        }}
      >
        شغّل المقطع ده
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => onPick({ s, from: 1, to: n })}>
        السورة كلها
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
