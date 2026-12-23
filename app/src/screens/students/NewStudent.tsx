import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useAcademies, useCommitments, useData, useGroups, useProfile, useStudents } from '../../data/data'
import { withJobDaysOff } from '../../domain/commitment'
import { COUNTRIES, DEFAULT_TIME_ZONE, countryFromPhone } from '../../domain/countries'
import { clashesWith, hhmm, intervalText, minutesOfTime, weekSchedule } from '../../domain/freeTime'
import { WEEKDAY_NAMES, WEEK_ORDER, groupTitle, scheduleText, studentLocalTime, time12, type Slot, type Weekday } from '../../domain/schedule'
import { PAY_MODE_LABELS, meetingUrl, validateStudent, whatsappNumber, type PayMode, type StudentErrors, type StudentInput } from '../../domain/student'
import { useClock } from '../../lib/clock'
import { longDate, parseNumber, toArabicDigits } from '../../lib/format'
import { useGoBack } from '../../lib/navigation'
import { firstLesson, welcomeText, type Saved } from '../../domain/welcome'
import { DEFAULT_WORK } from '../schedule/scheduleSettings'

const DURATIONS = [30, 45, 60]
const SHORT: Record<Weekday, string> = { 6: 'سبت', 0: 'أحد', 1: 'اثنين', 2: 'ثلاث', 3: 'أربع', 4: 'خميس', 5: 'جمعة' }

