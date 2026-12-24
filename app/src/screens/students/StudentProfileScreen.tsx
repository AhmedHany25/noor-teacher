import type { Session } from '../../domain/attendance'
import { BADGES, badgesOf, levelOf, PART_TEXT, pointsOf, type PointParts } from '../../domain/rewards'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { MoreIcon, WhatsAppIcon } from '../../components/icons'
import { LessonsBar } from '../../components/LessonsBar'
import { MissedList } from '../../components/MissedList'
import { useMissedLessons } from '../../data/useMissed'
import { PageHeader } from '../../components/PageHeader'
import { MonthNav, RatingBar } from '../../components/RatingBar'
import { TaskBox } from '../../components/TaskBox'
import { useAcademies, useData, useGroups, useSessions, useStudents } from '../../data/data'
import { STATUS_TEXT } from '../../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { nextLessonOf, owedLessons, whenText } from '../../domain/dayPlan'
import { monthSize, payerKey } from '../../domain/dues'
import { encodePlan, planFor } from '../../domain/games'
import { memoMap, STATE_TEXT, suggestions, type SurahInfo, type SurahState } from '../../domain/memoMap'
import { RATING_TEXT, taskFor, type Task } from '../../domain/notes'
import { studentProgress } from '../../domain/progress'
import { surahName } from '../../domain/quran'
import { pauseText } from '../../domain/studentExit'
import { wholeSurah } from '../../domain/gamePlaces'
import { cumulativeLevel, gradeOf, levelRating, mistakesWord, monthLessons } from '../../domain/ratings'
import { addDays, inLesson, monthLabel, scheduleText } from '../../domain/schedule'
import { meetingUrl, PAY_MODE_LABELS, STATUS_LABELS, whatsappNumber, type Student } from '../../domain/student'
import { groupEnded } from '../../domain/studentExit'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { egp, lessonsWord, shortDate, useAccount } from '../account/useAccount'

type Tab = 'lessons' | 'progress' | 'info'
const TABS: { id: Tab; label: string }[] = [
  { id: 'lessons', label: 'الحصص' },
  { id: 'progress', label: 'التقدم' },
  { id: 'info', label: 'البيانات' },
]
const KEY: SurahState[] = ['steady', 'known', 'weak', 'learning', 'none']
const JUZ_NAMES: Record<number, string> = { 30: 'عم', 29: 'تبارك', 28: 'قد سمع', 27: 'الذاريات', 26: 'الأحقاف' }

