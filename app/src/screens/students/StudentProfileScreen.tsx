import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { TaskBox } from '../../components/TaskBox'
import { PageHeader } from '../../components/PageHeader'
import { MonthNav, RatingBar } from '../../components/RatingBar'
import { useAcademies, useGroups, useSessions, useStudents } from '../../data/data'
import { STATUS_TEXT } from '../../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { DEFAULT_BASE_CURRENCY, monthSize, type DuesInput } from '../../domain/dues'
import { payerKey } from '../../domain/dues'
import { egp, lessonsWord, shortDate, useAccount } from '../account/useAccount'
import { encodePlan, planFor } from '../../domain/games'
import { RATING_TEXT } from '../../domain/notes'
import { studentProgress } from '../../domain/progress'
import { rangeText, surahName } from '../../domain/quran'
import { cumulativeLevel, gradeOf, levelRating, monthLessons } from '../../domain/ratings'
import { LessonsBar } from '../../components/LessonsBar'
import { addDays, addMonths, monthLabel, scheduleText } from '../../domain/schedule'
import { STATUS_LABELS, whatsappNumber, type Student } from '../../domain/student'
import { groupEnded } from '../../domain/studentExit'
import { useClock } from '../../lib/clock'
import { longDate, toArabicDigits } from '../../lib/format'

const RECENT = 10

