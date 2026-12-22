import { useState } from 'react'
import { Link } from 'react-router'
import { MonthNav, RatingBar } from '../../components/RatingBar'
import { PageHeader } from '../../components/PageHeader'
import { useGroups, useSessions, useStudents } from '../../data/data'
import { monthSize } from '../../domain/dues'
import { attendanceRating, cumulativeLevel, extraWord, gradeOf, lessonsWord, levelHistory, levelRating, mistakesWord, monthLessons, progressOf, rank } from '../../domain/ratings'
import { pointsOf, levelOf } from '../../domain/rewards'
import { monthLabel, weekStart } from '../../domain/schedule'
import { useClock } from '../../lib/clock'
import { toArabicDigits } from '../../lib/format'

type Tab = 'points' | 'attendance' | 'level' | 'progress'
const TABS: { id: Tab; label: string }[] = [
  { id: 'points', label: 'النقاط' },
  { id: 'attendance', label: 'الحضور' },
  { id: 'level', label: 'المستوى' },
  { id: 'progress', label: 'التطور' },
]

/** Route: /ratings — the same ranking on its own page (old links). */
export function RatingsScreen() {
  return (
    <>
      <PageHeader title="الترتيب" subtitle="ترتيب الطلاب كل شهر، وتطور مستوى كل طالب شهر بشهر" />
      <Ranking />
    </>
  )
}

