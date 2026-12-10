import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Field } from '../../components/Field'
import { PageHeader } from '../../components/PageHeader'
import { useAllStudents, useCommitments, useData, useGroups, useProfile, useSessions } from '../../data/data'
import { moveLesson } from '../../domain/attendance'
import { withJobDaysOff } from '../../domain/commitment'
import { changeSlot, clashesAt, weeklyClashes, type Clash } from '../../domain/reschedule'
import { WEEKDAY_NAMES, WEEK_ORDER, addDays, groupTitle, occurrencesOn, time12, type Group, type Weekday } from '../../domain/schedule'
import { groupEnded } from '../../domain/studentExit'
import { useClock } from '../../lib/clock'
import { longDate } from '../../lib/format'
import { useGoBack } from '../../lib/navigation'

type Mode = 'move' | 'change'

/** Route: /reschedule — move one lesson to another time, or change a student's weekly time from a date on. */
export function RescheduleScreen() {
  const [params, setParams] = useSearchParams()
  const mode: Mode = params.get('mode') === 'change' ? 'change' : 'move'
  const { today } = useClock()
  const { items: groups, loading } = useGroups()
  const { items: students, loading: l2 } = useAllStudents()
  const active = groups
    .filter((g) => !g.trial && !g.archived && !groupEnded(g, today) && g.slots.length)
    .map((g) => ({ g, title: groupTitle(g, students) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'ar'))
  const [groupId, setGroupId] = useState(params.get('group') ?? '')
  const group = active.find((x) => x.g.id === groupId)?.g

  return (
    <div className="form">
      <PageHeader
        title={mode === 'move' ? 'نقل حصة لموعد تاني' : 'تغيير موعد طالب'}
        subtitle={mode === 'move' ? 'حصة واحدة بس، والباقي زي ما هو' : 'الموعد الثابت كل أسبوع، من يوم تختاره'}
      />
      <div className="segmented" role="group" aria-label="نوع التغيير">
        {(
          [
            ['move', 'نقل حصة واحدة'],
            ['change', 'تغيير الموعد الثابت'],
          ] as const
        ).map(([m, label]) => (
          <label key={m} className="segment">
            <input type="radio" name="mode" checked={mode === m} onChange={() => setParams({ mode: m, ...(groupId ? { group: groupId } : {}) }, { replace: true })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {loading || l2 ? null : (
        <>
          <Field id="group" label="الطالب">
            <select id="group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">اختار</option>
              {active.map(({ g, title }) => (
                <option key={g.id} value={g.id}>
                  {title}
                </option>
              ))}
            </select>
          </Field>
          {group && (mode === 'move' ? <MoveForm key={group.id} group={group} groups={groups} /> : <ChangeForm key={group.id} group={group} groups={groups} />)}
        </>
      )}
    </div>
  )
}

function useClashText(groups: Group[]) {
  const { items: students } = useAllStudents()
  return (c: Clash) =>
    c.type === 'lesson'
      ? `حصة ${groupTitle(groups.find((g) => g.id === c.groupId) ?? { studentIds: [] }, students)} الساعة ${time12(c.time)}`
      : `${c.name} الساعة ${time12(c.time)}`
}

function useCommitmentsWithDaysOff() {
  const { items } = useCommitments()
  const { profile } = useProfile()
  return withJobDaysOff(items, profile.jobDaysOff)
}

/** Clashes found: list them; saving needs a second, deliberate tap. */
function ClashNote({ lines, onForce, force }: { lines: string[]; onForce: () => void; force: string }) {
  return (
    <div className="notice clash-note" role="alert">
      <b>الموعد ده فيه تعارض:</b>
      <ul>
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <button type="button" className="btn btn-quiet" onClick={onForce}>
        {force}
      </button>
    </div>
  )
}

function MoveForm({ group, groups }: { group: Group; groups: Group[] }) {
  const { repos, notify } = useData()
  const { today } = useClock()
  const goBack = useGoBack('/schedule')
  const commitments = useCommitmentsWithDaysOff()
  const clashText = useClashText(groups)
  const { items: sessions } = useSessions()
  const [params] = useSearchParams()
  const asked = params.get('date')
  const upcoming = Array.from({ length: 28 }, (_, i) => addDays(today, i)).flatMap((d) => occurrencesOn([group], d).filter((o) => !o.cancelledBy))
  // The lesson asked for (an excused one to make up) may be earlier than today.
  if (asked && !upcoming.some((o) => (o.movedFrom ?? o.date) === asked)) upcoming.unshift(...occurrencesOn([group], asked).filter((o) => !o.movedFrom))
  const [key, setKey] = useState(asked && upcoming.some((o) => (o.movedFrom ?? o.date) === asked) ? asked : upcoming[0] ? (upcoming[0].movedFrom ?? upcoming[0].date) : '')
  const lesson = upcoming.find((o) => (o.movedFrom ?? o.date) === key)
  const [toDate, setToDate] = useState('')
  const [toTime, setToTime] = useState(lesson?.time ?? '')
  if (!upcoming.length) return <p className="field-hint">مفيش حصص جاية في الأربع أسابيع الجاية.</p>
  const clashes =
    lesson && toDate && toTime ? clashesAt({ groups, commitments, date: toDate, time: toTime, durationMin: group.durationMin, skip: { groupId: group.id, date: key } }) : []

  function save() {
    if (!lesson || !toDate || !toTime) return
    const { id: _id, ...rest } = group
    repos.groups.update(group.id, { ...rest, exceptions: moveLesson(group, key, toDate, toTime) })
    // An excused lesson being made up: the excuse goes, the lesson now happens on the new day.
    const recorded = sessions.find((x) => x.id === `${group.id}_${lesson.date}`)
    if (recorded && Object.values(recorded.attendance).every((a) => a.status === 'e')) repos.sessions.remove(recorded.id)
    notify(`اتنقلت الحصة لـ ${longDate(toDate)} الساعة ${time12(toTime)}`)
    goBack()
  }

  return (
    <>
      <Field id="lesson" label="الحصة اللي هتتنقل">
        <select id="lesson" value={key} onChange={(e) => setKey(e.target.value)}>
          {upcoming.map((o) => (
            <option key={o.movedFrom ?? o.date} value={o.movedFrom ?? o.date}>
              {longDate(o.date)}، {time12(o.time)}
              {o.movedFrom ? ' (منقولة)' : ''}
            </option>
          ))}
        </select>
      </Field>
      <div className="form-row">
        <Field id="toDate" label="اليوم الجديد">
          <input id="toDate" type="date" min={today} value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </Field>
        <Field id="toTime" label="الوقت الجديد">
          <input id="toTime" type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} />
        </Field>
      </div>
      {clashes.length > 0 ? (
        <ClashNote lines={clashes.map(clashText)} onForce={save} force="انقلها برضو (تجاوز التعارض)" />
      ) : (
        toDate && toTime && <p className="field-hint ok-note">✓ الموعد ده فاضي</p>
      )}
      <button type="button" className="btn btn-primary" disabled={!toDate || !toTime || clashes.length > 0} onClick={save}>
        نقل الحصة
      </button>
    </>
  )
}

function ChangeForm({ group, groups }: { group: Group; groups: Group[] }) {
  const { repos, notify } = useData()
  const { today } = useClock()
  const goBack = useGoBack('/schedule')
  const commitments = useCommitmentsWithDaysOff()
  const clashText = useClashText(groups)
  const [index, setIndex] = useState(0)
  const old = group.slots[index]
  const [weekday, setWeekday] = useState<Weekday>(old.weekday)
  const [time, setTime] = useState(old.time)
  const [from, setFrom] = useState(today)
  const same = weekday === old.weekday && time === old.time
  const others = { ...group, slots: group.slots.filter((_, i) => i !== index) }
  const clashes =
    same || !time
      ? []
      : weeklyClashes({ groups: groups.map((g) => (g.id === group.id ? others : g)), commitments, slot: { weekday, time }, from, durationMin: group.durationMin, groupId: '' })

  function save() {
    const r = changeSlot(group, index, { weekday, time }, from)
    if ('update' in r) repos.groups.update(group.id, r.update)
    else {
      repos.groups.update(group.id, r.end)
      repos.groups.create(r.create)
    }
    notify(`الموعد بقى ${WEEKDAY_NAMES[weekday]} الساعة ${time12(time)} من ${longDate(from)}`)
    goBack()
  }

  return (
    <>
      {group.slots.length > 1 && (
        <Field id="slot" label="الموعد اللي هيتغير">
          <select
            id="slot"
            value={index}
            onChange={(e) => {
              const i = Number(e.target.value)
              setIndex(i)
              setWeekday(group.slots[i].weekday)
              setTime(group.slots[i].time)
            }}
          >
            {group.slots.map((s, i) => (
              <option key={i} value={i}>
                {WEEKDAY_NAMES[s.weekday]} {time12(s.time)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="field-hint">
        الموعد دلوقتي: {WEEKDAY_NAMES[old.weekday]} الساعة {time12(old.time)}
      </p>
      <div className="form-row">
        <Field id="weekday" label="اليوم الجديد">
          <select id="weekday" value={weekday} onChange={(e) => setWeekday(Number(e.target.value) as Weekday)}>
            {WEEK_ORDER.map((d) => (
              <option key={d} value={d}>
                {WEEKDAY_NAMES[d]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="time" label="الوقت الجديد">
          <input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field id="from" label="يبدأ من">
        <input id="from" type="date" min={today} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      </Field>
      {clashes.length > 0 ? (
        <ClashNote lines={[...new Set(clashes.map((c) => `${longDate(c.date)}: ${clashText(c)}`))]} onForce={save} force="غيّره برضو (تجاوز التعارض)" />
      ) : (
        !same && time && <p className="field-hint ok-note">✓ الموعد ده فاضي في الأربع أسابيع الجاية</p>
      )}
      <button type="button" className="btn btn-primary" disabled={same || !time || clashes.length > 0} onClick={save}>
        غيّر الموعد
      </button>
      <p className="field-hint">الحصص اللي قبل {longDate(from)} بتفضل زي ما هي.</p>
    </>
  )
}
