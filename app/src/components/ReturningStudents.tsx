import { useData, useStudents } from '../data/data'
import { useClock } from '../lib/clock'
import { longDate } from '../lib/format'

/** Students stopped until a day that has come: one tap makes them active again (their lessons are back already). */
export function ReturningStudents() {
  const { repos, notify } = useData()
  const { today } = useClock()
  const { items: students } = useStudents()
  const back = students.filter((s) => s.status !== 'active' && !s.deletedAt && s.pausedUntil && s.pausedUntil <= today)
  if (!back.length) return null
  return (
    <section className="card missing-tasks" aria-label="راجعين من الوقف">
      <h2>راجعين من الوقف</h2>
      <ul>
        {back.map((s) => (
          <li key={s.id}>
            <div className="mt-row">
              <b>{s.name}</b>
              <small>كان راجع يوم {longDate(s.pausedUntil!)}</small>
              <button
                type="button"
                className="btn btn-quiet"
                aria-label={`رجّع ${s.name} نشط`}
                onClick={() => {
                  repos.students.patch(s.id, { status: 'active', pausedAt: undefined, pausedUntil: undefined })
                  notify(`${s.name} رجع نشط`)
                }}
              >
                رجّعه نشط
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
