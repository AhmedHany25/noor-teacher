import '../../styles/account.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useData } from '../../data/data'
import { rateText, sortAcademies } from '../../domain/academy'
import { sessionId } from '../../domain/attendance'
import { DEFAULT_TIME_ZONE } from '../../domain/countries'
import { finished, monthAccount, pastMonths, sumValue, type MonthLine, type PayerLedger, type Pkg } from '../../domain/ledger'
import { addMonths } from '../../domain/schedule'
import { whatsappNumber } from '../../domain/student'
import { toArabicDigits } from '../../lib/format'
import { SheetTab } from './SheetTab'
import { egp, lessonsWord, monthsWord, monthWord, shortDate, statementText, useAccount } from './useAccount'

type Acc = ReturnType<typeof useAccount>
type Tab = 'month' | 'past' | 'sheet' | 'academies'
/** 'all', 'private', 'academies', or one academy's id. */
type Filter = string

/**
 * Route: /academies — the account. A student's month is a number of lessons and is owed when it is done;
 * money pays the oldest months first. This month: what it should come to, now and old; who to receive from;
 * months still running. Then past months, and the academies.
 */
export function AccountScreen() {
  const acc = useAccount()
  const [tab, setTab] = useState<Tab>('month')
  const [filter, setFilter] = useState<Filter>('all')
  if (acc.loading) return null
  const { input, ledgers } = acc
  const hasPrivate = ledgers.some((l) => l.kind === 'private' && (l.packages.length || l.history.length))
  const academies = sortAcademies(input.academies).filter((a) => !a.archived)
  const keep = (payer: string): boolean => {
    const l = ledgers.find((x) => x.key === payer)
    if (filter === 'all') return true
    if (filter === 'private') return l?.kind === 'private'
    if (filter === 'academies') return l?.kind === 'academy'
    return payer === filter
  }
  const shown = ledgers.filter((l) => keep(l.key))
  const live = input.students.filter((s) => !s.deletedAt && s.status !== 'left')
  const liveCount = live.length
  const notFresh = live.filter((s) => !s.ledgerFresh).length
  if (input.academies.length === 0 && input.students.length === 0) {
    return (
      <>
        <PageHeader title="الحساب" />
        <section className="empty card">
          <h2>أضف الأكاديميات اللي بتشتغل معاها</h2>
          <p>لكل أكاديمية سعرها. الطلاب اللي مش تبع أكاديمية بيتحسبوا خصوصي.</p>
          <Link to="/academies/new" className="btn btn-primary">
            إضافة أكاديمية
          </Link>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="الحساب"
        action={
          <Link to="/payments/new" className="btn btn-gold">
            استلمت مبلغ
          </Link>
        }
      />

      {notFresh > 0 && (
        <Link to="/academies/start" className="ac-review">
          <b>ابدأ حساب كل طالب من أول شهره الجديد</b>
          <span>
            {notFresh === liveCount
              ? 'الحساب واقف على صفر لحد ما تبدأ. دوس «ابدأ» لكل طالب أول ما شهره الجديد يبدأ.'
              : `بدأت ${toArabicDigits(liveCount - notFresh)} من ${toArabicDigits(liveCount)}. اللي لسه ما بدأش مش داخل في الأرقام.`}
          </span>
        </Link>
      )}


      <div className="seg-tabs" role="tablist" aria-label="الحساب">
        {(
          [
            ['month', 'الشهر ده'],
            ['past', 'شهور فاتت'],
            ['sheet', 'الشيت'],
            ['academies', 'الأكاديميات'],
          ] as const
        ).map(([k, t]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {t}
          </button>
        ))}
      </div>

      {tab !== 'academies' && (
        <div className="ac-filter" role="group" aria-label="الجهة">
          <button type="button" className={`chip${filter === 'all' ? ' is-on' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            الكل
          </button>
          {hasPrivate && (
            <button type="button" className={`chip${filter === 'private' ? ' is-on' : ''}`} aria-pressed={filter === 'private'} onClick={() => setFilter('private')}>
              خصوصي
            </button>
          )}
          {academies.length > 0 && (
            <select
              aria-label="الأكاديميات"
              className={`chip ac-select${filter !== 'all' && filter !== 'private' ? ' is-on' : ''}`}
              value={filter === 'all' || filter === 'private' ? '' : filter}
              onChange={(e) => setFilter(e.target.value || 'all')}
            >
              <option value="">الأكاديميات</option>
              <option value="academies">كل الأكاديميات</option>
              {academies.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {tab === 'month' && <MonthTab acc={acc} ledgers={shown} keep={keep} />}
      {tab === 'past' && <PastTab acc={acc} ledgers={shown} />}
      {tab === 'sheet' && <SheetTab acc={acc} ledgers={shown} />}
      {tab === 'academies' && <AcademiesTab acc={acc} ledgers={ledgers} />}
    </>
  )
}

function MonthTab({ acc, ledgers, keep }: { acc: Acc; ledgers: PayerLedger[]; keep: (payer: string) => boolean }) {
  const { input, today, nowTime } = acc
  const { repos, notify } = useData()
  const [why, setWhy] = useState(false)
  const [show, setShow] = useState<'all' | 'new' | 'old'>('all')
  const [open, setOpen] = useState<string>()
  const [runOpen, setRunOpen] = useState(false)
  const month = today.slice(0, 7)
  const all = monthAccount({ ...input, month, nowTime })
  const f = (l: MonthLine[]) => l.filter((x) => keep(x.payer))
  const done = f(all.done)
  const un = f(all.unrecorded)
  const up = f(all.upcoming)
  const cx = f(all.cancelled)
  const ab = f(all.absent)
  const vDone = sumValue(done)
  const vUn = sumValue(un)
  const vUp = sumValue(up)
  const vShort = sumValue(cx) + sumValue(ab)
  const cur = vDone + vUn + vUp
  const isOld = (p: Pkg) => p.end < `${month}-01`
  const oldDue = ledgers.reduce((n, l) => n + l.debtLeft + l.due.filter(isOld).reduce((a, p) => a + p.price - p.paid, 0), 0)
  const received = ledgers.flatMap((l) => input.payments.filter((p) => p.payerKey === l.key && p.date.startsWith(month))).reduce((n, p) => n + p.amount, 0)
  const outside = ledgers.reduce((n, l) => n + l.owed, 0)
  const pct = (v: number) => `${cur + vShort ? (v / (cur + vShort)) * 100 : 0}%`

  const owing = ledgers
    .filter((l) => l.owed > 0.5)
    .map((l) => {
      const due = l.due.filter((p) => show === 'all' || (show === 'old') === isOld(p))
      const debt = show !== 'new' ? l.debtLeft : 0
      return { l, due, debt, amount: debt + due.reduce((a, p) => a + p.price - p.paid, 0) }
    })
    .filter((x) => x.amount > 0.5)
    .sort((a, b) => b.amount - a.amount)
  const nOld = ledgers.reduce((n, l) => n + l.due.filter(isOld).length + (l.debtLeft > 0 ? 1 : 0), 0)
  const nNew = ledgers.reduce((n, l) => n + l.due.filter((p) => !isOld(p)).length, 0)
  const running = ledgers.flatMap((l) => l.running)
  const clear = ledgers.filter((l) => l.owed <= 0.5 && !l.running.length && (l.academy ? !l.academy.archived : l.student?.status === 'active' && !l.student.deletedAt))

  function countIt(x: MonthLine) {
    const id = sessionId(x.groupId, x.date)
    const s = input.sessions.find((y) => y.id === id)
    const a = s?.attendance[x.studentId]
    if (!s || !a) return
    repos.sessions.patch(id, { attendance: { ...s.attendance, [x.studentId]: { ...a, billable: true } } })
    notify('الحصة بقت محسوبة')
  }

  function closeMonth(p: Pkg) {
    const s = input.students.find((x) => x.id === p.studentId)
    if (!s) return
    repos.students.patch(s.id, { cycleCuts: [...(s.cycleCuts ?? []), p.items.at(-1)!.key] })
    notify(`اتقفل شهر ${s.name} على ${lessonsWord(p.n)}`)
  }

  return (
    <>
      <section className="ac-hero" aria-label={`حساب ${monthWord(month)}`}>
        <h2>المفروض تكسب في {monthWord(month)}</h2>
        <p className="ac-big">{egp(cur + oldDue)}</p>
        <div className="ac-split">
          <div>
            <span>حالي، حصص {monthWord(month)}</span>
            <b>{egp(cur)}</b>
          </div>
          <div>
            <span>قديم، شهور خلصت قبله</span>
            <b>{egp(oldDue)}</b>
          </div>
        </div>
        <div className="ac-bar" role="img" aria-label={`حققت ${egp(vDone)}، ناقص تسجيل ${egp(vUn)}، جاي ${egp(vUp)}، عجز ${egp(vShort)}`}>
          <i className="b-done" style={{ width: pct(vDone) }} />
          <i className="b-un" style={{ width: pct(vUn) }} />
          <i className="b-up" style={{ width: pct(vUp) }} />
          <i className="b-short" style={{ width: pct(vShort) }} />
        </div>
        <ul className="ac-legend">
          <li>
            <i className="b-done" />
            حققت لحد النهارده
            <em>
              {egp(vDone)}، {lessonsWord(done.length)}
            </em>
          </li>
          {un.length > 0 && (
            <li>
              <i className="b-un" />
              ناقص تسجيل
              <em>
                {egp(vUn)}، {lessonsWord(un.length)}
              </em>
            </li>
          )}
          <li>
            <i className="b-up" />
            جاي
            <em>
              {egp(vUp)}، {lessonsWord(up.length)}
            </em>
          </li>
          <li>
            <i className="b-short" />
            عجز، مش داخل في المفروض
            <em>
              {egp(vShort)}، {lessonsWord(cx.length + ab.length)}
            </em>
          </li>
        </ul>
      </section>

      {un.length > 0 && (
        <Link to="/attendance?status=none&preset=month" className="ac-warn">
          {lessonsWord(un.length)} {un.length === 1 ? 'فاتت ومتسجلتش' : 'فاتوا ومتسجلوش'}، سجّلها عشان تتحسب
        </Link>
      )}

      {cx.length + ab.length > 0 && (
        <section className="card ac-fold">
          <button type="button" className="ac-fold-head" aria-expanded={why} onClick={() => setWhy(!why)}>
            <span>ليه العجز؟</span>
            <small>
              {lessonsWord(cx.length + ab.length)}، {egp(vShort)}
            </small>
          </button>
          {why && (
            <div className="ac-why">
              {cx.length > 0 && (
                <>
                  <h3>اتلغت ولسه ماتعوضتش</h3>
                  <ul>
                    {cx.map((x) => (
                      <li key={`${x.groupId}${x.date}${x.studentId}`}>
                        <span>
                          {x.name}، {shortDate(x.date)}
                        </span>
                        <span className="ac-val">{egp(x.value)}</span>
                        <Link className="btn btn-quiet btn-sm" to={`/lessons/${x.groupId}/${x.date}`}>
                          افتحها
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {ab.length > 0 && (
                <>
                  <h3>غياب مش متحسب</h3>
                  <ul>
                    {ab.map((x) => (
                      <li key={`${x.groupId}${x.date}${x.studentId}`}>
                        <span>
                          {x.name}، {shortDate(x.date)}
                        </span>
                        <span className="ac-val">{egp(x.value)}</span>
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => countIt(x)}>
                          يتحسب
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <div className="ac-pair">
        <div className="card">
          <span>استلمت في {monthWord(month)}</span>
          <b>{egp(received)}</b>
        </div>
        <div className="card">
          <span>برا لسه</span>
          <b>{egp(outside)}</b>
        </div>
      </div>

      <h2 className="ac-title">مستني تستلم</h2>
      <div className="segmented ac-show" role="group" aria-label="أنهي شهور">
        {(
          [
            ['all', `الكل ${toArabicDigits(nOld + nNew)}`],
            ['new', `خلص في ${monthWord(month)} ${toArabicDigits(nNew)}`],
            ['old', `قديم ${toArabicDigits(nOld)}`],
          ] as const
        ).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={show === k} className={`segment-btn${show === k ? ' is-on' : ''}`} onClick={() => setShow(k)}>
            {t}
          </button>
        ))}
      </div>
      {owing.length === 0 ? (
        <p className="card ac-ok">مفيش فلوس برا هنا.</p>
      ) : (
        <ul className="ac-list">
          {owing.map(({ l, due, debt, amount }) => (
            <OwingRow key={l.key} l={l} due={due} debt={debt} amount={amount} isOld={isOld} open={open === l.key} onToggle={() => setOpen(open === l.key ? undefined : l.key)} />
          ))}
        </ul>
      )}

      {running.length > 0 && (
        <section className="card ac-fold">
          <button type="button" className="ac-fold-head" aria-expanded={runOpen} onClick={() => setRunOpen(!runOpen)}>
            <span>ماشيين في شهرهم</span>
            <small>{toArabicDigits(running.length)}</small>
          </button>
          {runOpen && (
            <ul className="ac-run">
              {running.map((p) => {
                const s = input.students.find((x) => x.id === p.studentId)
                const stopped = !!s && (s.status !== 'active' || !!s.deletedAt)
                return (
                  <li key={p.id}>
                    <div className="ac-row">
                      <b>{p.name}</b>
                      <span>{p.size > 0 ? `${toArabicDigits(p.n)} من ${toArabicDigits(p.size)}` : lessonsWord(p.n)}</span>
                    </div>
                    {p.size > 0 && (
                      <span className="ac-prog" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, (p.n / p.size) * 100)}%` }} />
                      </span>
                    )}
                    <small>
                      من {shortDate(p.start)}، {egp(p.full)}
                      {p.paid >= p.full - 0.5 ? <span className="tag ac-tag-ok">مدفوع مقدّم</span> : p.paid > 0 && <span className="tag ac-tag-ok">مقدّم {egp(p.paid)}</span>}
                    </small>
                    {stopped && (
                      <div className="ac-stop">
                        <span>{p.name} واقف، وشهره مكملش.</span>
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => closeMonth(p)}>
                          احسب الـ{toArabicDigits(p.n)}
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {clear.length > 0 && (
        <details className="more ac-clear">
          <summary>
            خالصين <span>{toArabicDigits(clear.length)}</span>
          </summary>
          <p className="more-body">{clear.map((l) => l.name).join('، ')}</p>
        </details>
      )}
    </>
  )
}

function OwingRow({ l, due, debt, amount, isOld, open, onToggle }: { l: PayerLedger; due: Pkg[]; debt: number; amount: number; isOld: (p: Pkg) => boolean; open: boolean; onToggle: () => void }) {
  const phone = l.student?.guardianPhone ? whatsappNumber(l.student.guardianPhone, l.student.timeZone, DEFAULT_TIME_ZONE) : null
  const wa = `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(statementText(l))}`
  const ids = [...new Set(due.map((p) => p.studentId))]
  const old = due.some(isOld) || debt > 0
  const first = due[0]
  let sub = ''
  if (l.kind === 'academy') {
    const done = due.length === 1 ? 'شهر خلص' : `${monthsWord(due.length)} خلصوا`
    sub = due.length ? `${done} لـ${ids.length === 1 ? first.name : ids.length === 2 ? `طالبين` : `${toArabicDigits(ids.length)} طلاب`}` : 'حساب قديم'
  } else if (first) {
    sub = due.length > 1 ? `${monthsWord(due.length)}، أقدمهم ${shortDate(first.start)} لـ ${shortDate(first.end)}` : `شهره ${shortDate(first.start)} لـ ${shortDate(first.end)} (${lessonsWord(first.n)})`
    if (first.paid > 0) sub += `، دفع ${egp(first.paid)} من ${egp(first.price)}`
    if (first.cut) sub += '، اتقفل بدري'
  } else sub = 'حساب قديم'
  return (
    <li className="card ac-owe">
      <div className="ac-row">
        <button type="button" className="ac-who" aria-expanded={open} onClick={onToggle}>
          <b>
            {l.name} {old && <span className="tag ac-tag-old">{l.kind === 'academy' && due.some((p) => !isOld(p)) ? 'فيه قديم' : 'قديم'}</span>}
          </b>
          <small>{sub}</small>
        </button>
        <b className="ac-amt">{egp(amount)}</b>
      </div>
      {open && (
        <ul className="ac-sub">
          {debt > 0 && (
            <li>
              <span>حساب قديم قبل التطبيق</span>
              <span>{egp(debt)}</span>
            </li>
          )}
          {due.map((p) => (
            <li key={p.id}>
              <span>
                {l.kind === 'academy' && `${p.name}: `}
                {shortDate(p.start)} لـ {shortDate(p.end)}، {lessonsWord(p.n)}
                {isOld(p) && <span className="tag ac-tag-old">قديم</span>}
                {p.paid > 0 && '، دفع جزء'}
              </span>
              <span>{egp(p.price - p.paid)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="ac-actions">
        <a className="btn btn-quiet btn-sm" href={wa} target="_blank" rel="noreferrer" aria-label={`ابعت كشف الحساب لـ${l.name}`}>
          كشف حساب
        </a>
        <Link className="btn btn-primary btn-sm" to={`/payments/new?payer=${encodeURIComponent(l.key)}`}>
          استلمت
        </Link>
      </div>
    </li>
  )
}

function PastTab({ acc, ledgers }: { acc: Acc; ledgers: PayerLedger[] }) {
  const { input, today } = acc
  const { repos, notify } = useData()
  const now = today.slice(0, 7)
  const months = [5, 4, 3, 2, 1, 0].map((i) => addMonths(now, -i))
  const data = pastMonths(ledgers, input, months)
  const [pick, setPick] = useState(now)
  const max = Math.max(1, ...data.flatMap((m) => [m.earned, m.received]))
  const m = data.find((x) => x.month === pick) ?? data.at(-1)!
  const name = (key: string) => ledgers.find((l) => l.key === key)?.name ?? ''

  function remove(id: string) {
    if (!window.confirm('حذف المبلغ المسجل؟')) return
    repos.payments.remove(id)
    notify('اتحذف المبلغ')
  }

  return (
    <>
      <p className="ac-note">«اتكسب»: شهور الطلاب اللي خلصت في الشهر. «استلمت»: الفلوس اللي دخلت فيه.</p>
      <div className="ac-chart" role="group" aria-label="آخر ٦ شهور">
        {data.map((x) => (
          <button key={x.month} type="button" className={x.month === m.month ? 'is-on' : ''} aria-pressed={x.month === m.month} onClick={() => setPick(x.month)} aria-label={`${monthWord(x.month)}: اتكسب ${egp(x.earned)}، استلمت ${egp(x.received)}`}>
            <span className="ac-bars" aria-hidden="true">
              <i className="b-earn" style={{ height: `${(x.earned / max) * 100}%` }} />
              <i className="b-recv" style={{ height: `${(x.received / max) * 100}%` }} />
            </span>
            <small>{monthWord(x.month)}</small>
          </button>
        ))}
      </div>
      <p className="ac-keys">
        <span>
          <i className="b-earn" /> اتكسب
        </span>
        <span>
          <i className="b-recv" /> استلمت
        </span>
      </p>
      <h2 className="ac-title">
        {monthWord(m.month)}: اتكسب {egp(m.earned)}، استلمت {egp(m.received)}
      </h2>
      {m.packages.length > 0 ? (
        <ul className="card ac-plain">
          {m.packages.map((p) => (
            <li key={p.id}>
              <span>
                <b>{p.name}</b>
                <small>
                  {shortDate(p.start)} لـ {shortDate(p.end)}، {lessonsWord(p.n)}
                </small>
              </span>
              <span className="ac-end">
                <b>{egp(p.price)}</b>
                {p.before || p.paid >= p.price - 0.5 ? <span className="tag ac-tag-ok">اتدفع</span> : <span className="tag ac-tag-old">لسه {egp(p.price - p.paid)}</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card ac-ok">مفيش شهور طلاب خلصت في {monthWord(m.month)}.</p>
      )}
      <h2 className="ac-title">الفلوس اللي دخلت في {monthWord(m.month)}</h2>
      {m.payments.length > 0 ? (
        <ul className="card ac-plain">
          {m.payments.map((p) => (
            <li key={p.id}>
              <span>
                <b>{name(p.payerKey)}</b>
                <small>
                  {shortDate(p.date)}
                  {p.note ? `، ${p.note}` : ''}
                </small>
              </span>
              <span className="ac-end">
                <b>
                  {toArabicDigits(p.amount)} {p.currency}
                </b>
                <button type="button" className="link-btn" onClick={() => remove(p.id)}>
                  حذف
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card ac-ok">مفيش فلوس اتسجلت في {monthWord(m.month)}.</p>
      )}
    </>
  )
}

function AcademiesTab({ acc, ledgers }: { acc: Acc; ledgers: PayerLedger[] }) {
  const { input } = acc
  const list = sortAcademies(input.academies)
  return (
    <>
      <Link to="/academies/new" className="btn btn-quiet ac-add">
        إضافة أكاديمية
      </Link>
      {list.length === 0 ? (
        <p className="card ac-ok">لسه مفيش أكاديميات. الطلاب اللي مش تبع أكاديمية بيتحسبوا خصوصي.</p>
      ) : (
        <ul className="ac-list" aria-label="الأكاديميات">
          {list.map((a) => {
            const l = ledgers.find((x) => x.key === a.id)
            const n = input.students.filter((s) => s.academyId === a.id && s.status === 'active' && !s.deletedAt).length
            return (
              <li key={a.id} className={`card ac-owe${a.archived ? ' is-muted' : ''}`}>
                <Link to={`/academies/${a.id}`} className="ac-row ac-link">
                  <span className="ac-who">
                    <b>{a.name}</b>
                    <small>
                      {rateText(a)}، {toArabicDigits(n)} طالب{a.archived ? '، متوقفة' : ''}
                    </small>
                  </span>
                  <span className="ac-amt">{l && l.owed > 0.5 ? `عليها ${egp(l.owed)}` : 'خالصة'}</span>
                </Link>
                {l && l.packages.filter(finished).length + l.running.length > 0 && (
                  <small className="ac-meta">
                    {l.running.length > 0 && `${toArabicDigits(l.running.length)} شهر ماشي`}
                    {l.credit > 0.5 && `، رصيد ${egp(l.credit)}`}
                  </small>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