/** Route: /students/:id — the student's file: progress, homework, mistakes, lessons. */
export function StudentProfileScreen() {
  const { id = '' } = useParams()
  const { today } = useClock()
  const { items: students, loading } = useStudents()
  const { items: academies } = useAcademies()
  const { items: groups } = useGroups()
  const { items: sessions, loading: l2 } = useSessions()
  const [month, setMonth] = useState(today.slice(0, 7))
  if (loading || l2) return null

  const s = students.find((x) => x.id === id)
  if (!s) {
    return (
      <section className="empty card">
        <h2>الطالب غير موجود</h2>
        <p>
          <Link to="/students">ارجع لقائمة الطلاب</Link>
        </p>
      </section>
    )
  }

  const p = studentProgress(sessions, s.id, today.slice(0, 7))
  // After today's lesson, what matters is the next one.
  const taskDate = sessions.some((x) => x.date === today && x.attendance[s.id]) ? addDays(today, 1) : today
  const payer = s.academyId ? (academies.find((a) => a.id === s.academyId)?.name ?? 'أكاديمية') : 'خصوصي'
  const myGroups = groups.filter((g) => !groupEnded(g, today) && !g.trial && g.studentIds.includes(s.id))
  const wa = s.guardianPhone ? whatsappNumber(s.guardianPhone, s.timeZone, DEFAULT_TIME_ZONE) : null

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={
          <>
            <span>{payer}</span>
            <span>{STATUS_LABELS[s.status]}</span>
          </>
        }
        action={
          <Link to={`/students/${s.id}/edit`} className="btn btn-gold">
            تعديل البيانات
          </Link>
        }
      />

      <StudentRatings student={s} month={month} today={today} onMonth={setMonth} input={{ students, academies, groups, sessions, baseCurrency: DEFAULT_BASE_CURRENCY }} />

      <div className="profile-actions">
        {wa && (
          <a className="btn btn-quiet btn-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
            واتساب ولي الأمر
          </a>
        )}
        <Link className="btn btn-quiet" to={`/mushaf?student=${s.id}&s=${p.lastPosition?.s ?? 1}${p.lastPosition ? `&a=${p.lastPosition.a}` : ''}`}>
          المصحف بأخطائه
        </Link>
        <Link className="btn btn-quiet" to={`/mistakes?student=${s.id}`}>
          سجل الأخطاء
        </Link>
        <Link className="btn btn-quiet" to={`/board/${s.id}`}>
          السبورة
        </Link>
        <Link className="btn btn-quiet" to={`/groups/new?student=${s.id}`}>
          حلقة جديدة
        </Link>
      </div>

      <div className="card task-card">
        <TaskBox student={s} sessions={sessions} date={taskDate} title="المطلوب للحصة الجاية" />
      </div>

      <GamesCard name={s.name} plan={planFor(s.name, sessions, s.id)} phone={wa} />

      {p.repeated.length > 0 && (
        <section className="lesson-section card" aria-label="مواضع تحتاج مراجعة">
          <h2 className="lesson-section-title">مواضع تحتاج مراجعة</h2>
          <ul className="mistake-list">
            {p.repeated.map((m) => (
              <li key={`${m.s}:${m.a}`} className="mistake">
                <Link to={`/mushaf?student=${s.id}&s=${m.s}&a=${m.a}`}>
                  {surahName(m.s)} {toArabicDigits(m.a)}
                </Link>
                <span className="tag tag-warn">{toArabicDigits(m.count)} مرات</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {myGroups.length > 0 && (
        <section className="lesson-section card" aria-label="الحلقات">
          <h2 className="lesson-section-title">الحلقات</h2>
          <ul className="plain-list">
            {myGroups.map((g) => (
              <li key={g.id}>
                <Link to={`/groups/${g.id}`}>{scheduleText(g.slots)}</Link>
                <span className="field-hint"> ({toArabicDigits(g.durationMin)} دقيقة)</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="lesson-section card" aria-label="آخر الحصص">
        <h2 className="lesson-section-title">آخر الحصص</h2>
        {p.recent.length === 0 ? (
          <p className="field-hint">مفيش حصص متسجلة لسه.</p>
        ) : (
          <ul className="history">
            {p.recent.slice(0, RECENT).map((x) => {
              const st = x.attendance[s.id]?.status
              const n = x.notes?.[s.id]
              return (
                <li key={x.id}>
                  <Link to={`/lessons/${x.groupId}/${x.date}`} className="history-link">
                    <span className="history-date">{longDate(x.date)}</span>
                    <span className="history-body">
                      {st && <span className={`tag att-tag-${st}`}>{STATUS_TEXT[st]}</span>}
                      {n?.memorized && <span>حفظ: {rangeText(n.memorized)}</span>}
                      {n?.reviewed && <span>مراجعة: {rangeText(n.reviewed)}</span>}
                      {n?.rating && <span>{RATING_TEXT[n.rating]}</span>}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}

/** The month's attendance, level and dues for one student, with the level's change since the first month. */
function StudentRatings({ student, month, today, onMonth, input }: { student: Student; month: string; today: string; onMonth: (m: string) => void; input: DuesInput }) {
  const lessons = monthLessons(input.groups, input.sessions, student.id, month, monthSize(student, input.groups, today))
  const max = today.slice(0, 7)
  const level = levelRating(input.sessions, student.id, month)
  const before = levelRating(input.sessions, student.id, addMonths(month, -1))
  const total = cumulativeLevel(input.sessions, student.id, month)
  return (
    <section className="card student-ratings" aria-label={`تقييم ${student.name}`}>
      <MonthNav month={month} max={max} onChange={onMonth} />
      <div className="student-rating">
        <h3>الحصص والحضور</h3>
        {lessons ? <LessonsBar l={lessons} past={month < max} /> : <p className="field-hint">مفيش حصص في الشهر ده.</p>}
      </div>
      <div className="student-rating">
        <h3>مستوى الشهر</h3>
        {level ? (
          <>
            <RatingBar pct={level.pct} label={`${gradeOf(level.pct)} · ${toArabicDigits(level.mistakes)} غلطة في ${toArabicDigits(level.lessons)} حصة`} />
            {total && (
              <p className="progress-total">
                المعدل التراكمي من أول حصة:{' '}
                <b>
                  {toArabicDigits(total.pct)}٪ ({gradeOf(total.pct)})
                </b>{' '}
                من {toArabicDigits(total.lessons)} حصة
              </p>
            )}
            {before && (
              <p className="field-hint">
                الشهر اللي فات ({monthLabel(addMonths(month, -1))}) كان {toArabicDigits(before.pct)}٪، والشهر ده {toArabicDigits(level.pct)}٪ (
                {level.pct > before.pct ? `اتحسن ${toArabicDigits(level.pct - before.pct)}` : level.pct < before.pct ? `نزل ${toArabicDigits(before.pct - level.pct)}` : 'زي ما هو'}
                )
              </p>
            )}
            <p className="field-hint">مستوى الشهر = متوسط درجات حصصه (التقييم والأخطاء). المعدل التراكمي = متوسط كل حصصه من أول حصة.</p>
          </>
        ) : (
          <p className="field-hint">محضرش حصص في الشهر ده.</p>
        )}
      </div>
      <StudentMoney student={student} />
    </section>
  )
}

/** Send the student a link to two games built from their latest passages and mistakes. */
function GamesCard({ name, plan, phone }: { name: string; plan: ReturnType<typeof planFor>; phone: string | null }) {
  if (!plan) return null
  const link = `${window.location.origin}/play#${encodePlan(plan)}`
  const message = `السلام عليكم، دي ألعاب على حفظ ${plan.n} (كمّل الآية ورتّب الكلمات). يلعبها من اللينك ده ويبعتلي النتيجة:
${link}`
  return (
    <section className="lesson-section card" aria-label="ألعاب للطالب">
      <h2 className="lesson-section-title">ألعاب لـ{name}</h2>
      <p className="field-hint">
        من {plan.p.map(([su, f, t]) => `${surahName(su)} ${toArabicDigits(f)}–${toArabicDigits(t)}`).join('، ')}
        {plan.m.length > 0 && `، والآيات اللي بيغلط فيها بتتكرر أكتر`}.
      </p>
      <div className="profile-actions">
        <a className="btn btn-primary btn-wa" href={`https://wa.me/${phone ?? ''}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          ابعت اللعبة واتساب
        </a>
        <a className="btn btn-quiet" href={link} target="_blank" rel="noreferrer">
          جرّبها هنا
        </a>
      </div>
    </section>
  )
}

/** One line of money: the student's running month, and what is owed for finished ones (all in «الحساب»). */
function StudentMoney({ student }: { student: Student }) {
  const { ledgers, loading } = useAccount()
  if (loading) return null
  const l = ledgers.find((x) => x.key === payerKey(student))
  if (!l) return null
  const run = l.running.find((p) => p.studentId === student.id)
  const due = l.due.filter((p) => p.studentId === student.id)
  const owed = due.reduce((n, p) => n + p.price - p.paid, 0)
  return (
    <div className="student-rating">
      <h3>الحساب</h3>
      <p className="field-hint">
        {run ? `شهره الماشي: ${toArabicDigits(run.n)} من ${toArabicDigits(run.size)} حصص، من ${shortDate(run.start)}.` : 'مفيش شهر ماشي.'}{' '}
        {owed > 0.5 ? `عليه ${egp(owed)} عن ${lessonsWord(due.reduce((n, p) => n + p.n, 0))} خلصت.` : 'الشهور اللي خلصت اتدفعت.'}{' '}
        <Link to="/academies">افتح الحساب</Link>
      </p>
    </div>
  )
}
