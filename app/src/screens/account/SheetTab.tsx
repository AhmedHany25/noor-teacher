import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useData, useLessonLog, useSheet } from '../../data/data'
import { quickRecord, sessionId } from '../../domain/attendance'
import { attendanceWord, movesMoney } from '../../domain/lessonLog'
import type { PayerLedger } from '../../domain/ledger'
import { addMonths, time12, weekdayOf } from '../../domain/schedule'
import { countedByDay, monthDays, scheduledDays, sheetConflicts, sheetEntryId, sheetStart, type SheetConflict } from '../../domain/sheet'
import type { Student } from '../../domain/student'
import { toArabicDigits } from '../../lib/format'
import { downloadXlsx, type Cell } from '../../lib/xlsx'
import { lessonsWord, monthWord, shortDate, type useAccount } from './useAccount'

type Acc = ReturnType<typeof useAccount>

const DAY_LETTER = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']

/**
 * «الشيت»: the teacher's own record of the lessons each student took, marked by hand day by day like a paper
 * sheet. The account still counts the recorded lessons; the sheet checks them, and every day where the two
 * differ is listed with a way to put it right (record the lesson, open it, or correct the sheet).
 */
export function SheetTab({ acc, ledgers }: { acc: Acc; ledgers: PayerLedger[] }) {
  const { input, today } = acc
  const { repos, notify } = useData()
  const { items: entries } = useSheet()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [view, setView] = useState<'sheet' | 'changes'>('sheet')
  const days = monthDays(month)
  const [more, setMore] = useState(false)
  const start = sheetStart(entries)
  const wrap = useRef<HTMLDivElement>(null)
  // Open the sheet on today (or the month's start), not on its far end.
  useEffect(() => {
    const cell = wrap.current?.querySelector<HTMLElement>('th.is-today')
    cell?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [month, view])

  const counted = useMemo(() => countedByDay(ledgers.flatMap((l) => l.students), input.sessions, input.groups, month), [ledgers, input, month])
  const students = useMemo(
    () =>
      ledgers
        .flatMap((l) => l.students)
        .filter((s) => (s.status === 'active' && !s.deletedAt) || (counted.get(s.id)?.size ?? 0) > 0 || entries.some((e) => e.studentId === s.id && e.date.startsWith(month)))
        .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    [ledgers, counted, entries, month],
  )
  const planned = useMemo(() => new Map(students.map((s) => [s.id, scheduledDays(s.id, input.groups, month)])), [students, input.groups, month])
  const conflicts = useMemo(
    () => sheetConflicts({ students, sessions: input.sessions, groups: input.groups, entries, month, until: today }),
    [students, input, entries, month, today],
  )
  const sheetOf = (sid: string, d: string) => entries.find((e) => e.id === sheetEntryId(sid, d))?.count ?? 0
  const lessonsOf = (sid: string, d: string) => counted.get(sid)?.get(d) ?? 0

  function setSheet(sid: string, d: string, count: number) {
    if (count > 0) repos.sheet.put(sheetEntryId(sid, d), { studentId: sid, date: d, count, at: Date.now() })
    else repos.sheet.remove(sheetEntryId(sid, d))
  }
  function tap(sid: string, d: string) {
    const now = sheetOf(sid, d)
    setSheet(sid, d, now >= Math.max(1, lessonsOf(sid, d)) ? 0 : now + 1)
  }

  function exportSheet() {
    const head: Cell[] = ['الطالب', ...days.map((d) => Number(d.slice(8))), 'في الشيت', 'في الحصص']
    const rows: Cell[][] = [head]
    for (const s of students) {
      const marks = days.map((d) => sheetOf(s.id, d) || null)
      rows.push([s.name, ...marks, marks.reduce<number>((n, v) => n + (v ?? 0), 0), days.reduce((n, d) => n + lessonsOf(s.id, d), 0)])
    }
    downloadXlsx(`الشيت - ${monthWord(month)} ${month.slice(0, 4)}.xlsx`, `${monthWord(month)} ${month.slice(0, 4)}`, rows, [18, ...days.map(() => 4), 9, 9])
  }

  return (
    <>
      <div className="sh-bar">
        <div className="sh-month-nav" role="group" aria-label="الشهر">
          <button type="button" className="chip" aria-label="الشهر اللي قبله" onClick={() => setMonth((m) => addMonths(m, -1))}>
            ›
          </button>
          <b>
            {monthWord(month)} {toArabicDigits(Number(month.slice(0, 4)))}
          </b>
          <button type="button" className="chip" aria-label="الشهر اللي بعده" disabled={month >= today.slice(0, 7)} onClick={() => setMonth((m) => addMonths(m, 1))}>
            ‹
          </button>
        </div>
        <div className="sh-switch" role="group" aria-label="اعرض">
          <button type="button" className="chip" aria-pressed={view === 'sheet'} onClick={() => setView('sheet')}>
            الشيت
          </button>
          <button type="button" className="chip" aria-pressed={view === 'changes'} onClick={() => setView('changes')}>
            التعديلات
          </button>
        </div>
      </div>

      {view === 'changes' ? (
        <Changes acc={acc} students={students} />
      ) : (
        <>
          <p className="ac-note">علّم كل حصة الطالب خدها، بدوسة على اليوم. التطبيق بيقارن الشيت بالحصص المتسجلة، وأي يوم مختلف بيظهر تحت عشان تصلّحه.</p>
          <p className="sg-keys">
            <span>
              <i className="sg-cell is-ok">✓</i> في الشيت والحصص
            </span>
            <span>
              <i className="sg-cell is-sheet">✓</i> في الشيت بس
            </span>
            <span>
              <i className="sg-cell is-app">•</i> في الحصص بس
            </span>
            <span>
              <i className="sg-cell is-plan" /> عنده حصة في الجدول
            </span>
          </p>

          {students.length === 0 ? (
            <p className="card ac-ok">مفيش طلاب هنا.</p>
          ) : (
            <div className="card sg-wrap" ref={wrap}>
              <table className="sg">
                <thead>
                  <tr>
                    <th scope="col" className="sg-name">
                      الطالب
                    </th>
                    {days.map((d) => (
                      <th key={d} scope="col" className={d === today ? 'is-today' : ''}>
                        <small>{DAY_LETTER[weekdayOf(d)]}</small>
                        {toArabicDigits(Number(d.slice(8)))}
                      </th>
                    ))}
                    <th scope="col">المجموع</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => {
                    const total = days.reduce((n, d) => n + sheetOf(s.id, d), 0)
                    const app = days.reduce((n, d) => n + lessonsOf(s.id, d), 0)
                    return (
                      <tr key={s.id}>
                        <th scope="row" className="sg-name">
                          {s.name}
                        </th>
                        {days.map((d) => {
                          const sh = sheetOf(s.id, d)
                          const ap = lessonsOf(s.id, d)
                          const cls = sh && sh === ap ? 'is-ok' : sh ? 'is-sheet' : ap ? 'is-app' : planned.get(s.id)?.has(d) ? 'is-plan' : ''
                          const future = d > today
                          return (
                            <td key={d} className={d === today ? 'is-today' : ''}>
                              <button
                                type="button"
                                className={`sg-cell ${cls}`}
                                disabled={future}
                                onClick={() => tap(s.id, d)}
                                aria-label={`${s.name}، ${shortDate(d)}: ${sh ? `في الشيت ${lessonsWord(sh)}` : 'مش في الشيت'}${ap !== sh ? `، وفي الحصص ${ap ? lessonsWord(ap) : 'مفيش'}` : ''}`}
                              >
                                {sh > 1 ? toArabicDigits(sh) : sh ? '✓' : ap ? '•' : ''}
                              </button>
                            </td>
                          )
                        })}
                        <td className={`sg-total${total !== app ? ' is-diff' : ''}`}>
                          {toArabicDigits(total)}
                          {total !== app && <small> / {toArabicDigits(app)}</small>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="sg-hint">«المجموع»: في الشيت، وبعده (لو مختلف) في الحصص.</p>

          {!start ? (
            <p className="card ac-ok">ابدأ علّم الحصص في الشيت. المقارنة بالحصص بتبدأ من أول يوم تعلّم عليه، عشان الأيام اللي قبله ماتطلعش كلها مختلفة.</p>
          ) : (
            <h2 className="ac-title">{conflicts.length ? `مختلف بين الشيت والحصص (${toArabicDigits(conflicts.length)})` : 'الشيت والحصص متطابقين'}</h2>
          )}
          {start && conflicts.length === 0 ? (
            <p className="card ac-ok">من {shortDate(start)} لحد النهارده، كل اللي في الشيت هو اللي في الحصص.</p>
          ) : conflicts.length > 0 && (
            <ul className="card ac-plain sg-conflicts">
              {conflicts.slice(0, more ? undefined : 8).map((c) => (
                <ConflictRow key={`${c.studentId}-${c.date}`} c={c} acc={acc} onSheet={(n) => setSheet(c.studentId, c.date, n)} notify={notify} />
              ))}
            </ul>
          )}
          {conflicts.length > 8 && !more && (
            <button type="button" className="btn btn-quiet btn-block" onClick={() => setMore(true)}>
              اعرض الباقي ({toArabicDigits(conflicts.length - 8)})
            </button>
          )}

          {students.length > 0 && (
            <button type="button" className="btn btn-quiet btn-block" onClick={exportSheet}>
              نزّل الشيت Excel
            </button>
          )}
        </>
      )}
    </>
  )
}

function ConflictRow({ c, acc, onSheet, notify }: { c: SheetConflict; acc: Acc; onSheet: (n: number) => void; notify: (m: string) => void }) {
  const { repos } = useData()
  const { input } = acc
  const name = input.students.find((s) => s.id === c.studentId)?.name ?? ''
  const group = c.occ && input.groups.find((g) => g.id === c.occ!.groupId)
  const lessonHref = c.occ ? `/lessons/${c.occ.groupId}/${c.date}` : undefined
  // Recording from here only for a lesson of the student alone (a group lesson has others to mark).
  const canRecord = c.sheet > c.lessons && c.occ && !c.recorded && group && group.studentIds.length === 1 && c.lessons === 0

  const what =
    c.sheet > c.lessons
      ? c.lessons === 0
        ? c.recorded
          ? 'في الشيت حصة، وفي التطبيق متسجلة من غير ما تتحسب.'
          : c.occ
            ? 'في الشيت حصة، وفي التطبيق لسه ماتسجلتش.'
            : 'في الشيت حصة، ومفيش له حصة في الجدول اليوم ده.'
        : `في الشيت ${lessonsWord(c.sheet)}، وفي التطبيق ${lessonsWord(c.lessons)}.`
      : c.sheet === 0
        ? 'في التطبيق اتحسبت حصة، ومش في الشيت.'
        : `في التطبيق ${lessonsWord(c.lessons)}، وفي الشيت ${lessonsWord(c.sheet)}.`

  function record() {
    if (!c.occ || !group) return
    repos.sessions.put(sessionId(c.occ.groupId, c.date), quickRecord(c.occ, group, 'p', undefined, Date.now()))
    notify(`اتسجلت حصة ${name} ${shortDate(c.date)}: حضر`)
  }

  return (
    <li>
      <span>
        <b>
          {name}: {shortDate(c.date)}
          {c.occ ? `، ${time12(c.occ.time)}` : ''}
        </b>
        <small>{what}</small>
        <span className="sg-actions">
          {canRecord && (
            <button type="button" className="btn btn-primary btn-sm" onClick={record}>
              سجّلها حضر
            </button>
          )}
          {lessonHref && (
            <Link to={lessonHref} className="btn btn-quiet btn-sm">
              افتح الحصة
            </Link>
          )}
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => onSheet(c.lessons)}>
            {c.lessons === 0 ? 'شيلها من الشيت' : c.sheet === 0 ? 'ضيفها للشيت' : 'صحّح الشيت'}
          </button>
        </span>
      </span>
    </li>
  )
}

/** Every change made to a recorded lesson afterwards, newest first. */
function Changes({ acc, students }: { acc: Acc; students: Student[] }) {
  const { items: log } = useLessonLog()
  const ids = new Set(students.map((s) => s.id))
  const changes = log.filter((c) => ids.has(c.studentId)).sort((a, b) => b.at - a.at)
  const nameOf = (id: string) => acc.input.students.find((s) => s.id === id)?.name ?? 'طالب محذوف'
  return (
    <>
      <p className="ac-note">أي تغيير في حصة بعد ما اتسجلت بيتكتب هنا لوحده. «غيّر الفلوس» يعني الحصة بقت بتتحسب أو بطّلت تتحسب.</p>
      {changes.length === 0 ? (
        <p className="card ac-ok">مفيش تعديلات على حصص متسجلة.</p>
      ) : (
        <ul className="card ac-plain sh-changes">
          {changes.slice(0, 100).map((c) => (
            <li key={c.id}>
              <Link to={`/lessons/${c.groupId}/${c.date}`}>
                <span>
                  <b>
                    {nameOf(c.studentId)}: حصة {shortDate(c.date)}
                    {c.time ? `، ${time12(c.time)}` : ''}
                  </b>
                  <small>{c.to ? `من «${attendanceWord(c.from)}» لـ «${attendanceWord(c.to)}»` : `اتمسح تسجيلها (كانت «${attendanceWord(c.from)}»)`}</small>
                  <small>اتعدّلت {changeWhen(c.at)}</small>
                </span>
                {movesMoney(c) && <span className="tag ac-tag-old">غيّر الفلوس</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** «يوم ٢٠ ديسمبر الساعة ٤:٣٠ م» */
function changeWhen(at: number): string {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return `يوم ${shortDate(iso)} الساعة ${time12(`${p(d.getHours())}:${p(d.getMinutes())}`)}`
}
