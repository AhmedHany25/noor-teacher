import { useData, useProfile } from '../../data/data'
import { freeTimeFriendlyText, freeTimeText, type DayPlan, type WorkDays } from '../../domain/freeTime'
import { WEEKDAY_NAMES, WEEK_ORDER, type Weekday } from '../../domain/schedule'
import { toArabicDigits } from '../../lib/format'
import { useSavedView } from '../../lib/savedView'
import { DEFAULT_WORK } from './scheduleSettings'

const GAPS = [30, 45, 60]

const MESSAGE_STYLES: { id: 'academy' | 'teacher'; label: string }[] = [
  { id: 'academy', label: 'للأكاديمية' },
  { id: 'teacher', label: 'لمعلمي' },
]

/** «ابعت مواعيدك الفاضية»: the week's free times, for an academy or for one's own teacher (commitments never named). */
export function FreeMessage({ plan }: { plan: DayPlan[] }) {
  const { notify } = useData()
  const [audience, setAudience] = useSavedView('noor-free-message', MESSAGE_STYLES)
  const text = audience === 'teacher' ? freeTimeFriendlyText(plan) : freeTimeText(plan)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      notify('اتنسخت مواعيدك الفاضية')
    } catch {
      notify('مقدرتش أنسخ. ابعتها بواتساب من الزرار التاني.')
    }
  }
  return (
    <section className="free-message" aria-label="رسالة مواعيدي الفاضية">
      <h2 className="lesson-sub">ابعت مواعيدك الفاضية</h2>
      <div className="segmented" role="group" aria-label="الرسالة لمين">
        {MESSAGE_STYLES.map((m) => (
          <button key={m.id} type="button" className={audience === m.id ? 'segment-btn is-on' : 'segment-btn'} aria-pressed={audience === m.id} onClick={() => setAudience(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="reminder-preview free-preview">{text.replace(/\*/g, '').replace(/(^|\n)_(.*)_(?=\n|$)/g, '$1$2')}</p>
      <div className="lesson-two">
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          نسخ الرسالة
        </button>
        <a className="btn btn-quiet btn-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          إرسال بواتساب
        </a>
      </div>
      <p className="lesson-hint">
        {audience === 'teacher' ? 'رسالة بسيطة بالأيام اللي فيها وقت فاضي بس، بالكلام العادي.' : 'كل أيام الأسبوع بالساعة، ومجموع الساعات.'} مفيش فيها تفاصيل التزاماتك.
      </p>
    </section>
  )
}

type DayOff = 'none' | 'job' | 'lessons' | 'both'

/** Working hours, the shortest free gap, and the weekly days off (from the job, from lessons, or both). */
export function WorkSettings() {
  const { repos } = useData()
  const { profile } = useProfile()
  const work = profile.workHours ?? DEFAULT_WORK
  const workDays = profile.workDays ?? {}
  const minGap = profile.minFreeGap ?? 30
  const jobDaysOff = profile.jobDaysOff ?? []

  const setWorkDay = (d: Weekday, v: WorkDays[Weekday] | 'same') => {
    const next: WorkDays = { ...workDays }
    if (v === 'same') delete next[d]
    else next[d] = v
    repos.profile.patch({ workDays: next })
  }
  function setDayOff(d: Weekday, v: DayOff) {
    const next: WorkDays = { ...workDays }
    if (v === 'lessons' || v === 'both') next[d] = null
    else if (next[d] === null) delete next[d]
    const job = jobDaysOff.filter((x) => x !== d)
    if (v === 'job' || v === 'both') job.push(d)
    repos.profile.patch({ workDays: next, jobDaysOff: job })
  }

  return (
    <section className="sched-settings" aria-label="ساعات الشغل والأجازات الثابتة">
      <h2 className="lesson-sub">ساعات الشغل والأجازات الثابتة</h2>
      <div className="form-row">
        <label className="field">
          <span>بداية الحصص</span>
          <input type="time" value={work.from} onChange={(e) => e.target.value && repos.profile.patch({ workHours: { ...work, from: e.target.value } })} />
        </label>
        <label className="field">
          <span>نهاية الحصص</span>
          <input type="time" value={work.to} onChange={(e) => e.target.value && repos.profile.patch({ workHours: { ...work, to: e.target.value } })} />
        </label>
        <label className="field">
          <span>أقل وقت يتحسب فاضي</span>
          <select value={minGap} onChange={(e) => repos.profile.patch({ minFreeGap: Number(e.target.value) })}>
            {GAPS.map((g) => (
              <option key={g} value={g}>
                {g === 60 ? 'ساعة' : `${toArabicDigits(g)} دقيقة`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="lesson-hint sched-notes">
        <li>أجازة من الشغل: التزامات «شغل» الأسبوعية مابتتحسبش اليوم ده ومابيجيش تذكيرها، ومعادها يبقى فاضي للحصص.</li>
        <li>أجازة من الحصص: مابيتعرضش وقت فاضي اليوم ده. الحصص اللي عليه بتفضل زي ما هي، انقلها أو الغيها بنفسك.</li>
      </ul>
      <ul className="workday-list">
        {WEEK_ORDER.map((d) => {
          const v = workDays[d]
          const lessonsOff = v === null
          const jobOff = jobDaysOff.includes(d)
          const dayOff: DayOff = lessonsOff ? (jobOff ? 'both' : 'lessons') : jobOff ? 'job' : 'none'
          const state = v ? 'custom' : 'same'
          return (
            <li key={d}>
              <b>{WEEKDAY_NAMES[d]}</b>
              <select aria-label={`أجازة ${WEEKDAY_NAMES[d]}`} value={dayOff} onChange={(e) => setDayOff(d, e.target.value as DayOff)}>
                <option value="none">مش أجازة</option>
                <option value="job">أجازة من الشغل بس</option>
                <option value="lessons">أجازة من الحصص بس</option>
                <option value="both">أجازة من الشغل والحصص</option>
              </select>
              {!lessonsOff && (
                <select aria-label={`ساعات ${WEEKDAY_NAMES[d]}`} value={state} onChange={(e) => setWorkDay(d, e.target.value === 'same' ? 'same' : { ...work })}>
                  <option value="same">ساعات الحصص: مثل باقي الأيام</option>
                  <option value="custom">ساعات الحصص: خاصة</option>
                </select>
              )}
              {state === 'custom' && v && (
                <span className="day-span">
                  <input type="time" aria-label={`من ${WEEKDAY_NAMES[d]}`} value={v.from} onChange={(e) => e.target.value && setWorkDay(d, { ...v, from: e.target.value })} />
                  <span aria-hidden="true">–</span>
                  <input type="time" aria-label={`إلى ${WEEKDAY_NAMES[d]}`} value={v.to} onChange={(e) => e.target.value && setWorkDay(d, { ...v, to: e.target.value })} />
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