/** Route: /students/new — one screen: who, who pays, when; then the welcome message and what comes next. */
export function NewStudent() {
  const { repos, notify } = useData()
  const { items: academies } = useAcademies()
  const { items: groups } = useGroups()
  const { items: students } = useStudents()
  const { items: commitments } = useCommitments()
  const { profile } = useProfile()
  const { today, nowTime } = useClock()
  const goBack = useGoBack('/students')

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  // Until the teacher picks: «أكاديمية» when every student so far is with an academy.
  const [pickedPayer, setPayer] = useState<'private' | 'academy' | null>(null)
  const payer = pickedPayer ?? (academies.some((a) => !a.archived) && !students.some((s) => !s.academyId && !s.deletedAt) ? 'academy' : 'private')
  const [academyId, setAcademyId] = useState('')
  const [payMode, setPayMode] = useState<PayMode | ''>('')
  const [rate, setRate] = useState('')
  const [days, setDays] = useState<Weekday[]>([])
  const [durationMin, setDurationMin] = useState(groups.at(-1)?.durationMin ?? 30)
  const [same, setSame] = useState(true)
  const [time, setTime] = useState('16:00')
  const [times, setTimes] = useState<Partial<Record<Weekday, string>>>({})
  const [startDate, setStartDate] = useState(today)
  const [joinGroup, setJoinGroup] = useState('')
  const [link, setLink] = useState('')
  const [reminderTo, setReminderTo] = useState('')
  const [timeZone, setTimeZone] = useState('')
  const [age, setAge] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<StudentErrors & { academy?: string }>({})
  const [saved, setSaved] = useState<Saved | null>(null)
  const [welcome, setWelcome] = useState(false)

  const work = profile.workHours ?? DEFAULT_WORK
  const plan = useMemo(() => weekSchedule({ groups, commitments: withJobDaysOff(commitments, profile.jobDaysOff), today, work, workDays: profile.workDays }), [groups, commitments, profile, today, work])
  const options = useMemo(() => {
    const out: string[] = []
    for (let m = minutesOfTime(work.from); m <= minutesOfTime(work.to) - 15; m += 15) out.push(hhmm(m))
    return out
  }, [work])
  const timeOf = (d: Weekday) => (same ? time : (times[d] ?? time))
  const academy = academies.find((a) => a.id === academyId)
  const phoneCountry = countryFromPhone(phone)
  const tz = timeZone || phoneCountry?.timeZone || ''
  const groupChoices = groups.filter((g) => !g.archived && !g.trial && (!g.endDate || g.endDate > today))

  /** For a chosen day: free, or what it clashes with and the free times that fit near it. */
  const dayNote = (d: Weekday) => {
    const from = minutesOfTime(timeOf(d))
    const clash = clashesWith(plan, d, { from, to: from + durationMin })[0]
    if (!clash) return { ok: true, text: 'فاضي' }
    const what = clash.type === 'commitment' ? clash.name : `حصة ${groupTitle(groups.find((g) => g.id === clash.groupId)!, students)}`
    const near = (plan.find((p) => p.weekday === d)?.free ?? [])
      .filter((f) => f.to - f.from >= durationMin)
      .sort((a, b) => Math.abs(a.from - from) - Math.abs(b.from - from))
      .slice(0, 2)
      .map(intervalText)
    return { ok: false, text: `فيه ${what} (${intervalText(clash)})${near.length ? `. فاضي: ${near.join('، ')}` : ''}` }
  }

  function toggleDay(d: Weekday) {
    setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b))))
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const input: StudentInput = {
      name: name.trim(),
      guardianPhone: phone.trim() || undefined,
      meetingLink: link.trim() || undefined,
      reminderTo: reminderTo.trim() || undefined,
      timeZone: tz || undefined,
      academyId: payer === 'academy' ? academyId || null : null,
      payMode: payMode || undefined,
      rate: parseNumber(rate),
      age: parseNumber(age),
      notes: notes.trim() || undefined,
      status: 'active',
    }
    const found: StudentErrors & { academy?: string } = validateStudent(input)
    if (payer === 'academy' && !academyId) found.academy = academies.length ? 'اختار الأكاديمية.' : 'ضيف الأكاديمية الأول من «الحساب».'
    setErrors(found)
    if (Object.keys(found).length) return
    const id = repos.students.create(input)
    let slots: Slot[] = []
    const join = groupChoices.find((g) => g.id === joinGroup)
    if (join) {
      repos.groups.patch(join.id, { studentIds: [...join.studentIds, id] })
      slots = join.slots
    } else if (days.length) {
      slots = days.map((d) => ({ weekday: d, time: timeOf(d) }))
      repos.groups.create({ studentIds: [id], startDate, slots, durationMin, pausedMonths: [], exceptions: {}, archived: false })
    }
    notify(`اتضاف ${input.name}`)
    setSaved({
      id,
      name: input.name,
      phone: input.guardianPhone ? whatsappNumber(input.guardianPhone, input.timeZone, DEFAULT_TIME_ZONE) : null,
      first: slots.length ? (startDate > today ? firstLesson(slots, startDate) : firstLesson(slots, today, nowTime)) : undefined,
      slots,
      tz: input.timeZone,
      link: meetingUrl(input.meetingLink) ?? undefined,
    })
  }

  function resetAll() {
    setSaved(null)
    setWelcome(false)
    setName('')
    setPhone('')
    setRate('')
    setDays([])
    setTimes({})
    setJoinGroup('')
    setLink('')
    setReminderTo('')
    setTimeZone('')
    setAge('')
    setNotes('')
    setErrors({})
  }

  if (saved) {
    const text = welcomeText(saved, DEFAULT_TIME_ZONE)
    return (
      <>
        <PageHeader title="طالب جديد" />
        <section className="card add-done" aria-label={`اتضاف ${saved.name}`}>
          <span className="add-done-mark" aria-hidden="true">
            ✓
          </span>
          <h2>اتضاف {saved.name}</h2>
          <p>{saved.first ? `أول حصة ${longDate(saved.first.date)}، ${time12(saved.first.time)}` : 'من غير مواعيد لسه. حددها من صفحته أو من الجدول.'}</p>
        </section>
        <div className="add-next">
          <button type="button" className="card add-step" onClick={() => setWelcome(true)}>
            <b>رسالة ترحيب لولي الأمر</b>
            <small>{saved.tz && saved.tz !== DEFAULT_TIME_ZONE ? 'المواعيد بتوقيتهم' : 'المواعيد وأول حصة'}</small>
          </button>
          <Link className="card add-step" to={`/students/${saved.id}?tab=progress`}>
            <b>حافظ إيه قبل كده؟</b>
            <small>علّم على السور عشان الخريطة والاقتراحات</small>
          </Link>
          <Link className="card add-step" to={`/students/${saved.id}`}>
            <b>المطلوب لأول حصة</b>
            <small>اكتبه من الحصة الجاية في صفحته</small>
          </Link>
        </div>
        <div className="form-actions">
          <Link className="btn btn-primary" to={`/students/${saved.id}`}>
            افتح صفحته
          </Link>
          <button type="button" className="btn btn-quiet" onClick={resetAll}>
            ضيف طالب تاني
          </button>
        </div>

        {welcome && (
          <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setWelcome(false)}>
            <div className="sheet-body lesson-sheet" role="dialog" aria-label="رسالة الترحيب">
              <h2 className="lesson-sub">رسالة ترحيب لولي أمر {saved.name}</h2>
              <pre className="msg-preview">{text}</pre>
              <div className="form-actions">
                <a className="btn btn-primary" href={`https://wa.me/${saved.phone ?? ''}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
                  ابعتها على واتساب
                </a>
                <button type="button" className="btn btn-quiet" onClick={() => setWelcome(false)}>
                  قفل
                </button>
              </div>
              {!saved.phone && <p className="field-hint">مفيش رقم لولي الأمر، فواتساب هيسألك تبعتها لمين.</p>}
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <form className="form add-form" onSubmit={save} noValidate>
      <PageHeader title="طالب جديد" />

      <Field id="name" label="الاسم" error={errors.name}>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="اسم الطالب" />
      </Field>

      <Field
        id="phone"
        label="واتساب ولي الأمر"
        error={errors.guardianPhone}
        hint={phoneCountry ? `رقم من ${phoneCountry.name}: المواعيد في رسايله هتتكتب بتوقيتهم.` : 'لو برة مصر اكتبه بكود البلد، زي ‎+966…'}
      >
        <input id="phone" type="tel" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01012345678" />
      </Field>

      <fieldset className="field">
        <legend>الجهة</legend>
        <div className="segmented">
          <label className="segment">
            <input type="radio" name="payer" checked={payer === 'private'} onChange={() => setPayer('private')} />
            <span>خصوصي</span>
          </label>
          <label className="segment">
            <input type="radio" name="payer" checked={payer === 'academy'} onChange={() => setPayer('academy')} />
            <span>أكاديمية</span>
          </label>
        </div>
        {payer === 'academy' && (
          <>
            <select aria-label="جهة الدفع" value={academyId} onChange={(e) => setAcademyId(e.target.value)}>
              <option value="">اختار الأكاديمية</option>
              {academies
                .filter((a) => !a.archived)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
            {errors.academy && <p className="field-error">{errors.academy}</p>}
          </>
        )}
      </fieldset>

      <fieldset className="field">
        <legend>الحساب</legend>
        <div className="segmented">
          {(Object.keys(PAY_MODE_LABELS) as PayMode[]).map((m) => {
            const on = payMode ? payMode === m : payer === 'academy' && academy ? academy.payMode === m : m === 'month'
            return (
              <label key={m} className="segment">
                <input type="radio" name="payMode" checked={on} onChange={() => setPayMode(m)} />
                <span>{PAY_MODE_LABELS[m]}</span>
              </label>
            )
          })}
        </div>
        <input
          aria-label="السعر"
          inputMode="decimal"
          value={rate}
          onChange={(e) => {
            setRate(e.target.value)
            if (!payMode) setPayMode(payer === 'academy' && academy ? academy.payMode : 'month')
          }}
          placeholder={payer === 'academy' && academy ? `زي الأكاديمية: ${toArabicDigits(academy.rate)} ${academy.currency}` : 'السعر بالجنيه، مثلًا ٢٥٠'}
        />
        {errors.rate && <p className="field-error">{errors.rate}</p>}
      </fieldset>

      <fieldset className="field">
        <legend>المواعيد</legend>
        {joinGroup ? (
          <p className="field-hint">
            هينضم لحلقة {groupTitle(groupChoices.find((g) => g.id === joinGroup)!, students)}: {scheduleText(groupChoices.find((g) => g.id === joinGroup)!.slots)}.{' '}
            <button type="button" className="link-btn" onClick={() => setJoinGroup('')}>
              مواعيد لوحده
            </button>
          </p>
        ) : (
          <>
            <div className="add-days" role="group" aria-label="أيام الحصص">
              {WEEK_ORDER.map((d) => (
                <button key={d} type="button" className="chip" aria-pressed={days.includes(d)} aria-label={WEEKDAY_NAMES[d]} onClick={() => toggleDay(d)}>
                  {SHORT[d]}
                </button>
              ))}
            </div>
            {days.length === 0 ? (
              <p className="field-hint">اختار أيام حصصه. لو لسه مش متفقين، احفظه من غير مواعيد وحددها بعدين.</p>
            ) : (
              <>
                <div className="add-row">
                  <span>المدة</span>
                  <div className="chip-row" role="group" aria-label="مدة الحصة">
                    {DURATIONS.map((m) => (
                      <button key={m} type="button" className="chip" aria-pressed={durationMin === m} onClick={() => setDurationMin(m)}>
                        {m === 60 ? 'ساعة' : `${toArabicDigits(m)} دقيقة`}
                      </button>
                    ))}
                  </div>
                </div>
                {days.length > 1 && (
                  <label className="add-row add-switch">
                    <span>نفس الساعة كل الأيام</span>
                    <input type="checkbox" role="switch" checked={same} onChange={(e) => setSame(e.target.checked)} />
                  </label>
                )}
                {same && (
                  <label className="add-row">
                    <span>الساعة</span>
                    <TimeSelect label="الساعة" value={time} options={options} onChange={setTime} />
                  </label>
                )}
                <ul className="card add-slots" aria-label="المواعيد">
                  {days.map((d) => {
                    const note = dayNote(d)
                    return (
                      <li key={d} className={note.ok ? '' : 'is-clash'}>
                        <b>{WEEKDAY_NAMES[d]}</b>
                        {same ? <span>{time12(timeOf(d))}</span> : <TimeSelect label={`ساعة ${WEEKDAY_NAMES[d]}`} value={timeOf(d)} options={options} onChange={(t) => setTimes((x) => ({ ...x, [d]: t }))} />}
                        <small role={note.ok ? undefined : 'alert'}>{note.text}</small>
                        {tz && tz !== DEFAULT_TIME_ZONE && <small>عندهم {time12(studentLocalTime(startDate, timeOf(d), DEFAULT_TIME_ZONE, tz))}</small>}
                      </li>
                    )
                  })}
                </ul>
                <label className="add-row">
                  <span>تبدأ من</span>
                  <input type="date" aria-label="تبدأ من" value={startDate} onChange={(e) => setStartDate(e.target.value || today)} />
                </label>
              </>
            )}
          </>
        )}
      </fieldset>

      <details className="more">
        <summary>
          تفاصيل تانية <small>رابط الحلقة، التذكير، البلد، ملاحظات</small>
        </summary>
        <div className="more-body">
          <Field id="meetingLink" label="رابط الحلقة" error={errors.meetingLink} hint="رابط زوم أو ميت.">
            <input id="meetingLink" type="url" dir="ltr" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://zoom.us/j/…" autoComplete="off" />
          </Field>
          <Field id="reminderTo" label="تذكير الحلقة يتبعت على" error={errors.reminderTo} hint="لو سيبته فاضي هيتبعت على رقم ولي الأمر.">
            <input id="reminderTo" dir="ltr" value={reminderTo} onChange={(e) => setReminderTo(e.target.value)} placeholder="https://chat.whatsapp.com/…" autoComplete="off" />
          </Field>
          <Field id="country" label="البلد">
            <select id="country" value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
              <option value="">{phoneCountry ? `${phoneCountry.name} (من الرقم)` : 'نفس بلدي'}</option>
              {COUNTRIES.map((c) => (
                <option key={c.timeZone} value={c.timeZone}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          {groupChoices.length > 0 && (
            <Field id="join" label="ينضم لحلقة موجودة" hint="بدل مواعيد لوحده، لو هيحضر مع طالب تاني.">
              <select id="join" value={joinGroup} onChange={(e) => setJoinGroup(e.target.value)}>
                <option value="">لأ، مواعيد لوحده</option>
                {groupChoices.map((g) => (
                  <option key={g.id} value={g.id}>
                    {groupTitle(g, students)}: {scheduleText(g.slots)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id="age" label="السن" error={errors.age}>
            <input id="age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
          </Field>
          <Field id="notes" label="ملاحظات">
            <textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </details>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          احفظ
        </button>
        <button type="button" className="btn btn-quiet" onClick={goBack}>
          إلغاء
        </button>
      </div>
    </form>
  )
}

function TimeSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (t: string) => void }) {
  const list = options.includes(value) ? options : [...options, value].sort()
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((t) => (
        <option key={t} value={t}>
          {time12(t)}
        </option>
      ))}
    </select>
  )
}