/** Route: /students/:id[?tab=progress|info] — the student: next lesson, money in a line, lessons, progress and details. */
export function StudentProfileScreen() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'lessons') as Tab
  const { today, nowTime } = useClock()
  const { repos, notify } = useData()
  const { items: students, loading } = useStudents()
  const { items: academies } = useAcademies()
  const { items: groups } = useGroups()
  const { items: sessions, loading: l2 } = useSessions()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [menu, setMenu] = useState(false)
  const [picked, setPicked] = useState<SurahInfo | null>(null)
  const [juz, setJuz] = useState<number[] | null>(null)
  if (loading || l2) return null

  const s = students.find((x) => x.id === id)
  if (!s) {
    return (
      <section className="empty card">
        <h2>الطالب مش موجود</h2>
        <p>
          <Link to="/students">ارجع لقايمة الطلاب</Link>
        </p>
      </section>
    )
  }

  const p = studentProgress(sessions, s.id, today.slice(0, 7))
  const payer = s.academyId ? (academies.find((a) => a.id === s.academyId)?.name ?? 'أكاديمية') : 'خصوصي'
  const myGroups = groups.filter((g) => !groupEnded(g, today) && !g.trial && g.studentIds.includes(s.id))
  const wa = s.guardianPhone ? whatsappNumber(s.guardianPhone, s.timeZone, DEFAULT_TIME_ZONE) : null
  const next = s.status === 'active' ? nextLessonOf(myGroups, sessions, s.id, today, nowTime) : undefined
  // After today's lesson, what matters is the next one.
  const taskDate = next?.date ?? (sessions.some((x) => x.date === today && x.attendance[s.id]) ? addDays(today, 1) : today)
  const task = taskFor(sessions, s, taskDate)
  const map = memoMap(sessions, s.id, today, s.memorizedSurahs ?? [], task?.memorize)
  const sugs = suggestions(map, today)
  const lineOf = (x: (typeof sugs)[number]) => `${x.to === 'near' ? 'الماضي القريب' : 'الماضي البعيد'}: ${surahName(x.s)}`
  const partOf = (x: (typeof sugs)[number]) => (x.to === 'near' ? 'recite' : 'far') as 'recite' | 'far'
  const isAdded = (x: (typeof sugs)[number]) => task?.[partOf(x)]?.from.s === x.s || !!task?.text?.split('\n').includes(lineOf(x))
  const fresh = sugs.filter((x) => !isAdded(x)).length
  const plan = planFor(s.name, sessions, s.id)
  const meet = meetingUrl(s.meetingLink)
  const schedule = myGroups.map((g) => scheduleText(g.slots)).join('، ')

  const addSuggestion = (x: (typeof sugs)[number]) => {
    const cur: Task = task ?? {}
    const part = partOf(x)
    // Into its own part of «المطلوب»; if that part is taken already, as a line under it.
    const next: Task = cur[part] ? { ...cur, text: [cur.text, lineOf(x)].filter(Boolean).join('\n') } : { ...cur, [part]: wholeSurah(x.s) }
    repos.students.patch(s.id, { task: { ...next, date: taskDate } })
    notify(`اتضافت ${surahName(x.s)} للحصة الجاية`)
  }
  const toggleMarked = (n: number) => {
    const marked = s.memorizedSurahs ?? []
    repos.students.patch(s.id, { memorizedSurahs: marked.includes(n) ? marked.filter((x) => x !== n) : [...marked, n].sort((a, b) => a - b) })
    setPicked(null)
  }

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={[payer, STATUS_LABELS[s.status], schedule].filter(Boolean).join('، ')}
        action={
          <div className="band-actions">
            {wa && (
              <a className="icon-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`واتساب ولي أمر ${s.name}`}>
                <WhatsAppIcon />
              </a>
            )}
            <button type="button" className="icon-btn" aria-label={`خيارات ${s.name}`} onClick={() => setMenu(true)}>
              <MoreIcon />
            </button>
          </div>
        }
      />

      <section className={`td-hero stu-hero${next ? '' : ' is-quiet'}`} aria-label="الحصة الجاية">
        <b>{next ? `الحصة الجاية: ${whenText(next, today)}` : s.status === 'active' ? 'مفيش حصة جاية في الجدول' : pauseText(s, longDate)}</b>
        <div className="td-hero-task">
          <TaskBox student={s} sessions={sessions} date={taskDate} />
        </div>
        {next && (
          <div className="td-hero-btns">
            <Link to={`/lessons/${next.groupId}/${next.date}`} className="td-btn">
              ادخل الحصة
            </Link>
            {meet && (
              <a className="td-btn" href={meet} target="_blank" rel="noreferrer">
                رابط الزوم
              </a>
            )}
          </div>
        )}
      </section>

      <StudentMoney student={s} />

      <StudentMissed student={s} />

      <div className="seg-tabs" role="tablist" aria-label={`عن ${s.name}`}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setParams(t.id === 'lessons' ? {} : { tab: t.id }, { replace: true })}>
            {t.label}
            {t.id === 'progress' && fresh > 0 && <span className="tab-badge">{toArabicDigits(fresh)}</span>}
          </button>
        ))}
      </div>

      {tab === 'lessons' && <LessonsTab student={s} month={month} onMonth={setMonth} today={today} />}

      {tab === 'progress' && (
        <>
          <Level student={s} today={today} />
          <Rewards student={s} sessions={sessions} month={today.slice(0, 7)} />

          {sugs.length > 0 && (
            <>
              <h2 className="stu-section-title">اقتراحات للحصة الجاية</h2>
              <ul className="stu-sugs" aria-label="اقتراحات للحصة الجاية">
                {sugs.map((x) => {
                  const added = isAdded(x)
                  return (
                    <li key={x.s} className={`card stu-sug${x.to === 'far' ? ' is-far' : ''}`}>
                      <div>
                        <b>{surahName(x.s)}</b>
                        <small>{x.why}</small>
                        <em>تتحط في {x.to === 'near' ? 'الماضي القريب' : 'الماضي البعيد'}</em>
                      </div>
                      <button type="button" className="btn btn-quiet" disabled={added} aria-label={added ? `${surahName(x.s)} اتضافت` : `ضيف ${surahName(x.s)} للحصة الجاية`} onClick={() => addSuggestion(x)}>
                        {added ? 'اتضافت' : 'ضيفها'}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <MemoMap map={map} task={task?.memorize ? new Set(map.filter((x) => x.state === 'learning').map((x) => x.s)) : new Set()} juz={juz} onJuz={setJuz} onPick={setPicked} />

          <GamesResults student={s} sessions={sessions} />

          <Link className="card stu-money" to={`/mistakes?student=${s.id}`}>
            <span>
              <b>سجل الأخطاء</b>
              <br />
              <small>كل غلطاته، بالحصص أو بالسور</small>
            </span>
            <span aria-hidden="true">‹</span>
          </Link>
        </>
      )}

      {tab === 'info' && (
        <section className="card" aria-label={`بيانات ${s.name}`}>
          <dl className="stu-facts">
            <div>
              <dt>جهة الدفع</dt>
              <dd>{payer}</dd>
            </div>
            {myGroups.map((g) => (
              <div key={g.id}>
                <dt>المواعيد</dt>
                <dd>
                  <Link to={`/groups/${g.id}`}>{scheduleText(g.slots)}</Link> ({toArabicDigits(g.durationMin)} دقيقة)
                </dd>
              </div>
            ))}
            {s.guardianPhone && (
              <div>
                <dt>ولي الأمر</dt>
                <dd dir="ltr">{s.guardianPhone}</dd>
              </div>
            )}
            {s.meetingLink && (
              <div>
                <dt>رابط الحلقة</dt>
                <dd dir="ltr">{s.meetingLink}</dd>
              </div>
            )}
            {s.payMode && (
              <div>
                <dt>الحساب</dt>
                <dd>
                  {PAY_MODE_LABELS[s.payMode]}
                  {s.rate ? `، ${toArabicDigits(s.rate)}` : ''}
                </dd>
              </div>
            )}
            {s.level && (
              <div>
                <dt>المستوى</dt>
                <dd>{s.level}</dd>
              </div>
            )}
            {s.age && (
              <div>
                <dt>السن</dt>
                <dd>{toArabicDigits(s.age)}</dd>
              </div>
            )}
            {s.notes && (
              <div>
                <dt>ملاحظات</dt>
                <dd>{s.notes}</dd>
              </div>
            )}
          </dl>
          <p style={{ padding: '0 0.85rem 0.85rem' }}>
            <Link to={`/students/${s.id}/edit`} className="btn btn-primary">
              تعديل البيانات
            </Link>
          </p>
        </section>
      )}

      {menu && (
        <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="sheet-body lesson-sheet" role="dialog" aria-label={`خيارات ${s.name}`}>
            <h2 className="lesson-sub">{s.name}</h2>
            <div className="lesson-menu">
              <Link to={`/students/${s.id}/edit`}>تعديل البيانات</Link>
              <Link to={`/mushaf?student=${s.id}&s=${p.lastPosition?.s ?? 1}${p.lastPosition ? `&a=${p.lastPosition.a}` : ''}`}>المصحف بأخطائه</Link>
              <Link to={`/mistakes?student=${s.id}`}>سجل الأخطاء</Link>
              <Link to={`/board/${s.id}`}>السبورة</Link>
              <Link to={`/groups/new?student=${s.id}`}>حلقة جديدة</Link>
              {plan && (
                <a
                  href={`https://wa.me/${wa ?? ''}?text=${encodeURIComponent(`السلام عليكم، دي ألعاب على حفظ ${plan.n}. يلعبها من اللينك ده:\n${window.location.origin}/play#${encodePlan(plan)}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  ابعت لينك ألعاب يلعبها في البيت
                </a>
              )}
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setMenu(false)}>
              قفل
            </button>
          </div>
        </div>
      )}

      {picked && (
        <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && setPicked(null)}>
          <div className="sheet-body lesson-sheet" role="dialog" aria-label={`سورة ${surahName(picked.s)}`}>
            <h2 className="lesson-sub">
              {surahName(picked.s)}: {STATE_TEXT[picked.state]}
            </h2>
            <p className="field-hint">
              {picked.mistakes ? `${mistakesWord(picked.mistakes)} في آخر ٣٠ يوم. ` : ''}
              {picked.last ? `آخر مرة في حصة: ${longDate(picked.last)}.` : 'مااتسمّعتش في الحصص لسه.'}
            </p>
            <div className="lesson-menu">
              <Link to={`/mushaf?student=${s.id}&s=${picked.s}`}>افتحها في المصحف</Link>
              {(picked.state === 'none' || picked.state === 'learning' || (s.memorizedSurahs ?? []).includes(picked.s)) && (
                <button type="button" onClick={() => toggleMarked(picked.s)}>
                  {(s.memorizedSurahs ?? []).includes(picked.s) ? 'شيل علامة «محفوظة من قبل»' : 'علّمها محفوظة من قبل'}
                </button>
              )}
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setPicked(null)}>
              قفل
            </button>
          </div>
        </div>
      )}
    </>
  )
}

type LessonFilter = 'all' | 'p' | 'a' | 'e'
const LESSON_FILTERS: [LessonFilter, string][] = [
  ['all', 'الكل'],
  ['p', 'حضر'],
  ['a', 'غاب'],
  ['e', 'اعتذر'],
]

/** The month's lessons: attendance against the student's month, then each lesson, cancelled ones included. */
function LessonsTab({ student, month, onMonth, today }: { student: Student; month: string; onMonth: (m: string) => void; today: string }) {
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const lessons = monthLessons(groups, sessions, student.id, month, monthSize(student, groups, today))
  const recorded = sessions.filter((x) => x.date.startsWith(month) && (x.attendance[student.id] || x.notes?.[student.id]))
  const owed = owedLessons(groups, sessions, today, 120, 0).filter((o) => o.date.startsWith(month) && inLesson(groups, o, student.id) && !recorded.some((x) => x.groupId === o.groupId && x.date === o.date))
  const rows = [
    ...recorded.map((x) => ({ key: x.id, date: x.date, session: x, owed: undefined })),
    ...owed.map((o) => ({ key: `${o.groupId}_${o.date}`, date: o.date, session: undefined, owed: o })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const [show, setShow] = useState<LessonFilter>('all')
  // A lesson the student cancelled with notice and that is still owed counts as «اعتذر».
  const statusOf = (r: (typeof rows)[number]) => (r.session ? r.session.attendance[student.id]?.status : r.owed?.why === 'excused' ? 'e' : undefined)
  const count = (f: LessonFilter) => (f === 'all' ? rows.length : rows.filter((r) => statusOf(r) === f).length)
  const shown = show === 'all' ? rows : rows.filter((r) => statusOf(r) === show)
  return (
    <section aria-label={`حصص ${student.name}`}>
      <MonthNav month={month} max={today.slice(0, 7)} onChange={onMonth} />
      {lessons ? <LessonsBar l={lessons} past={month < today.slice(0, 7)} /> : null}
      {rows.length > 0 && (
        <div className="segmented stu-lesson-filter" role="group" aria-label="اعرض">
          {LESSON_FILTERS.map(([f, label]) => (
            <label key={f} className="segment">
              <input type="radio" name="lesson-filter" checked={show === f} onChange={() => setShow(f)} />
              <span>
                {label} {toArabicDigits(count(f))}
              </span>
            </label>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="field-hint">مفيش حصص في الشهر ده.</p>
      ) : shown.length === 0 ? (
        <p className="field-hint">مفيش حصص «{LESSON_FILTERS.find(([f]) => f === show)![1]}» في الشهر ده.</p>
      ) : (
        <ul className="card stu-lessons" aria-label="الحصص">
          {shown.map((r) => {
            if (r.owed) {
              const o = r.owed
              return (
                <li key={r.key}>
                  <Link to={`/reschedule?mode=move&group=${o.groupId}&date=${o.date}`}>
                    <span className="stu-lesson-main">
                      <b>{longDate(o.date)}</b>
                      <small>{o.noMakeup ? 'من غير تعويض' : o.why === 'teacher' ? 'عليك تعويض' : 'الطالب لغاها'}</small>
                    </span>
                    <span className="tag tag-warn">{o.why === 'excused' ? 'اعتذر' : 'اتلغت'}</span>
                  </Link>
                </li>
              )
            }
            const x = r.session!
            const st = x.attendance[student.id]?.status
            const n = x.notes?.[student.id]
            const detail = [n?.rating && RATING_TEXT[n.rating], n?.mistakes?.length ? mistakesWord(n.mistakes.length) : st === 'p' ? 'من غير غلطات' : '', st === 'a' && x.attendance[student.id]?.billable ? 'اتحسبت' : '']
              .filter(Boolean)
              .join('، ')
            return (
              <li key={r.key}>
                <Link to={`/lessons/${x.groupId}/${x.date}`}>
                  <span className="stu-lesson-main">
                    <b>{longDate(x.date)}</b>
                    {detail && <small>{detail}</small>}
                  </span>
                  {st && <span className={`tag att-tag-${st}`}>{STATUS_TEXT[st]}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The student's lessons whose time passed with nothing recorded, each recorded right here or opened. */
function StudentMissed({ student }: { student: Student }) {
  const { missed } = useMissedLessons()
  const { items: groups } = useGroups()
  if (student.status !== 'active') return null
  const mine = missed.filter((o) => inLesson(groups, o, student.id))
  if (!mine.length) return null
  return (
    <section className="stu-missed" aria-label="ناقص تسجيل">
      <h2 className="lesson-sub">ناقص تسجيل: {lessonsWord(mine.length)}</h2>
      <p className="field-hint">عدّى معادها ولسه ماتسجلش حضورها. سجّلها هنا أو افتح الحصة.</p>
      <MissedList lessons={mine} showTitle={false} />
    </section>
  )
}

/** This month's level and the level since the first lesson. */
function Level({ student, today }: { student: Student; today: string }) {
  const { items: sessions } = useSessions()
  const month = today.slice(0, 7)
  const level = levelRating(sessions, student.id, month)
  const total = cumulativeLevel(sessions, student.id, month)
  return (
    <section className="card" style={{ padding: '0.75rem 0.85rem' }} aria-label={`مستوى ${student.name}`}>
      <div className="stu-month-head">
        <b>مستوى {monthLabel(month)}</b>
        {level && (
          <small>
            {gradeOf(level.pct)}، {toArabicDigits(level.pct)}٪
          </small>
        )}
      </div>
      {level ? (
        <RatingBar pct={level.pct} label={`${gradeOf(level.pct)} · ${mistakesWord(level.mistakes)} في ${lessonsWord(level.lessons)}`} />
      ) : (
        <p className="field-hint">محضرش حصص الشهر ده لسه.</p>
      )}
      {total && (
        <p className="field-hint">
          من أول حصة: {toArabicDigits(total.pct)}٪ ({gradeOf(total.pct)})
        </p>
      )}
    </section>
  )
}

/** Surah by surah, one card per juz, from the juz the student is in; the teacher picks which juz show. */
function MemoMap({ map, task, juz, onJuz, onPick }: { map: SurahInfo[]; task: Set<number>; juz: number[] | null; onJuz: (j: number[]) => void; onPick: (x: SurahInfo) => void }) {
  const active = [...new Set(map.filter((x) => x.state !== 'none').map((x) => x.juz))].sort((a, b) => b - a)
  const shown = juz ?? (active.length ? active : [30])
  const options = [...new Set([30, 29, 28, 27, 26, ...active])].sort((a, b) => b - a)
  return (
    <section aria-label="خريطة الحفظ">
      <h2 className="stu-section-title">خريطة الحفظ</h2>
      <div className="chip-row" role="group" aria-label="الأجزاء">
        {options.map((j) => (
          <button key={j} type="button" className="chip" aria-pressed={shown.includes(j)} onClick={() => onJuz(shown.includes(j) ? shown.filter((x) => x !== j) : [...shown, j].sort((a, b) => b - a))}>
            جزء {toArabicDigits(j)}
          </button>
        ))}
      </div>
      {shown.map((j) => {
        const list = map.filter((x) => x.juz === j)
        const known = list.filter((x) => x.state === 'steady' || x.state === 'known' || x.state === 'weak').length
        return (
          <div key={j} className="card memo-juz">
            <h3>
              جزء {toArabicDigits(j)}
              {JUZ_NAMES[j] ? ` (${JUZ_NAMES[j]})` : ''}
              <small>
                {toArabicDigits(known)} من {toArabicDigits(list.length)}
              </small>
            </h3>
            <ul className="memo-grid" aria-label={`سور جزء ${toArabicDigits(j)}`}>
              {list.map((x) => (
                <li key={x.s}>
                  <button type="button" className={`memo-s st-${x.state}${task.has(x.s) ? ' is-task' : ''}`} aria-label={`${surahName(x.s)}: ${STATE_TEXT[x.state]}`} onClick={() => onPick(x)}>
                    {surahName(x.s)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <div className="memo-key" aria-hidden="true">
        {KEY.map((k) => (
          <span key={k}>
            <i className={`memo-s st-${k}`} />
            {STATE_TEXT[k]}
          </span>
        ))}
        <span>
          <i className="memo-s is-task" />
          في المطلوب دلوقتي
        </span>
      </div>
    </section>
  )
}

/** One line of money: what is owed for finished months, or how far the running one is (all details in «الحساب»). */
function StudentMoney({ student }: { student: Student }) {
  const { ledgers, loading } = useAccount()
  if (loading) return null
  const l = ledgers.find((x) => x.key === payerKey(student))
  if (!l) return null
  const run = l.running.find((p) => p.studentId === student.id)
  const due = l.due.filter((p) => p.studentId === student.id)
  const owed = due.reduce((n, p) => n + p.price - p.paid, 0)
  const text =
    owed > 0.5
      ? `عليه ${egp(owed)} عن ${lessonsWord(due.reduce((n, p) => n + p.n, 0))} خلصت`
      : run
        ? `شهره الماشي: ${toArabicDigits(run.n)} من ${toArabicDigits(run.size)} حصص من ${shortDate(run.start)}، والشهور اللي فاتت اتدفعت`
        : 'الشهور اللي خلصت اتدفعت'
  // Frozen at zero until «ابدأ حسابه».
  if (!student.ledgerFresh)
    return (
      <Link className="stu-money" to={`/academies/start?student=${student.id}`}>
        <span>
          <b>ابدأ حسابه</b>
          <br />
          <small>حسابه واقف على صفر. أول ما شهره الجديد يبدأ دوس «ابدأ»، والحساب يعدّ حصصه من اليوم ده.</small>
        </span>
        <span aria-hidden="true">‹</span>
      </Link>
    )
  return (
    <Link className="stu-money" to="/academies" aria-label={`الحساب: ${text}`}>
      <span>{text}</span>
      <span aria-hidden="true">‹</span>
    </Link>
  )
}

const gameDate = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** «الألعاب» in progress: the last games played in lessons, and the ayahs they showed need review. */
function GamesResults({ student, sessions }: { student: Student; sessions: Session[] }) {
  const played = sessions
    .flatMap((x) => (x.notes?.[student.id]?.games ?? []).map((g) => ({ ...g, date: x.date })))
    .sort((a, b) => b.at - a.at)
  if (!played.length)
    return (
      <Link className="card stu-money" to={`/games?student=${student.id}`}>
        <span>
          <b>الألعاب</b>
          <br />
          <small>لسه ما لعبش. العب معاه في الحصة على آياته.</small>
        </span>
        <span aria-hidden="true">‹</span>
      </Link>
    )
  const recent = played.slice(0, 5)
  const all = played.reduce((t, g) => ({ ok: t.ok + g.ok, total: t.total + g.ok + g.help + g.bad }), { ok: 0, total: 0 })
  const counts = new Map<string, number>()
  for (const g of played.slice(0, 20)) for (const r of g.review) counts.set(r, (counts.get(r) ?? 0) + 1)
  const weak = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  return (
    <section className="card stu-games" aria-label={`ألعاب ${student.name}`}>
      <div className="stu-games-head">
        <h2 className="stu-section-title">الألعاب</h2>
        <Link to={`/games?student=${student.id}`} className="btn btn-quiet btn-sm">
          العب
        </Link>
      </div>
      <p className="gm-hint">
        {played.length === 1 ? 'لعبة واحدة' : played.length === 2 ? 'لعبتين' : `${toArabicDigits(played.length)} ألعاب`}، والإجابات {toArabicDigits(all.total ? Math.round((all.ok / all.total) * 100) : 0)}٪ منها صح
      </p>
      <ul className="stu-games-list">
        {recent.map((g) => (
          <li key={g.at}>
            <span>
              <b>{g.title}</b>
              <small>{gameDate.format(new Date(`${g.date}T00:00:00Z`))}</small>
            </span>
            <span className="stu-games-score" aria-label={`${toArabicDigits(g.ok)} صح، ${toArabicDigits(g.help)} بمساعدة، ${toArabicDigits(g.bad)} غلط`}>
              ✅ {toArabicDigits(g.ok)}  🟡 {toArabicDigits(g.help)}  ❌ {toArabicDigits(g.bad)}
            </span>
          </li>
        ))}
      </ul>
      {weak.length > 0 && (
        <p className="gm-hint">
          محتاج يراجع من اللعب: <b>{weak.map(([r]) => r).join('، ')}</b>
        </p>
      )}
    </section>
  )
}

/** Points, level and badges, worked out from the lessons (see domain/rewards). */
function Rewards({ student, sessions, month }: { student: Student; sessions: Session[]; month: string }) {
  const all = pointsOf(sessions, student.id)
  const now = pointsOf(sessions, student.id, `${month}-01`, `${month}-31`)
  const lv = levelOf(all.total)
  const earned = new Map(badgesOf(sessions, student.id).map((b) => [b.id, b.date]))
  const parts = (Object.keys(PART_TEXT) as (keyof PointParts)[]).filter((k) => now.parts[k] > 0)
  return (
    <section className="card stu-rewards" aria-label={`نقاط ${student.name}`}>
      <div className="stu-rewards-head">
        <span className="stu-rewards-icon" aria-hidden="true">
          {lv.level.icon}
        </span>
        <div>
          <b>{lv.level.name}</b>
          <small>{toArabicDigits(all.total)} نقطة</small>
        </div>
      </div>
      {lv.next ? (
        <>
          <div className="stu-rewards-bar" role="progressbar" aria-valuenow={lv.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`للمستوى الجاي ${toArabicDigits(lv.pct)}٪`}>
            <i style={{ width: `${lv.pct}%` }} />
          </div>
          <p className="gm-hint">
            فاضله {toArabicDigits(lv.left)} نقطة على {lv.next.icon} «{lv.next.name}»
          </p>
        </>
      ) : (
        <p className="gm-hint">وصل لأعلى مستوى، ما شاء الله.</p>
      )}
      <p className="gm-hint">
        الشهر ده: <b>{toArabicDigits(now.total)} نقطة</b>
        {parts.length > 0 && ` (${parts.map((k) => `${PART_TEXT[k]} ${toArabicDigits(now.parts[k])}`).join('، ')})`}
      </p>
      <h3 className="stu-rewards-sub">
        الأوسمة: {toArabicDigits(earned.size)} من {toArabicDigits(BADGES.length)}
      </h3>
      <ul className="stu-badges">
        {BADGES.map((b) => {
          const date = earned.get(b.id)
          return (
            <li key={b.id} className={date ? 'is-on' : ''} title={b.hint} aria-label={`${b.title}: ${date ? 'اتاخد' : `لسه، ${b.hint}`}`}>
              <span aria-hidden="true">{b.icon}</span>
              <small>{b.title}</small>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
