import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useGoBack } from '../../lib/navigation'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useCommitments, useData, useGroups, useProfile, useStudents } from '../../data/data'
import {
  COMMITMENT_KINDS,
  validateCommitment,
  withJobDaysOff,
  type Commitment,
  type CommitmentErrors,
  type CommitmentInput,
  type CommitmentKind,
  type Span,
} from '../../domain/commitment'
import { clashesWith, intervalText, minutesOfTime, weekSchedule, type WeekItem } from '../../domain/freeTime'
import { WEEKDAY_NAMES, WEEK_ORDER, groupTitle, type Weekday } from '../../domain/schedule'
import { useClock } from '../../lib/clock'
import { DEFAULT_WORK } from './scheduleSettings'

const REMIND = [0, 15, 30, 60, 120]

const plusHour = (t: string) => {
  const m = Math.min(23 * 60 + 59, minutesOfTime(t) + 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Route: /commitments/new (optionally ?day=1&from=17:00) and /commitments/:id */
export function CommitmentFormScreen() {
  const { id } = useParams()
  const { items, loading } = useCommitments()
  if (loading) return null
  if (!id) return <CommitmentForm key="new" />
  const c = items.find((x) => x.id === id)
  if (!c) {
    return (
      <section className="empty card">
        <p>
          الالتزام ده مش موجود. <Link to="/schedule">ارجع لجدولي</Link>
        </p>
      </section>
    )
  }
  return <CommitmentForm key={c.id} commitment={c} />
}

function CommitmentForm({ commitment }: { commitment?: Commitment }) {
  const { repos, notify } = useData()
  const goBack = useGoBack('/schedule')
  const [params] = useSearchParams()
  const { today } = useClock()
  const { items: groups } = useGroups()
  const { items: students } = useStudents()
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()

  const preDay = params.get('day')
  const preFrom = params.get('from') ?? '17:00'
  const [name, setName] = useState(commitment?.name ?? '')
  const [kind, setKind] = useState<CommitmentKind>(commitment?.kind ?? 'sheikh')
  const [once, setOnce] = useState(!!commitment?.once || params.get('once') === '1')
  const [days, setDays] = useState<Partial<Record<Weekday, Span>>>(() => {
    if (commitment) return Object.fromEntries(commitment.slots.map((s) => [s.weekday, { from: s.from, to: s.to }]))
    return preDay !== null ? { [Number(preDay)]: { from: preFrom, to: plusHour(preFrom) } } : {}
  })
  const [date, setDate] = useState(commitment?.once?.date ?? params.get('date') ?? today)
  const [span, setSpan] = useState<Span>(commitment?.once ? { from: commitment.once.from, to: commitment.once.to } : { from: preFrom, to: plusHour(preFrom) })
  const [remind, setRemind] = useState(commitment?.remindMinutes ?? 30)
  const [place, setPlace] = useState(commitment?.place ?? '')
  const [endDate, setEndDate] = useState(commitment?.endDate ?? '')
  const [errors, setErrors] = useState<CommitmentErrors>({})

  const lastSpan = (): Span => Object.values(days).at(-1) ?? { from: preFrom, to: plusHour(preFrom) }
  function toggleDay(d: Weekday) {
    setDays((x) => {
      const next = { ...x }
      if (next[d]) delete next[d]
      else next[d] = lastSpan()
      return next
    })
  }

  const input: CommitmentInput = {
    name: name.trim(),
    kind,
    slots: once ? [] : (Object.entries(days) as [string, Span][]).map(([d, s]) => ({ weekday: Number(d) as Weekday, ...s })),
    ...(once ? { once: { date, ...span } } : {}),
    ...(!once && endDate ? { endDate } : {}),
    ...(place.trim() ? { place: place.trim() } : {}),
    ...(remind ? { remindMinutes: remind } : {}),
    archived: commitment?.archived ?? false,
  }

  // What the new times would clash with.
  const plan = weekSchedule({ groups, commitments: withJobDaysOff(commitments, profile.jobDaysOff), today, work: profile.workHours ?? DEFAULT_WORK })
  const clashes: { day: Weekday; item: WeekItem }[] = once
    ? []
    : input.slots.flatMap((s) =>
        clashesWith(plan, s.weekday, { from: minutesOfTime(s.from), to: minutesOfTime(s.to) }, { commitmentId: commitment?.id }).map((item) => ({ day: s.weekday, item })),
      )
  const itemName = (x: WeekItem) =>
    x.type === 'lesson'
      ? `حصة ${groupTitle(
          groups.find((g) => g.id === x.groupId)!,
          students,
        )}`
      : x.name

  function save(e: FormEvent) {
    e.preventDefault()
    const found = validateCommitment(input)
    setErrors(found)
    if (Object.keys(found).length) return
    // Clear fields that no longer apply when editing.
    const full = { ...input, once: input.once, endDate: input.endDate, place: input.place, remindMinutes: input.remindMinutes }
    if (commitment) repos.commitments.update(commitment.id, full)
    else repos.commitments.create(input)
    notify('اتحفظ الالتزام')
    goBack()
  }

  function remove() {
    if (!commitment || !window.confirm(`حذف «${commitment.name}»؟`)) return
    repos.commitments.remove(commitment.id)
    notify('اتحذف الالتزام')
    goBack()
  }

  return (
    <form className="form" onSubmit={save} noValidate>
      <PageHeader title={commitment ? commitment.name : 'التزام جديد'} subtitle="تسميع، شغل، دراسة… أي حاجة بتاخد من وقتك" />

      <Field id="cname" label="الاسم" error={errors.name}>
        <input id="cname" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثل: تسميع على الشيخ محمد" autoComplete="off" />
      </Field>

      <fieldset className="field">
        <legend>النوع</legend>
        <div className="kind-chips">
          {(Object.keys(COMMITMENT_KINDS) as CommitmentKind[]).map((k) => (
            <button key={k} type="button" className={`kind-chip ck-${k}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              <span aria-hidden="true">{COMMITMENT_KINDS[k].icon}</span> {COMMITMENT_KINDS[k].label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="segmented" role="group" aria-label="بيتكرر؟">
        <button type="button" className={once ? 'segment-btn' : 'segment-btn is-on'} onClick={() => setOnce(false)}>
          كل أسبوع
        </button>
        <button type="button" className={once ? 'segment-btn is-on' : 'segment-btn'} onClick={() => setOnce(true)}>
          مرة واحدة
        </button>
      </div>

      {once ? (
        <fieldset className={errors.once ? 'field has-error' : 'field'}>
          <legend>اليوم والوقت</legend>
          <div className="form-row">
            <input type="date" aria-label="اليوم" value={date} onChange={(e) => setDate(e.target.value)} />
            <input type="time" aria-label="من" value={span.from} onChange={(e) => setSpan({ ...span, from: e.target.value })} />
            <input type="time" aria-label="إلى" value={span.to} onChange={(e) => setSpan({ ...span, to: e.target.value })} />
          </div>
          {errors.once && <p className="field-error">{errors.once}</p>}
        </fieldset>
      ) : (
        <fieldset className={errors.slots ? 'field has-error' : 'field'}>
          <legend>الأيام ووقت كل يوم</legend>
          <div className="days">
            {WEEK_ORDER.map((d) => {
              const s = days[d]
              return (
                <div key={d} className={s ? 'day is-on' : 'day'}>
                  <label className="day-toggle">
                    <input type="checkbox" checked={!!s} onChange={() => toggleDay(d)} />
                    <span>{WEEKDAY_NAMES[d]}</span>
                  </label>
                  {s && (
                    <span className="day-span">
                      <input type="time" aria-label={`من ${WEEKDAY_NAMES[d]}`} value={s.from} onChange={(e) => setDays((x) => ({ ...x, [d]: { ...s, from: e.target.value } }))} />
                      <span aria-hidden="true">–</span>
                      <input type="time" aria-label={`إلى ${WEEKDAY_NAMES[d]}`} value={s.to} onChange={(e) => setDays((x) => ({ ...x, [d]: { ...s, to: e.target.value } }))} />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          {errors.slots && <p className="field-error">{errors.slots}</p>}
        </fieldset>
      )}

      {clashes.length > 0 && (
        <div className="clash-note" role="alert">
          <b>⚠️ في تعارض:</b>
          <ul>
            {clashes.map((c, i) => (
              <li key={i}>
                {WEEKDAY_NAMES[c.day]}: {itemName(c.item)} ({intervalText(c.item)})
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="form-row">
        <Field id="cremind" label="التذكير">
          <select id="cremind" value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
            {REMIND.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? 'من غير تذكير' : m === 60 ? 'قبلها بساعة' : m === 120 ? 'قبلها بساعتين' : `قبلها بـ ${m === 15 ? '١٥' : '٣٠'} دقيقة`}
              </option>
            ))}
          </select>
        </Field>
        <Field id="cplace" label="المكان أو ملاحظة (اختياري)">
          <input id="cplace" value={place} onChange={(e) => setPlace(e.target.value)} />
        </Field>
      </div>
      {!once && (
        <Field id="cend" label="لحد تاريخ (اختياري)" hint="سيبه فاضي لو مستمر.">
          <input id="cend" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          حفظ
        </button>
        <button type="button" className="btn btn-quiet" onClick={goBack}>
          إلغاء
        </button>
        {commitment && (
          <button type="button" className="btn btn-quiet btn-danger-text" onClick={remove}>
            حذف
          </button>
        )}
      </div>
    </form>
  )
}
