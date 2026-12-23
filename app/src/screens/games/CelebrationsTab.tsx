import { useState } from 'react'
import { useData, useProfile } from '../../data/data'
import { CELEB_EVENTS, eventOf, SOUND_NAMES, type CelebEvent, type CelebEventSettings, type CelebSettings, type CelebSound } from '../../domain/celebrations'
import type { PlayStyle } from '../../domain/student'
import { playSound, useFeedback } from './gameHooks'

const SIZES: { id: NonNullable<CelebSettings['size']>; label: string; hint: string }[] = [
  { id: 'age', label: 'حسب السن', hint: 'كبير للصغيرين، هادي للكبار' },
  { id: 'calm', label: 'هادي', hint: 'للكل' },
  { id: 'big', label: 'كبير', hint: 'للكل' },
]

/** «الاحتفالات» in «إدارة الألعاب»: what the student sees after each kind of answer. */
export function CelebrationsTab() {
  const { repos } = useData()
  const { profile } = useProfile()
  const settings = profile.celebrations ?? {}
  const [tryAs, setTryAs] = useState<PlayStyle>('kid')
  const fb = useFeedback(tryAs)
  const save = (next: CelebSettings) => repos.profile.patch({ celebrations: next })
  // Firestore refuses undefined inside a field: a setting put back to its default is left out, not set to undefined.
  const setEvent = (id: CelebEvent, p: CelebEventSettings) => {
    const ev = Object.fromEntries(Object.entries({ ...settings.events?.[id], ...p }).filter(([, v]) => v !== undefined)) as CelebEventSettings
    save({ ...settings, events: { ...settings.events, [id]: ev } })
  }

  return (
    <div className="cel">
      {fb.layer}
      <section className="gm-card" aria-label="حجم الاحتفال">
        <h2 className="gm-title">حجم الاحتفال</h2>
        <div className="cel-sizes">
          {SIZES.map((x) => (
            <button key={x.id} type="button" className="look-pick" aria-pressed={(settings.size ?? 'age') === x.id} onClick={() => save({ ...settings, size: x.id })}>
              <b>{x.label}</b>
              <small>{x.hint}</small>
            </button>
          ))}
        </div>
        <div className="gm-row">
          <span className="gm-hint">«جرّب» بيوريك الاحتفال لطالب</span>
          <div className="segmented gm-seg">
            {(
              [
                ['kid', 'صغير'],
                ['big', 'كبير'],
              ] as const
            ).map(([k, t]) => (
              <button key={k} type="button" className={`segment-btn${tryAs === k ? ' is-on' : ''}`} aria-pressed={tryAs === k} onClick={() => setTryAs(k)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </section>

      {CELEB_EVENTS.map((ev) => (
        <EventCard key={ev.id} ev={ev} value={eventOf(settings, ev.id)} custom={!!settings.events?.[ev.id]?.words} onChange={(p) => setEvent(ev.id, p)} onTry={() => fb.preview(ev.id)} />
      ))}

      <p className="gm-hint cel-note">الأصوات دلوقتي من النغمات الجاهزة في التطبيق، وبتشتغل من غير نت. رفع صوت من عندك لسه مش متاح.</p>
    </div>
  )
}

function EventCard({
  ev,
  value,
  custom,
  onChange,
  onTry,
}: {
  ev: (typeof CELEB_EVENTS)[number]
  value: { on: boolean; words: string[]; sound: CelebSound }
  custom: boolean
  onChange: (p: CelebEventSettings) => void
  onTry: () => void
}) {
  const [word, setWord] = useState('')
  const add = () => {
    const w = word.trim()
    if (w && !value.words.includes(w)) onChange({ words: [...value.words, w] })
    setWord('')
  }
  return (
    <section className={`gm-card cel-event${value.on ? '' : ' is-off'}`} aria-label={ev.title}>
      <label className="set-switch cel-head">
        <span>
          <b>{ev.title}</b>
          <small className="gm-hint">{ev.hint}</small>
        </span>
        <input type="checkbox" role="switch" checked={value.on} onChange={(e) => onChange({ on: e.target.checked })} aria-label={`${ev.title}: شغّال`} />
      </label>
      {value.on && (
        <>
          <div className="cel-words" role="list" aria-label={`كلمات «${ev.title}»`}>
            {value.words.map((w) => (
              <span key={w} role="listitem" className="chip cel-word">
                {w}
                {value.words.length > 1 && (
                  <button type="button" aria-label={`امسح «${w}»`} onClick={() => onChange({ words: value.words.filter((x) => x !== w) })}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <form
            className="gm-name"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <input aria-label={`كلمة جديدة لـ«${ev.title}»`} placeholder="كلمة جديدة" value={word} onChange={(e) => setWord(e.target.value)} />
            <button type="submit" className="btn btn-quiet" disabled={!word.trim()}>
              ضيف
            </button>
          </form>
          <div className="cel-sound">
            <label className="field">
              <span className="field-label">الصوت</span>
              <select aria-label={`صوت «${ev.title}»`} value={value.sound} onChange={(e) => onChange({ sound: e.target.value as CelebSound })}>
                {(Object.keys(SOUND_NAMES) as CelebSound[]).map((k) => (
                  <option key={k} value={k}>
                    {SOUND_NAMES[k]}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="icon-btn" aria-label={`اسمع صوت «${ev.title}»`} onClick={() => playSound(value.sound)} disabled={value.sound === 'none'}>
              ▶
            </button>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={onTry}>
              جرّب الاحتفال
            </button>
            {custom && (
              <button type="button" className="btn btn-quiet" onClick={() => onChange({ words: undefined })}>
                رجّع الكلمات الأصلية
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
