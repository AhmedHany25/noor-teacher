import { Link } from 'react-router'
import { useAllStudents, useData, useGroups, useSessions } from '../data/data'
import { STATUS_TEXT, quickRecord, sessionId, type AttendanceStatus } from '../domain/attendance'
import { asOn, groupTitle, time12, type Occurrence } from '../domain/schedule'
import { longDate } from '../lib/format'

/**
 * Lessons whose time passed with nothing recorded: each with its date and time, a tap opens it, and حضر / غاب / اعتذر
 * record it at once. `showTitle` names the lesson (off on a student's own page, where it is them).
 */
export function MissedList({ lessons, showTitle = true }: { lessons: Occurrence[]; showTitle?: boolean }) {
  const { repos, notify } = useData()
  const { items: groups } = useGroups()
  const { items: students } = useAllStudents()
  const { items: sessions } = useSessions()
  const titleOf = (o: Occurrence) => {
    const g = groups.find((x) => x.id === o.groupId)
    return g ? groupTitle(asOn(g, o.date), students) : 'حلقة محذوفة'
  }
  function record(o: Occurrence, status: AttendanceStatus) {
    const g = groups.find((x) => x.id === o.groupId)
    if (!g) return
    const id = sessionId(o.groupId, o.date)
    repos.sessions.put(id, quickRecord(o, g, status, sessions.find((x) => x.id === id), Date.now()))
    notify(`${titleOf(o)}، ${longDate(o.date)}: ${STATUS_TEXT[status]}، اتحفظت`)
  }
  return (
    <ul className="card sched-list">
      {lessons.map((o) => {
        const name = showTitle ? titleOf(o) : longDate(o.date)
        return (
          <li key={`${o.groupId}-${o.date}-${o.time}`} className="sched-row sk-lesson">
            <Link to={`/lessons/${o.groupId}/${o.date}`}>
              <b>{name}</b>
              <small>{showTitle ? `${longDate(o.date)}، ${time12(o.time)}` : time12(o.time)}</small>
            </Link>
            <div className="sched-att" role="group" aria-label={`حضور ${showTitle ? `${name}، ${longDate(o.date)}` : name}`}>
              {(['p', 'a', 'e'] as const).map((k) => (
                <button key={k} type="button" className="btn btn-quiet" onClick={() => record(o, k)}>
                  {STATUS_TEXT[k]}
                </button>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
