import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useGoBack } from '../../lib/navigation'
import { Field } from '../../components/Field'
import { LessonNotes } from '../../components/LessonNotes'
import { ParentMessage } from '../../components/ParentMessage'
import { PageHeader } from '../../components/PageHeader'
import { BoardIcon, GamesIcon, MoreIcon } from '../../components/icons'
import { useData, useGroups, useSessions, useAllStudents } from '../../data/data'
import {
  STATUS_TEXT,
  cancelLesson,
  defaultBillable,
  moveLesson,
  restoreLesson,
  sessionId,
  type AttendanceStatus,
  type Session,
  type StudentAttendance,
} from '../../domain/attendance'
import { addDays, lessonTitle, membersOn, nextOwnLesson, occurrencesOn, time12, withSwap, type CancelledBy, type Group, type GroupException, type Occurrence } from '../../domain/schedule'
import { siblingsOf, type Student } from '../../domain/student'
import { useClock } from '../../lib/clock'
import { paidMonthOf } from '../../domain/ledger'
import { shortDate, useAccount } from '../account/useAccount'
import { longDate, toArabicDigits } from '../../lib/format'

const DURATIONS = [15, 20, 30, 40, 45, 60, 90, 120]
const STATUSES: AttendanceStatus[] = ['p', 'a', 'e']
const stamp = () => Date.now()

/** Route: /lessons/:groupId/:date */
/** An excused student never counts towards the dues. */
const notBilledIfExcused = (a: StudentAttendance): StudentAttendance => (a.status === 'e' ? { ...a, billable: false } : a)

export function LessonScreen() {
  const { groupId = '', date = '' } = useParams()
  const { items: groups, loading } = useGroups()
  const { items: students, loading: l2 } = useAllStudents()
  const { items: sessions, loading: l3 } = useSessions()
  if (loading || l2 || l3) return null

  const group = groups.find((g) => g.id === groupId)
  const session = sessions.find((s) => s.id === sessionId(groupId, date))
  const occ = group ? occurrencesOn([group], date)[0] : undefined
  if (!group || (!occ && !session)) {
    return (
      <section className="empty">
        <h2>مفيش حصة في اليوم ده</h2>
        <p>
          ربما اتنقلت أو اتعدّلت مواعيد الحلقة. <Link to="/">ارجع لليوم</Link>
        </p>
      </section>
    )
  }
  // A recorded lesson whose schedule later changed still opens, using what was recorded.
  const lesson: Occurrence = occ ?? {
    groupId,
    date,
    time: session!.time,
    durationMin: group.durationMin,
    kind: session!.kind,
  }
  return <Lesson key={`${groupId}-${date}`} group={group} lesson={lesson} session={session} students={students} sessions={sessions} />
}

function groupInput(g: Group, exceptions: Record<string, GroupException>) {
  const { id: _id, ...rest } = g
  return { ...rest, exceptions }
}

type Step = 0 | 1 | 2 | 3
const STEPS = ['الحضور', 'التسميع', 'الحصة الجاية', 'الرسالة'] as const

/** Where a lesson opens: the first step that still needs the teacher. */
function firstStep(session: Session | undefined, present: string[], excused = false): Step {
  // Everyone excused: the only thing left is a new time, which is on the attendance step.
  if (!session || excused) return 0
  if (!present.length) return 3
  const notes = present.map((id) => session.notes?.[id])
  if (notes.some((n) => !n || (!n.memorized && !n.reviewed && !n.rating && !n.mistakes?.length))) return 1
  if (notes.some((n) => !n?.next && !n?.homework)) return 2
  return 3
}

