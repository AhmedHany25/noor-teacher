import { attendanceChanges } from '../domain/lessonLog'
import type { Session } from '../domain/attendance'
import type { Repos } from './repos'

/**
 * The repos, with every change to a recorded lesson's attendance written to the lesson log — wherever in the
 * app it is made (the lesson, Today, the schedule, the attendance list). A lesson recorded the first time is
 * not a change.
 */
export function withLessonLog(repos: Repos, now: () => number = Date.now): Repos {
  const known = new Map<string, Session>()
  // Keeps the lessons as they are, to compare a write with (the listener is shared with the app's own).
  repos.sessions.subscribe(
    (list) => {
      known.clear()
      for (const s of list) known.set(s.id, s)
    },
    () => {},
  )
  const log = (id: string, after: Pick<Session, 'attendance'> | undefined) => {
    const before = known.get(id)
    for (const c of attendanceChanges(before, after, now())) repos.lessonLog.create(c)
    if (before) {
      if (after) known.set(id, { ...before, ...after })
      else known.delete(id)
    }
  }
  const s = repos.sessions
  return {
    ...repos,
    sessions: {
      ...s,
      put: (id, input) => {
        log(id, input)
        s.put(id, input)
      },
      update: (id, input) => {
        log(id, input)
        s.update(id, input)
      },
      patch: (id, fields) => {
        if (fields.attendance) log(id, { attendance: fields.attendance })
        s.patch(id, fields)
      },
      remove: (id) => {
        log(id, undefined)
        s.remove(id)
      },
    },
  }
}
