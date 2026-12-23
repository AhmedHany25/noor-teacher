import { PageHeader } from '../../components/PageHeader'
import { NewStudent } from './NewStudent'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useGoBack } from '../../lib/navigation'
import { Field } from '../../components/Field'
import { parseNumber } from '../../lib/format'
import { useAcademies, useData, useGroups, useStudents } from '../../data/data'
import { useReleaseTimes } from '../../data/useReleaseTimes'
import { useClock } from '../../lib/clock'
import { COUNTRIES } from '../../domain/countries'
import { OPEN_PAUSE, pauseTimes, resumeTimes } from '../../domain/studentExit'
import { addDays } from '../../domain/schedule'
import { longDate } from '../../lib/format'
import { PAY_MODE_LABELS, STATUS_LABELS, familyChanges, siblingsOf, validateStudent, type PayMode, type Student, type StudentErrors, type StudentInput, type StudentStatus } from '../../domain/student'

type Draft = {
  name: string
  guardianPhone: string
  meetingLink: string
  reminderTo: string
  timeZone: string
  academyId: string
  payMode: string
  rate: string
  opening: string
  level: string
  age: string
  notes: string
  status: StudentStatus
  /** Stopped: for a time not set, or until a day. */
  pauseKind: 'open' | 'until'
  pausedUntil: string
  /** Stopped for a time not set: free the weekly time for another student. */
  freeTime: boolean
}

function toDraft(s?: Student): Draft {
  return {
    name: s?.name ?? '',
    guardianPhone: s?.guardianPhone ?? '',
    meetingLink: s?.meetingLink ?? '',
    reminderTo: s?.reminderTo ?? '',
    timeZone: s?.timeZone ?? '',
    academyId: s?.academyId ?? '',
    payMode: s?.payMode ?? '',
    rate: s?.rate === undefined ? '' : String(s.rate),
    opening: s?.openingLessons ? String(s.openingLessons.count) : '',
    level: s?.level ?? '',
    age: s?.age === undefined ? '' : String(s.age),
    notes: s?.notes ?? '',
    status: s?.status ?? 'active',
    pauseKind: s?.pausedUntil ? 'until' : 'open',
    pausedUntil: s?.pausedUntil ?? '',
    freeTime: true,
  }
}

/** A whole positive number, or undefined. */
const count = (v: string) => (Math.floor(Number(v)) > 0 ? Math.floor(Number(v)) : undefined)

const opt = (v: string) => (v.trim() ? v.trim() : undefined)

function toInput(d: Draft): StudentInput {
  return {
    name: d.name.trim(),
    guardianPhone: opt(d.guardianPhone),
    meetingLink: opt(d.meetingLink),
    reminderTo: opt(d.reminderTo),
    timeZone: opt(d.timeZone),
    academyId: d.academyId || null,
    payMode: (d.payMode || undefined) as PayMode | undefined,
    rate: parseNumber(d.rate),
    level: opt(d.level),
    age: parseNumber(d.age),
    notes: opt(d.notes),
    status: d.status,
  }
}

/** Route: /students/new and /students/:id */
export function StudentFormScreen() {
  const { id } = useParams()
  const { items: students, loading } = useStudents()

  if (!id) return <NewStudent />
  if (loading) return null
  const student = students.find((s) => s.id === id)
  if (!student) {
    return (
      <section className="empty">
        <h2>الطالب غير موجود</h2>
        <p>
          ربما تم تعديل البيانات من جهاز آخر. <Link to="/students">ارجع لقائمة الطلاب</Link>.
        </p>
      </section>
    )
  }
  return <StudentForm key={student.id} student={student} />
}