/** Students ranked by attendance and by level each month, and each one's progress (also the «الترتيب» tab of «الطلاب»). */
export function Ranking() {
  const { today } = useClock()
  const thisMonth = today.slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const [tab, setTab] = useState<Tab>('points')
  const [week, setWeek] = useState(false)
  const { items: students, loading } = useStudents()
  const { items: sessions, loading: l2 } = useSessions()
  const { items: groups, loading: l3 } = useGroups()
  if (loading || l2 || l3) return null

  // Everyone with lessons recorded in the month, even if they left since.
  const people = students

  const attendance = rank(
    people.flatMap((s) => {
      const r = attendanceRating(sessions, s.id, month)
      if (!r) return []
      // Out of the student's package (as in the dues and on their page); the order is by commitment so far.
      const m = monthLessons(groups, sessions, s.id, month, monthSize(s, groups, today))!
      const detail = [
        `حضر ${toArabicDigits(m.present)} من ${lessonsWord(m.planned)}`,
        m.extra && extraWord(m.extra),
        m.absent && `غاب ${toArabicDigits(m.absent)}`,
        m.excused && `اعتذر ${toArabicDigits(m.excused)}`,
        m.left && `${month < thisMonth ? 'ناقص' : 'لسه'} ${toArabicDigits(m.left)}`,
      ]
        .filter(Boolean)
        .join('، ')
      return [{ id: s.id, name: s.name, value: r.pct, then: r.present, bar: Math.round((m.present / m.planned) * 100), detail }]
    }),
  )
  const level = rank(
    people.flatMap((s) => {
      const r = levelRating(sessions, s.id, month)
      return r ? [{ id: s.id, name: s.name, value: r.pct, then: r.lessons, grade: gradeOf(r.pct), detail: `${mistakesWord(r.mistakes)} في ${lessonsWord(r.lessons)}` }] : []
    }),
  )
  const progress = people
    .flatMap((s) => {
      const p = progressOf(sessions, s.id, month)
      return p ? [{ s, p, history: levelHistory(sessions, s.id, month), total: cumulativeLevel(sessions, s.id, month)! }] : []
    })
    .sort((a, b) => b.p.change - a.p.change || a.s.name.localeCompare(b.s.name, 'ar'))

  // Points: this week (from Saturday) or the chosen month; the level is from all the points so far.
  const from = week ? weekStart(today) : `${month}-01`
  const to = week ? today : `${month}-31`
  const pts = people.flatMap((s) => {
    const p = pointsOf(sessions, s.id, from, to)
    if (!p.total) return []
    const all = pointsOf(sessions, s.id).total
    const lv = levelOf(all).level
    return [{ id: s.id, name: s.name, value: p.total, then: 0, grade: `${lv.icon} ${lv.name}`, detail: `من الأول: ${toArabicDigits(all)} نقطة`, text: `${toArabicDigits(p.total)} نقطة` }]
  })
  const top = Math.max(1, ...pts.map((r) => r.value))
  const points = rank(pts).map((r) => ({ ...r, bar: Math.round((r.value / top) * 100) }))

  const rows: ((typeof attendance)[number] & { grade?: string; bar?: number; text?: string })[] = tab === 'points' ? points : tab === 'attendance' ? attendance : level.map((r) => ({ ...r, bar: r.value }))
  // Everyone sharing first place: say why, instead of a list of «١».
  const allTied = rows.length > 1 && rows.every((r) => r.place === 1)

  return (
    <>
      <section className="card ratings" aria-label="الترتيب">
        {!(tab === 'points' && week) && <MonthNav month={month} max={thisMonth} onChange={setMonth} />}
        <div className="segmented" role="radiogroup" aria-label="نوع التقييم">
          {TABS.map((t) => (
            <label key={t.id} className="segment">
              <input type="radio" name="rating-tab" checked={tab === t.id} onChange={() => setTab(t.id)} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>

        {tab !== 'progress' && (
          <>
            <p className="field-hint">
              {tab === 'points'
                ? 'النقاط من الحصص: الحضور ٥، كل آية جديدة ٢، الواجب ١٠ (أو ٥ لو جزء منه)، ممتاز ١٥ وجيد جدًا ١٠ وجيد ٥، وفي الألعاب كل إجابة صح ٢ وبمساعدة ١.'
                : tab === 'attendance'
                ? 'النسبة = اللي حضره من باقة شهره (٤ أسابيع: حصتين في الأسبوع = ٨)، فبتزيد مع كل حصة. الترتيب بالالتزام: الأقل غياب واعتذار الأول، ولو اتساووا اللي حضر أكتر.'
                : 'كل حصة ليها درجة من ١٠٠: نصها من تقييمك (ممتاز ١٠٠، جيد جدًا ٨٥، جيد ٧٠، محتاج مراجعة ٥٠) ونصها من الغلطات (كل غلطة تنقص ١٠). المعدل = متوسط حصص الشهر.'}
            </p>
            {tab === 'points' && (
              <div className="segmented" role="radiogroup" aria-label="الفترة">
                <label className="segment">
                  <input type="radio" name="points-period" checked={week} onChange={() => setWeek(true)} />
                  <span>الأسبوع ده</span>
                </label>
                <label className="segment">
                  <input type="radio" name="points-period" checked={!week} onChange={() => setWeek(false)} />
                  <span>{monthLabel(month)}</span>
                </label>
              </div>
            )}
            {allTied && <p className="rank-tie">كلهم متساويين لحد دلوقتي، والترتيب هيبان لما تتسجل حصص أكتر.</p>}
            {rows.length === 0 ? (
              <p className="field-hint">{tab === 'points' ? 'مفيش نقاط في الفترة دي لسه.' : 'مفيش حصص متسجلة في الشهر ده.'}</p>
            ) : (
              <ol className="rank-list" aria-label={tab === 'points' ? 'ترتيب النقاط' : tab === 'attendance' ? 'ترتيب الحضور' : 'ترتيب المستوى'}>
                {rows.map((r) => (
                  <li key={r.id} className={`rank-row${r.place <= 3 ? ` is-top is-top-${r.place}` : ''}`}>
                    <span className="rank-place">{toArabicDigits(r.place)}</span>
                    <div className="rank-body">
                      <div className="rank-top">
                        <Link to={`/students/${r.id}`} className="rank-name">
                          {r.name}
                        </Link>
                        {r.grade && <span className="tag">{r.grade}</span>}
                      </div>
                      <RatingBar pct={r.bar ?? r.value} by={tab === 'points' ? (r.bar ?? 0) : r.value} label={r.detail} text={r.text} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}

        {tab === 'progress' &&
          (progress.length === 0 ? (
            <p className="field-hint">مفيش حصص متسجلة لسه.</p>
          ) : (
            <ul className="progress-list" aria-label="تطور الطلاب">
              {progress.map(({ s, p, history, total }) => (
                <li key={s.id} className="progress-row">
                  <div className="progress-head">
                    <Link to={`/students/${s.id}`} className="rank-name">
                      {s.name}
                    </Link>
                    <span className={`tag ${p.change > 0 ? 'tag-good' : p.change < 0 ? 'tag-warn' : ''}`}>
                      {p.change > 0 ? `+${toArabicDigits(p.change)}٪` : p.change < 0 ? `−${toArabicDigits(-p.change)}٪` : 'زي ما هو'}
                    </span>
                  </div>
                  <p className="progress-total">
                    المعدل التراكمي:{' '}
                    <b>
                      {toArabicDigits(total.pct)}٪ ({gradeOf(total.pct)})
                    </b>{' '}
                    من {toArabicDigits(total.lessons)} حصة
                  </p>
                  <p className="progress-text">
                    معدل أول شهر ({monthLabel(p.first.month)}): <b>{toArabicDigits(p.first.pct)}٪</b>
                    <br />
                    معدل آخر شهر ({monthLabel(p.last.month)}): <b>{toArabicDigits(p.last.pct)}٪</b>
                  </p>
                  <div className="level-months" aria-label={`مستوى ${s.name} شهر بشهر`}>
                    {history.map((h) => (
                      <div key={h.month} className="level-month" title={`${monthLabel(h.month)}: ${h.level.pct}٪`}>
                        <span className="level-col" style={{ height: `${Math.max(4, h.level.pct)}%` }}>
                          <b>{toArabicDigits(h.level.pct)}</b>
                        </span>
                        <small>{monthLabel(h.month).split(' ')[0]}</small>
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </>
  )
}
