import { Link } from 'react-router'
import { Avatar } from '../../components/Avatar'
import { useAcademies } from '../../data/data'
import { addDays, groupTitle, scheduleText, type Group } from '../../domain/schedule'
import type { Student } from '../../domain/student'
import { groupEnded } from '../../domain/studentExit'
import { longDate, toArabicDigits } from '../../lib/format'

/** «حلقاتي» inside the schedule: each group with who pays and its weekly times; a tap opens it to edit. */
export function GroupsList({ groups, students, today }: { groups: Group[]; students: Student[]; today: string }) {
  const { items: academies } = useAcademies()
  const live = groups.filter((g) => !groupEnded(g, today) && !g.trial)
  // A copy with a new time that hasn't started yet: shown under the group it replaces, not as its own row.
  const nextOf = (g: Group) =>
    g.endDate ? live.find((n) => n.id !== g.id && n.startDate > today && n.startDate === addDays(g.endDate!, 1) && n.studentIds.join() === g.studentIds.join()) : undefined
  const upcoming = new Set(
    live
      .map(nextOf)
      .filter((n): n is Group => !!n)
      .map((n) => n.id),
  )
  const active = live
    .filter((g) => !upcoming.has(g.id))
    .map((g) => ({ g, title: groupTitle(g, students) }))
    .sort((a, b) => a.title.localeCompare(b.title, 'ar'))
  const ended = groups.filter((g) => groupEnded(g, today) && !g.trial).length
  const payer = (id?: string) => {
    const s = students.find((x) => x.id === id)
    if (!s) return undefined
    return s.academyId ? academies.find((a) => a.id === s.academyId)?.name : 'خصوصي'
  }
  return (
    <details className="more card groups-in-schedule">
      <summary>حلقاتي ({toArabicDigits(active.length)})</summary>
      <div className="more-body">
        {active.length === 0 ? (
          <p className="field-hint">
            مفيش حلقات لسه. <Link to="/groups/new">أضف حلقة</Link>
          </p>
        ) : (
          <ul className="groups-mini" aria-label="الحلقات">
            {active.map(({ g, title }) => (
              <li key={g.id}>
                <Link to={`/groups/${g.id}`} className="groups-mini-row">
                  <Avatar name={students.find((s) => s.id === g.studentIds[0])?.name ?? title} />
                  <span className="groups-mini-text">
                    <b>{title}</b>
                    <small>
                      {scheduleText(g.slots)} · {toArabicDigits(g.durationMin)} دقيقة{payer(g.studentIds[0]) ? ` · ${payer(g.studentIds[0])}` : ''}
                    </small>
                    {nextOf(g) && (
                      <small className="groups-mini-next">
                        ← من {longDate(nextOf(g)!.startDate)}: {scheduleText(nextOf(g)!.slots)}
                      </small>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to="/groups/new" className="btn btn-quiet">
          + حلقة جديدة
        </Link>
        {ended > 0 && <p className="field-hint">{toArabicDigits(ended)} حلقة منتهية محفوظة في التاريخ.</p>}
      </div>
    </details>
  )
}
