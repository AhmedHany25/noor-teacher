import { useState } from 'react'
import { Link } from 'react-router'
import { useData, useSessions, useStudents } from '../data/data'
import { missingTasks, suggestedStart, type LessonNote, type Task } from '../domain/notes'
import { addDays } from '../domain/schedule'
import { useClock } from '../lib/clock'
import { longDate, toArabicDigits } from '../lib/format'
import { draftOf } from '../lib/rangeDraft'
import { TaskEditor } from './TaskBox'

/** Students who came in the last week and were given no «المطلوب» for the next lesson: write it here, one by one. */
export function MissingTasksCard() {
  const { repos, notify } = useData()
  const { today } = useClock()
  const { items: sessions } = useSessions()
  const { items: students } = useStudents()
  const [open, setOpen] = useState<string | null>(null)
  const list = missingTasks(sessions, students, addDays(today, -7), today)
  if (!list.length) return null

  const when = (d: string) => (d === today ? 'حصة النهارده' : d === addDays(today, -1) ? 'حصة امبارح' : `حصة ${longDate(d)}`)

  return (
    <section className="card missing-tasks" aria-label="مطلوب ماتكتبش">
      <h2>
        مطلوب ماتكتبش <span className="tab-badge">{toArabicDigits(list.length)}</span>
      </h2>
      <p className="field-hint">حضروا ولسه ماكتبتش المطلوب منهم للحصة الجاية.</p>
      <ul>
        {list.map(({ student, session }) => (
          <li key={student.id}>
            <div className="mt-row">
              <Link to={`/students/${student.id}`}>
                <b>{student.name}</b>
              </Link>
              <small>{when(session.date)}</small>
              {open !== student.id && (
                <button type="button" className="btn btn-quiet" aria-label={`اكتب المطلوب من ${student.name}`} onClick={() => setOpen(student.id)}>
                  اكتب المطلوب
                </button>
              )}
            </div>
            {open === student.id && (
              <TaskEditor
                task={{}}
                start={draftOf(undefined, suggestedStart(sessions, student.id, addDays(session.date, 1)))}
                onCancel={() => setOpen(null)}
                onSave={(t: Task) => {
                  const old: LessonNote = session.notes?.[student.id] ?? {}
                  const { text, ...parts } = t
                  const note: LessonNote = { ...old, ...(Object.keys(parts).length ? { next: parts } : {}), ...(text ? { homework: text } : {}) }
                  repos.sessions.patch(session.id, { notes: { ...session.notes, [student.id]: note } })
                  setOpen(null)
                  notify(`اتحفظ المطلوب من ${student.name}`)
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
