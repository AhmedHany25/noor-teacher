import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PlusIcon, WhatsAppIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { useAcademies, useGroups, useSessions, useStudents } from '../../data/data'
import { useMissedLessons } from '../../data/useMissed'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { nextLessonOf, owedLessons, whenText } from '../../domain/dayPlan'
import { monthSize } from '../../domain/dues'
import { missingTasks } from '../../domain/notes'
import { addDays } from '../../domain/schedule'
import { monthLessons } from '../../domain/ratings'
import { normalizeArabic, whatsappNumber, type Student } from '../../domain/student'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'
import { pauseText } from '../../domain/studentExit'
import { useEntryState } from '../../lib/navigation'
import { Ranking } from '../ratings/RatingsScreen'

type Status = 'active' | 'stopped'
const isOn = (s: Student, st: Status) => (st === 'active' ? s.status === 'active' : s.status !== 'active')

/** Route: /students — every student once, with what needs the teacher; «الترتيب» is the second tab (?tab=rank). */
export function StudentsScreen() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'rank' ? 'rank' : 'list'
  const find = params.has('find')
  const { today, nowTime } = useClock()
  const { items: students, loading } = useStudents()
  const { items: academies } = useAcademies()
  const { items: groups } = useGroups()
  const { items: sessions } = useSessions()
  const { missed } = useMissedLessons()
  const [status, setStatus] = useEntryState<Status>('status', 'active')
  const [payer, setPayer] = useEntryState<string>('payer', 'all') // all | private | academies | <academy id>
  const [query, setQuery] = useEntryState('query', '')

  const counts = useMemo(() => ({ active: students.filter((s) => isOn(s, 'active')).length, stopped: students.filter((s) => isOn(s, 'stopped')).length }), [students])
  const owed = useMemo(() => owedLessons(groups, sessions, today), [groups, sessions, today])
  // Came lately and were given nothing for the next lesson.
  const noTask = useMemo(() => new Set(missingTasks(sessions, students, addDays(today, -7), today).map((x) => x.student.id)), [sessions, students, today])
  const month = today.slice(0, 7)

  const shown = useMemo(() => {
    const q = normalizeArabic(query)
    return students
      .filter((s) => isOn(s, status))
      .filter((s) => (payer === 'all' ? true : payer === 'private' ? !s.academyId : payer === 'academies' ? !!s.academyId : s.academyId === payer))
      .filter((s) => !q || normalizeArabic(s.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  }, [students, status, payer, query])

  const academyName = (id: string | null) => (id ? (academies.find((a) => a.id === id)?.name ?? 'أكاديمية محذوفة') : 'خصوصي')
  const usedAcademies = academies.filter((a) => students.some((s) => s.academyId === a.id))

  const header = (
    <PageHeader
      title="الطلاب"
      action={
        <Link to="/students/new" className="icon-btn" aria-label="إضافة طالب">
          <PlusIcon />
        </Link>
      }
    />
  )
  const tabs = (
    <div className="seg-tabs" role="tablist" aria-label="الطلاب">
      <button type="button" role="tab" aria-selected={tab === 'list'} onClick={() => setParams({}, { replace: true })}>
        الطلاب
      </button>
      <button type="button" role="tab" aria-selected={tab === 'rank'} onClick={() => setParams({ tab: 'rank' }, { replace: true })}>
        الترتيب
      </button>
    </div>
  )

  if (loading) return header
  if (students.length === 0) {
    return (
      <>
        {header}
        <section className="empty">
          <h2>أضف أول طالب</h2>
          <p>سجّل اسم الطالب ورقم ولي أمره وجهة الدفع، وبعدها تقدر تضيفه لحلقة وتسجّل حضوره.</p>
          <Link to="/students/new" className="btn btn-primary">
            إضافة طالب
          </Link>
        </section>
      </>
    )
  }

  return (
    <>
      {header}
      {tabs}
      {tab === 'rank' ? (
        <Ranking />
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="حالة الطالب">
            {(['active', 'stopped'] as Status[]).map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === 'active' ? 'نشط' : 'واقف'} {toArabicDigits(counts[s])}
              </button>
            ))}
          </div>
          <div className="chip-row" role="group" aria-label="جهة الدفع">
            <button type="button" className="chip" aria-pressed={payer === 'all'} onClick={() => setPayer('all')}>
              كل الجهات
            </button>
            <button type="button" className="chip" aria-pressed={payer === 'private'} onClick={() => setPayer('private')}>
              خصوصي
            </button>
            {usedAcademies.length > 0 && (
              <select
                className={`chip chip-select${payer !== 'all' && payer !== 'private' ? ' is-on' : ''}`}
                aria-label="الأكاديمية"
                value={payer !== 'all' && payer !== 'private' ? payer : ''}
                onChange={(e) => setPayer(e.target.value || 'all')}
              >
                <option value="">الأكاديميات</option>
                {usedAcademies.length > 1 && <option value="academies">كل الأكاديميات</option>}
                {usedAcademies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <input type="search" className="search" placeholder="دوّر بالاسم" aria-label="دوّر بالاسم" autoFocus={find} value={query} onChange={(e) => setQuery(e.target.value)} />

          {shown.length === 0 ? (
            <p className="list-empty">{query ? 'مفيش طالب بالاسم ده.' : status === 'active' ? 'مفيش طلاب نشطين هنا.' : 'مفيش طلاب واقفين.'}</p>
          ) : (
            <ul className="card stu-list" aria-label="قائمة الطلاب">
              {shown.map((s) => {
                const wa = s.guardianPhone ? whatsappNumber(s.guardianPhone, s.timeZone, DEFAULT_TIME_ZONE) : null
                const next = s.status === 'active' ? nextLessonOf(groups, sessions, s.id, today, nowTime) : undefined
                const mine = groups.filter((g) => g.studentIds.includes(s.id)).map((g) => g.id)
                const unrecorded = s.status === 'active' && missed.some((o) => mine.includes(o.groupId))
                const makeup = s.status === 'active' && owed.some((o) => mine.includes(o.groupId) && o.why === 'teacher' && !o.noMakeup)
                const m = s.status === 'active' ? monthLessons(groups, sessions, s.id, month, monthSize(s, groups, today)) : undefined
                return (
                  <li key={s.id} className="stu-row">
                    <Link to={`/students/${s.id}`} className="stu-main">
                      <span className="stu-name">
                        {s.name}
                        {unrecorded && <span className="tag tag-warn">ناقص تسجيل</span>}
                        {makeup && <span className="tag tag-warn">تعويض عليك</span>}
                        {noTask.has(s.id) && <span className="tag tag-warn">مالوش مطلوب</span>}
                      </span>
                      <span className="stu-meta">
                        {academyName(s.academyId)}
                        {next ? `، الجاية ${whenText(next, today)}` : s.status !== 'active' ? `، ${pauseText(s, longDate)}` : ''}
                      </span>
                    </Link>
                    {m && m.planned > 0 && (
                      <span className="stu-count">
                        حضر {toArabicDigits(m.present)} من {toArabicDigits(m.planned)}
                      </span>
                    )}
                    {wa && (
                      <a className="stu-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`واتساب ولي أمر ${s.name}`}>
                        <WhatsAppIcon />
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </>
  )
}
