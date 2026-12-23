import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { useData } from '../data/data'
import type { Session } from '../domain/attendance'
import { TASK_PARTS, hasTask, suggestedStart, taskFor, type Task } from '../domain/notes'
import { rangeText, type Range } from '../domain/quran'
import type { Student } from '../domain/student'
import { draftOf, emptyDraft, rangeOf, type RangeDraft } from '../lib/rangeDraft'
import { RangeField } from './RangeField'

type Who = Pick<Student, 'id' | 'name' | 'task'>

/** What the student has to prepare for the lesson on `date`: a tap opens the place in the mushaf; it can be written here too. */
export function TaskBox({ student, sessions, date, title, onGo }: { student: Who; sessions: Session[]; date: string; title?: string; onGo?: (r: Range) => void }) {
  const { repos, notify } = useData()
  const [editing, setEditing] = useState(false)
  const task = taskFor(sessions, student, date)
  const lastMemorized = task
    ? undefined
    : sessions.filter((x) => x.date < date && x.notes?.[student.id]?.memorized).sort((x, y) => y.date.localeCompare(x.date))[0]?.notes?.[student.id].memorized

  const line = (label: string, r: Range) => {
    const inside = (
      <>
        <span>{label}</span> <b>{rangeText(r)}</b>
      </>
    )
    if (onGo)
      return (
        <button type="button" className="task-line" onClick={() => onGo(r)}>
          {inside}
        </button>
      )
    const q = new URLSearchParams({ student: student.id, s: String(r.from.s), a: String(r.from.a), ...(r.to.s === r.from.s ? { to: String(r.to.a) } : {}) })
    return (
      <Link className="task-line" to={`/mushaf?${q}`}>
        {inside}
      </Link>
    )
  }

  return (
    <section className="task-box" aria-label={`المطلوب من ${student.name}`}>
      {editing ? (
        <TaskEditor
          task={task ?? {}}
          start={draftOf(undefined, suggestedStart(sessions, student.id, date))}
          onCancel={() => setEditing(false)}
          onSave={(t) => {
            repos.students.patch(student.id, { task: { ...t, date } })
            setEditing(false)
            notify(`اتحفظ المطلوب من ${student.name}`)
          }}
        />
      ) : (
        <>
          {title && <h2>{title}</h2>}
          <div className="task-lines">
            {TASK_PARTS.map(([k, label]) => task?.[k] && <Fragment key={k}>{line(label, task[k])}</Fragment>)}
            {task?.text && <p className="task-line">{task.text}</p>}
            {lastMemorized && line('آخر حفظ', lastMemorized)}
            <button type="button" className="link-btn task-edit" aria-label={`${task ? 'تعديل' : 'اكتب'} المطلوب من ${student.name}`} onClick={() => setEditing(true)}>
              {task ? 'تعديل' : 'اكتب المطلوب'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** What to memorise, what to recite, and anything else in words. */
export function TaskEditor({ task, start = emptyDraft, onSave, onCancel }: { task: Task; start?: RangeDraft; onSave: (t: Task) => void; onCancel: () => void }) {
  const [first] = useState(() => (task.memorize || hasTask(task) ? draftOf(task.memorize) : start))
  const [mem, setMem] = useState(first)
  const [rec, setRec] = useState(() => draftOf(task.recite))
  const [far, setFar] = useState(() => draftOf(task.far))
  const [text, setText] = useState(task.text ?? '')
  const [error, setError] = useState('')

  function save() {
    const m = rangeOf(mem)
    const r = rangeOf(rec)
    const f = rangeOf(far)
    const bad = [m, r, f].find((x) => typeof x === 'string') as string | undefined
    // A surah picked without its ayahs would be lost silently (the place suggested at first is not the teacher's).
    const half = (!m && mem.fs && mem !== first) || (!r && rec.fs) || (!f && far.fs)
    if (bad || half) {
      setError(bad ?? 'اكتب من آية كام لآية كام، أو دوس «السورة كلها».')
      return
    }
    onSave({ ...(m ? { memorize: m as Range } : {}), ...(r ? { recite: r as Range } : {}), ...(f ? { far: f as Range } : {}), ...(text.trim() ? { text: text.trim() } : {}) })
  }

  return (
    <div className="task-editor">
      <RangeField legend="الجديد" value={mem} onChange={setMem} onRemove={() => setMem(emptyDraft)} />
      <RangeField legend="الماضي القريب" value={rec} onChange={setRec} onRemove={() => setRec(emptyDraft)} />
      <RangeField legend="الماضي البعيد" value={far} onChange={setFar} onRemove={() => setFar(emptyDraft)} />
      <label className="field">
        <span>حاجة تانية مطلوبة</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="مثل: نور البيان صفحة ٥" />
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={save}>
          حفظ المطلوب
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </div>
  )
}