function Lesson({ group, lesson, session, students, sessions }: { group: Group; lesson: Occurrence; session?: Session; students: Student[]; sessions: Session[] }) {
  const { repos, notify } = useData()
  const account = useAccount()
  const { today } = useClock()
  const upcoming = lesson.date > today
  const { items: groups } = useGroups()
  const title = lessonTitle(group, lesson.date, students)
  const people = membersOn(group, lesson.date).map((id) => students.find((s) => s.id === id) ?? { id, name: 'طالب محذوف' })
  const present = people.filter((p) => session?.attendance[p.id]?.status === 'p')
  const recorded = people.filter((p) => session?.attendance[p.id])

  const [att, setAtt] = useState<Record<string, StudentAttendance | undefined>>(() => ({ ...session?.attendance }))
  const [duration, setDuration] = useState(session?.actualDurationMin ?? lesson.durationMin)
  const [error, setError] = useState('')
  const [step, setStep] = useState<Step>(() =>
    firstStep(
      session,
      present.map((p) => p.id),
      !!session && people.length > 0 && people.every((p) => session.attendance[p.id]?.status === 'e'),
    ),
  )
  // In a group, a step moves on only once every present student's part is saved, so nobody's notes are dropped.
  const [savedIn, setSavedIn] = useState<{ step: Step; ids: string[] }>({ step: 0, ids: [] })
  const goStep = (s: Step) => {
    setSavedIn({ step: s, ids: [] })
    setStep(s)
  }
  const partSaved = (id: string, from: Step, to: Step) => {
    const ids = savedIn.step === from ? [...new Set([...savedIn.ids, id])] : [id]
    if (present.every((p) => ids.includes(p.id))) goStep(to)
    else setSavedIn({ step: from, ids })
  }
  const [sheet, setSheet] = useState<'none' | 'menu' | 'cancel' | 'move' | 'swap' | 'swapBack'>('none')
  // A brother or sister in the student's place: only for a one-student lesson not recorded yet.
  const owner = group.studentIds.length === 1 ? students.find((s) => s.id === group.studentIds[0]) : undefined
  const siblings = owner ? siblingsOf(owner, students).filter((s) => s.status === 'active') : []
  const canSwap = !!owner && siblings.length > 0 && !lesson.swap && !session && !lesson.cancelledBy
  const [swapBack, setSwapBack] = useState<{ occ: Occurrence; sibling: Student } | null>(null)
  const [toDate, setToDate] = useState(addDays(lesson.date, 1))
  const [toTime, setToTime] = useState(lesson.time)

  const goBack = useGoBack('/')
  // Everyone excused themselves: the lesson is only waiting for a new time, never billed.
  const excused = !!session && people.length > 0 && people.every((p) => session.attendance[p.id]?.status === 'e')
  const allExcusedNow = people.every((p) => att[p.id]?.status === 'e')
  const done = [
    !!session,
    present.length > 0 && firstStep(session, present.map((p) => p.id)) > 1,
    present.length > 0 && firstStep(session, present.map((p) => p.id)) > 2,
    recorded.length > 0 && recorded.every((p) => session?.sent?.[p.id]),
  ]

  function setStatus(id: string, status: AttendanceStatus) {
    setAtt((a) => ({ ...a, [id]: { status, billable: defaultBillable(status) } }))
  }

  /**
   * A lesson counted in a month that is paid: changing whether it counts changes that month's money, so ask
   * first (the change is also written to the lesson log).
   */
  function okToChange(ids: string[]): boolean {
    if (!session) return true
    for (const id of ids) {
      const m = paidMonthOf(account.ledgers, session.id, id)
      if (!m) continue
      return window.confirm(
        `الحصة دي محسوبة في شهر ${m.pkg.name} (من ${shortDate(m.pkg.start)} لـ ${shortDate(m.pkg.end)})، والشهر ده اتقبض من ${m.payer}. لو غيّرتها، حساب الشهر هيتغيّر. تكمّل؟`,
      )
    }
    return true
  }
  const counted = () => Object.entries(session?.attendance ?? {}).flatMap(([id, a]) => (a.billable ? [id] : []))

  function save() {
    if (people.some((p) => !att[p.id])) {
      setError('حدد الحضور لكل الطلاب.')
      return
    }
    const moved = people.filter((p) => session?.attendance[p.id] && !!session.attendance[p.id].billable !== !!notBilledIfExcused(att[p.id]!).billable).map((p) => p.id)
    if (!okToChange(moved)) return
    repos.sessions.put(sessionId(group.id, lesson.date), {
      groupId: group.id,
      date: lesson.date,
      time: lesson.time,
      kind: session?.kind ?? lesson.kind,
      // Keep what was recorded for students who have since left the group.
      attendance: { ...session?.attendance, ...Object.fromEntries(people.map((p) => [p.id, notBilledIfExcused(att[p.id]!)])) },
      actualDurationMin: duration !== lesson.durationMin ? duration : undefined,
      makeupFor: session?.makeupFor ?? lesson.makeupFor,
      note: session?.note,
      notes: session?.notes,
      sent: session?.sent,
      ...(session?.noMakeup ? { noMakeup: true } : {}),
      updatedAt: stamp(),
    })
    setError('')
    notify('تم حفظ الحضور')
    // Present: on to the recitation. Nobody present: straight to the message (or back, when it is only waiting for a new time).
    if (people.some((p) => att[p.id]?.status === 'p')) setStep(1)
    else if (allExcusedNow) goBack()
    else setStep(3)
  }

  function clear() {
    if (!okToChange(counted())) return
    repos.sessions.remove(sessionId(group.id, lesson.date))
    setAtt({})
    setSheet('none')
    setStep(0)
    notify('تم مسح التسجيل')
  }

  function cancel(by: CancelledBy) {
    if (!okToChange(counted())) return
    repos.groups.update(group.id, groupInput(group, cancelLesson(group, lesson.date, by)))
    if (session) repos.sessions.remove(session.id)
    setSheet('none')
    notify('تم إلغاء الحصة')
  }

  function move() {
    if (!toDate || !toTime) return
    if (!okToChange(counted())) return
    repos.groups.update(group.id, groupInput(group, moveLesson(group, lesson.date, toDate, toTime)))
    if (session) repos.sessions.remove(session.id)
    notify('تم نقل الحصة')
    goBack()
  }

  function swapWith(sibling: Student) {
    if (!owner) return
    repos.groups.patch(group.id, { swaps: withSwap(group, lesson.date, { from: owner.id, to: sibling.id }) })
    notify(`الحصة دي بقت لـ${sibling.name}`)
    const back = nextOwnLesson(groups, new Set(sessions.map((x) => x.id)), sibling.id, lesson)
    if (back) {
      setSwapBack({ occ: back, sibling })
      setSheet('swapBack')
    } else setSheet('none')
  }

  function swapBackYes() {
    const g = swapBack && groups.find((x) => x.id === swapBack.occ.groupId)
    if (!g || !owner || !swapBack) return
    repos.groups.patch(g.id, { swaps: withSwap(g, swapBack.occ.date, { from: swapBack.sibling.id, to: owner.id }) })
    notify(`${owner.name} هياخد حصة ${swapBack.sibling.name} يوم ${longDate(swapBack.occ.date)}`)
    setSheet('none')
  }

  function unswap() {
    repos.groups.patch(group.id, { swaps: withSwap(group, lesson.date, undefined) })
    notify('رجعت الحصة لصاحبها')
  }

  function restore(date: string) {
    repos.groups.update(group.id, groupInput(group, restoreLesson(group, date)))
    notify('رجعت الحصة لموعدها')
  }

  const first = people[0]
  const moveFields = (
    <>
      <div className="form-row">
        <Field id="toDate" label="اليوم الجديد">
          <input id="toDate" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </Field>
        <Field id="toTime" label="الوقت الجديد">
          <input id="toTime" type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} />
        </Field>
      </div>
      <button type="button" className="btn btn-primary btn-block" onClick={move}>
        نقل
      </button>
    </>
  )

  return (
    <div className="lesson-screen">
      <PageHeader
        title={title}
        subtitle={
          <>
            {longDate(lesson.date)}، {time12(lesson.time)}، {toArabicDigits(duration)} دقيقة
          </>
        }
        action={
          !lesson.cancelledBy && (
            <div className="band-actions">
              <Link to={people.length === 1 ? `/board/${first.id}` : '/board'} className="icon-btn" aria-label="السبورة">
                <BoardIcon />
              </Link>
              <Link to={`/games?student=${first.id}`} className="icon-btn" aria-label="الألعاب">
                <GamesIcon />
              </Link>
              <button type="button" className="icon-btn" aria-label="خيارات الحصة" onClick={() => setSheet('menu')}>
                <MoreIcon />
              </button>
            </div>
          )
        }
      />

      {lesson.cancelledBy ? (
        <section className="banner">
          <p>
            الحصة ملغاة: <strong>{lesson.cancelledBy === 'teacher' ? 'ألغيتها أنا' : 'ألغاها الطالب'}</strong>
            {lesson.cancelledBy === 'teacher' && '، وليها حصة تعويض مستحقة.'}
          </p>
          <button type="button" className="btn btn-quiet" onClick={() => restore(lesson.date)}>
            تراجع عن الإلغاء
          </button>
        </section>
      ) : (
        <>
          {lesson.swap && (
            <section className="banner">
              <p>
                في الحصة دي <strong>{students.find((s) => s.id === lesson.swap!.to)?.name}</strong> داخل مكان {students.find((s) => s.id === lesson.swap!.from)?.name}.
              </p>
              {!session && (
                <button type="button" className="btn btn-quiet" onClick={unswap}>
                  رجّعها لـ{students.find((s) => s.id === lesson.swap!.from)?.name}
                </button>
              )}
            </section>
          )}
          {canSwap && step === 0 && (
            <p className="swap-hint">
              مش {owner!.name} اللي داخل؟{' '}
              <button type="button" className="link-btn" onClick={() => setSheet('swap')}>
                بدّل بأخوه
              </button>
            </p>
          )}
          {lesson.movedFrom && (
            <section className="banner">
              <p>الحصة دي منقولة من {longDate(lesson.movedFrom)}.</p>
              <button type="button" className="btn btn-quiet" onClick={() => restore(lesson.movedFrom!)}>
                تراجع عن النقل
              </button>
            </section>
          )}

          <div className="lesson-steps" role="tablist" aria-label="خطوات الحصة">
            {STEPS.map((name, i) => {
              const locked = i > 0 && !session
              return (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={step === i}
                  aria-disabled={locked}
                  className={done[i] && step !== i ? 'is-done' : undefined}
                  onClick={() => !locked && goStep(i as Step)}
                >
                  {done[i] && step !== i && <span aria-label="خلصت">✓ </span>}
                  {name}
                </button>
              )
            })}
          </div>

          {step === 0 && (
            <section className="lesson-panel" role="tabpanel" aria-label="الحضور">
              {upcoming ? (
                <p className="lesson-hint">الحصة لسه مجاتش. تقدر تسجّل حضورها في يومها.</p>
              ) : (
                <>
                  <div className="card lesson-card">
                    {people.map((p) => {
                      const a = att[p.id]
                      return (
                        <fieldset key={p.id} className="lesson-row att-student" aria-label={p.name}>
                          <legend>{p.name}</legend>
                          <div className="segmented">
                            {STATUSES.map((s) => (
                              <label key={s} className="segment">
                                <input type="radio" name={`att-${p.id}`} checked={a?.status === s} onChange={() => setStatus(p.id, s)} />
                                <span>{STATUS_TEXT[s]}</span>
                              </label>
                            ))}
                          </div>
                          {a && a.status === 'a' && (
                            <label className="check">
                              <input type="checkbox" checked={a.billable} onChange={(e) => setAtt((x) => ({ ...x, [p.id]: { ...a, billable: e.target.checked } }))} />
                              <span>تُحتسب في المستحقات</span>
                            </label>
                          )}
                        </fieldset>
                      )
                    })}
                    {!allExcusedNow && (
                      <div className="lesson-row">
                        <Field id="duration" label="المدة الفعلية">
                          <select id="duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                            {[...new Set([...DURATIONS, lesson.durationMin, duration])]
                              .sort((x, y) => x - y)
                              .map((m) => (
                                <option key={m} value={m}>
                                  {toArabicDigits(m)} دقيقة
                                </option>
                              ))}
                          </select>
                        </Field>
                      </div>
                    )}
                  </div>

                  {excused && !lesson.movedFrom && (
                    <section className="card lesson-card lesson-row" aria-label="نقل لموعد آخر">
                      <h2 className="lesson-sub">نقل لموعد آخر</h2>
                      <p className="lesson-hint">الطالب اعتذر، والحصة مش هتتحسب. اختار لها يوم ووقت جديد.</p>
                      {moveFields}
                    </section>
                  )}

                  {error && (
                    <p className="field-error" role="alert">
                      {error}
                    </p>
                  )}
                  <p className="lesson-hint">بعد «حضر» بتروح للتسميع. بعد «غاب» أو «اعتذر» بتروح للرسالة.</p>
                  <button type="button" className="btn btn-primary btn-block" onClick={save}>
                    حفظ الحضور
                  </button>
                </>
              )}
            </section>
          )}

          {(step === 1 || step === 2) &&
            (present.length ? (
              <section className="lesson-panel" role="tabpanel" aria-label={STEPS[step]}>
                {present.map((p) => (
                  <LessonNotes key={`${session!.id}-${p.id}`} session={session!} student={p} sessions={sessions} part={step === 1 ? 'today' : 'next'} onDone={() => partSaved(p.id, step, step === 1 ? 2 : 3)} />
                ))}
                {present.length > 1 && savedIn.step === step && savedIn.ids.length > 0 && (
                  <p className="lesson-hint" role="status">
                    اتحفظ {present.filter((p) => savedIn.ids.includes(p.id)).map((p) => p.name.split(' ')[0]).join(' و')}. فاضل {present.filter((p) => !savedIn.ids.includes(p.id)).map((p) => p.name.split(' ')[0]).join(' و')}.
                  </p>
                )}
              </section>
            ) : (
              <section className="lesson-panel" role="tabpanel" aria-label={STEPS[step]}>
                <p className="lesson-info">محدش حضر، فمفيش تسميع. المطلوب بيفضل زي ما هو للحصة الجاية.</p>
                <button type="button" className="btn btn-primary btn-block" onClick={() => setStep(3)}>
                  التالي: الرسالة
                </button>
              </section>
            ))}

          {step === 3 && session && (
            <section className="lesson-panel" role="tabpanel" aria-label="الرسالة">
              {excused ? (
                <p className="lesson-info">الطالب اعتذر والحصة مستنية موعد جديد، فمفيش رسالة دلوقتي.</p>
              ) : (
                recorded.map((p) => <ParentMessage key={`${session.id}-${p.id}`} session={session} student={p} />)
              )}
            </section>
          )}
        </>
      )}

      {sheet !== 'none' && (
        <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setSheet('none')}>
          <div className="sheet-body lesson-sheet" role="dialog" aria-label={sheet === 'move' ? 'نقل لموعد آخر' : sheet === 'cancel' ? 'إلغاء الحصة' : sheet === 'swap' ? 'بدّل بأخوه' : sheet === 'swapBack' ? 'تبديل الحصة الجاية' : 'خيارات الحصة'}>
            {sheet === 'menu' && (
              <>
                <h2 className="lesson-sub">الحصة</h2>
                <div className="lesson-menu">
                  <Link to={`/mushaf?student=${first.id}${session ? `&session=${session.id}` : ''}`}>افتح المصحف لوحده</Link>
                  {!excused && !lesson.movedFrom && (
                    <>
                      <button type="button" onClick={() => setSheet('move')}>
                        نقل لموعد آخر
                      </button>
                      <button type="button" onClick={() => setSheet('cancel')}>
                        إلغاء الحصة
                      </button>
                    </>
                  )}
                  {canSwap && (
                    <button type="button" onClick={() => setSheet('swap')}>
                      بدّل بأخوه
                    </button>
                  )}
                  <Link to={`/groups/${group.id}`}>تعديل الحلقة (الأيام والمواعيد الأساسية)</Link>
                  {session && (
                    <button type="button" className="is-danger" onClick={clear}>
                      مسح التسجيل
                    </button>
                  )}
                </div>
              </>
            )}
            {sheet === 'cancel' && (
              <>
                <h2 className="lesson-sub">إلغاء الحصة</h2>
                <p className="lesson-hint">مين اللي لغى؟ لو إنت، هتتسجل للطالب حصة تعويض مستحقة.</p>
                <div className="lesson-two">
                  <button type="button" className="btn btn-quiet" onClick={() => cancel('student')}>
                    ألغاها الطالب
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={() => cancel('teacher')}>
                    ألغيتها أنا
                  </button>
                </div>
              </>
            )}
            {sheet === 'swap' && owner && (
              <>
                <h2 className="lesson-sub">مين داخل مكان {owner.name}؟</h2>
                <p className="lesson-hint">الحصة دي بس هتبقى بتاعته: حضوره ومطلوبه وفلوسها. مواعيدهم الثابتة مش هتتغيّر.</p>
                <div className="lesson-menu">
                  {siblings.map((s) => (
                    <button key={s.id} type="button" onClick={() => swapWith(s)}>
                      {s.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            {sheet === 'swapBack' && owner && swapBack && (
              <>
                <h2 className="lesson-sub">
                  {owner.name} ياخد مكان {swapBack.sibling.name} في حصته الجاية؟
                </h2>
                <p className="lesson-hint">
                  حصة {swapBack.sibling.name} الجاية: {longDate(swapBack.occ.date)}، {time12(swapBack.occ.time)}. لو آه، هتبقى لـ{owner.name} وكده اتبادلوا.
                </p>
                <div className="lesson-two">
                  <button type="button" className="btn btn-quiet" onClick={() => setSheet('none')}>
                    لأ
                  </button>
                  <button type="button" className="btn btn-primary" onClick={swapBackYes}>
                    آه، ياخدها
                  </button>
                </div>
              </>
            )}
            {sheet === 'move' && (
              <>
                <h2 className="lesson-sub">نقل لموعد آخر</h2>
                {moveFields}
              </>
            )}
            <button type="button" className="btn btn-quiet btn-block" onClick={() => setSheet('none')}>
              قفل
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