function StudentForm({ student }: { student?: Student }) {
  const { repos, notify } = useData()
  const { items: academies } = useAcademies()
  const { items: groups } = useGroups()
  const { today } = useClock()
  const goBack = useGoBack(student ? `/students/${student.id}` : '/students')
  const release = useReleaseTimes()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() => toDraft(student))
  const [errors, setErrors] = useState<StudentErrors>({})
  const [pauseError, setPauseError] = useState('')
  const { items: everyone } = useStudents()
  const others = everyone.filter((x) => x.id !== student?.id && x.status !== 'left' && !x.deletedAt)
  // The saved siblings until the teacher changes them (the list may still be loading when the form opens).
  const [picked, setPicked] = useState<string[] | null>(null)
  const family = picked ?? (student ? siblingsOf(student, everyone).map((x) => x.id) : [])
  const toggleSibling = (id: string) => setPicked(family.includes(id) ? family.filter((x) => x !== id) : [...family, id])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const payers = academies.filter((a) => !a.archived || a.id === student?.academyId)
  // Optional details start folded unless the student already has some; errors inside force them open.
  const [moreOpen, setMoreOpen] = useState(() => !!(draft.payMode || draft.rate || draft.opening || draft.notes))
  const showMore = moreOpen || !!errors.rate

  /** Stopping or coming back: the stop's details on the student and what it does to the schedule. */
  function applyStatus(st: Student): string {
    const wasActive = st.status === 'active'
    if (draft.status === 'active') {
      if (!wasActive) {
        repos.students.patch(st.id, { pausedAt: undefined, pausedUntil: undefined })
        for (const c of resumeTimes(groups, st.id, today)) repos.groups.patch(c.id, c.patch)
      }
      return 'تم حفظ الطالب'
    }
    const pausedAt = wasActive ? today : (st.pausedAt ?? today)
    // Changing a stop starts from the schedule as it was.
    for (const c of resumeTimes(groups, st.id, today)) repos.groups.patch(c.id, c.patch)
    if (draft.pauseKind === 'until') {
      repos.students.patch(st.id, { pausedAt, pausedUntil: draft.pausedUntil })
      for (const c of pauseTimes(groups, st.id, today, draft.pausedUntil)) repos.groups.patch(c.id, c.patch)
      return `تم حفظ الطالب. حصصه هترجع في الجدول يوم ${longDate(draft.pausedUntil)}`
    }
    repos.students.patch(st.id, { pausedAt, pausedUntil: undefined })
    if (draft.freeTime) return release([st.id]) ? 'تم حفظ الطالب، ومعاده بقى فاضي' : 'تم حفظ الطالب'
    for (const c of pauseTimes(groups, st.id, today, OPEN_PAUSE)) repos.groups.patch(c.id, c.patch)
    return 'تم حفظ الطالب، ومعاده محجوز له'
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const input = toInput(draft)
    if (draft.status !== 'active' && draft.pauseKind === 'until' && !(draft.pausedUntil > today)) {
      setErrors({})
      setPauseError('اختار يوم رجوعه، بعد النهارده.')
      return
    }
    setPauseError('')
    const found = validateStudent(input)
    setErrors(found)
    if (Object.keys(found).length) return
    if (student) {
      repos.students.update(student.id, input)
      const n = count(draft.opening)
      if (n !== student.openingLessons?.count) {
        const duration = groups.find((g) => !g.archived && g.studentIds.includes(student.id))?.durationMin ?? 30
        repos.students.patch(student.id, {
          openingLessons: n ? { count: n, date: student.openingLessons?.date ?? today, minutes: n * duration } : undefined,
        })
      }
      if (picked) for (const c of familyChanges(student, picked, everyone, crypto.randomUUID())) repos.students.patch(c.id, { familyId: c.familyId })
      notify(applyStatus(student))
    } else {
      repos.students.create(input)
      notify('تم حفظ الطالب')
    }
    goBack()
  }

  function remove() {
    if (!student) return
    const ask = `حذف ${student.name}؟\n\nهيختفي من كل القوايم، ومعاده يفضى، ورقم ولي الأمر والملاحظات اللي في بياناته هيتمسحوا. مش هتقدر ترجّعه.\n\nحصصه اللي فاتت هتفضل محسوبة في المستحقات والتقارير.`
    if (!window.confirm(ask)) return
    release([student.id])
    repos.students.patch(student.id, {
      deletedAt: Date.now(),
      status: 'left',
      guardianPhone: undefined,
      meetingLink: undefined,
      reminderTo: undefined,
      notes: undefined,
      age: undefined,
      level: undefined,
    })
    notify(`اتحذف ${student.name} ومعاده بقى فاضي`)
    navigate('/students', { replace: true })
  }

  return (
    <form className="form" onSubmit={save} noValidate>
      <PageHeader title={student ? student.name : 'طالب جديد'} />

      <Field id="name" label="الاسم" error={errors.name}>
        <input id="name" value={draft.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" />
      </Field>

      <Field id="phone" label="واتساب ولي الأمر" error={errors.guardianPhone} hint="بالصيغة المحلية أو الدولية">
        <input id="phone" type="tel" dir="ltr" inputMode="tel" value={draft.guardianPhone} onChange={(e) => set('guardianPhone', e.target.value)} placeholder="01012345678" />
      </Field>

      <Field id="meetingLink" label="رابط الحلقة" error={errors.meetingLink} hint="رابط زوم أو ميت. هيظهر زرار يفتحه على طول جنب الحصة.">
        <input
          id="meetingLink"
          type="url"
          dir="ltr"
          inputMode="url"
          value={draft.meetingLink}
          onChange={(e) => set('meetingLink', e.target.value)}
          placeholder="https://meet.google.com/abc-defg-hij"
          autoComplete="off"
        />
      </Field>

      <Field id="reminderTo" label="تذكير الحلقة يتبعت على" error={errors.reminderTo} hint="رقم واتساب، أو لينك جروب الطالب على واتساب. لو سيبته فاضي هيتبعت على رقم ولي الأمر.">
        <input
          id="reminderTo"
          dir="ltr"
          value={draft.reminderTo}
          onChange={(e) => set('reminderTo', e.target.value)}
          placeholder="https://chat.whatsapp.com/…"
          autoComplete="off"
        />
      </Field>

      <div className="form-row">
        <Field id="country" label="البلد">
          <select id="country" value={draft.timeZone} onChange={(e) => set('timeZone', e.target.value)}>
            <option value="">نفس بلدي</option>
            {COUNTRIES.map((c) => (
              <option key={c.timeZone} value={c.timeZone}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <Field id="payer" label="جهة الدفع" hint={<Link to="/academies/new">إضافة أكاديمية</Link>}>
          <select id="payer" value={draft.academyId} onChange={(e) => set('academyId', e.target.value)}>
            <option value="">خصوصي</option>
            {payers.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <fieldset className="field">
        <legend>الحالة</legend>
        <div className="segmented">
          {(['active', 'paused'] as StudentStatus[]).map((s) => (
            <label key={s} className="segment">
              <input type="radio" name="status" checked={s === 'active' ? draft.status === 'active' : draft.status !== 'active'} onChange={() => set('status', s === 'active' || draft.status === 'active' ? s : draft.status)} />
              <span>{STATUS_LABELS[s]}</span>
            </label>
          ))}
        </div>
        {student && draft.status !== 'active' && (
          <div className="pause-box">
            <div className="segmented" role="group" aria-label="مدة الوقف">
              {(
                [
                  ['open', 'لفترة غير محددة'],
                  ['until', 'لفترة محددة'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="segment">
                  <input type="radio" name="pause-kind" checked={draft.pauseKind === k} onChange={() => set('pauseKind', k)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {draft.pauseKind === 'until' ? (
              <>
                <Field id="paused-until" label="راجع يوم" error={pauseError || undefined}>
                  <input id="paused-until" type="date" min={addDays(today, 1)} value={draft.pausedUntil} onChange={(e) => set('pausedUntil', e.target.value)} />
                </Field>
                <p className="field-hint">حصصه لحد اليوم ده مش هتظهر في الجدول ومش هتتحسب، ومعاده بيفضل محجوز له. يوم رجوعه «اليوم» هيفكّرك ترجّعه نشط.</p>
              </>
            ) : (
              <>
                <label className="check-row">
                  <input type="checkbox" checked={draft.freeTime} onChange={(e) => set('freeTime', e.target.checked)} />
                  <span>فضّي معاده من الجدول</span>
                </label>
                <p className="field-hint">
                  {draft.freeTime ? 'معاده هيتشال من جدولك وتقدر تحط مكانه طالب تاني.' : 'معاده هيفضل محجوز له، وحصصه مش هتظهر لحد ما ترجّعه نشط.'} حصصه اللي فاتت بتفضل محسوبة.
                </p>
              </>
            )}
            {student.pausedAt && student.status !== 'active' && <p className="field-hint">واقف من {longDate(student.pausedAt)}.</p>}
          </div>
        )}
      </fieldset>

      {student && others.length > 0 && (
        <fieldset className="field">
          <legend>إخواته</legend>
          <p className="field-hint">لو أخ دخل مكان أخوه في حصة، تبدّلهم من الحصة نفسها بدوسة.</p>
          <div className="chip-row">
            {others.map((x) => (
              <button key={x.id} type="button" className="chip" aria-pressed={family.includes(x.id)} onClick={() => toggleSibling(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <details className="more" open={showMore} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
        <summary>تفاصيل إضافية</summary>
        <div className="more-body">
          <fieldset className="field form-group">
            <legend>الحساب الخاص بالطالب</legend>
            <p className="field-hint">اتركه فارغًا ليُحسب بسعر جهة الدفع.</p>
            <div className="form-row">
              <Field id="payMode" label="طريقة الحساب">
                <select id="payMode" value={draft.payMode} onChange={(e) => set('payMode', e.target.value)}>
                  <option value="">مثل جهة الدفع</option>
                  {(Object.keys(PAY_MODE_LABELS) as PayMode[]).map((m) => (
                    <option key={m} value={m}>
                      {PAY_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="rate" label="السعر" error={errors.rate}>
                <input id="rate" inputMode="decimal" value={draft.rate} onChange={(e) => set('rate', e.target.value)} />
              </Field>
            </div>
            {student && (
              <Field id="opening" label="حصص قبل التطبيق في الدفعة الحالية" hint="بتتحسب مع حصص الطالب اللي لسه ماتدفعتش.">
                <input id="opening" type="number" inputMode="numeric" min={0} value={draft.opening} onChange={(e) => set('opening', e.target.value)} />
              </Field>
            )}
          </fieldset>

          <Field id="notes" label="ملاحظات">
            <textarea id="notes" rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
      </details>

      {student && (
        <p className="form-link">
          <Link to={`/groups/new?student=${student.id}`}>عمل حلقة لهذا الطالب</Link>
        </p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          حفظ
        </button>
        <button type="button" className="btn btn-quiet" onClick={goBack}>
          إلغاء
        </button>
        {student && (
          <button type="button" className="btn btn-quiet btn-danger-text" onClick={remove}>
            حذف الطالب
          </button>
        )}
      </div>
    </form>
  )
}
