import { useRef, type ReactNode } from 'react'
import { useAuth } from '../auth/auth'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useNotifications, useProfile } from '../data/data'
import { useClashes } from '../data/useClashes'
import { isRead } from '../data/notifyRead'
import { useClock } from '../lib/clock'
import { toArabicDigits } from '../lib/format'
import { useDesign } from '../lib/look'
import { useScrollMemory } from '../lib/navigation'
import {
  AcademyIcon,
  BellIcon,
  BookIcon,
  ChecklistIcon,
  CircleIcon,
  GamesIcon,
  WeekIcon,
  MoreIcon,
  LogIcon,
  PlusIcon,
  SearchIcon,
  ReportIcon,
  SettingsIcon,
  StudentsIcon,
  SunIcon,
} from './icons'

type Item = { to: string; label: string; icon: ReactNode; mobile: boolean; rail: boolean }

/** Six items fit the phone's bottom bar; the rest live under «المزيد». The desktop rail shows everything. */
const ITEMS: Item[] = [
  { to: '/', label: 'اليوم', icon: <SunIcon />, mobile: true, rail: true },
  { to: '/attendance', label: 'الحضور', icon: <ChecklistIcon />, mobile: true, rail: true },
  { to: '/mushaf', label: 'المصحف', icon: <BookIcon />, mobile: true, rail: true },
  { to: '/mistakes', label: 'سجل الأخطاء', icon: <LogIcon />, mobile: false, rail: true },
  { to: '/students', label: 'الطلاب', icon: <StudentsIcon />, mobile: true, rail: true },
  { to: '/schedule', label: 'جدولي', icon: <WeekIcon />, mobile: false, rail: true },
  { to: '/commitments', label: 'التزاماتي', icon: <CircleIcon />, mobile: false, rail: true },
  { to: '/games', label: 'الألعاب', icon: <GamesIcon />, mobile: false, rail: true },
  { to: '/academies', label: 'المستحقات', icon: <AcademyIcon />, mobile: true, rail: true },
  { to: '/ratings', label: 'التقييمات', icon: <ReportIcon />, mobile: false, rail: true },
  { to: '/settings', label: 'الإعدادات', icon: <SettingsIcon />, mobile: false, rail: true },
  { to: '/more', label: 'المزيد', icon: <MoreIcon />, mobile: true, rail: false },
]

export function Bell() {
  const { items } = useNotifications()
  const { profile } = useProfile()
  const clashes = useClashes().filter((c) => !profile.clashHidden?.includes(c.text)).length
  const unread = items.filter((n) => !isRead(n, profile)).length + clashes
  return (
    <NavLink to="/notifications" className="bell" aria-label={unread ? `الإشعارات، ${toArabicDigits(unread)} جديدة` : 'الإشعارات'}>
      <BellIcon />
      {unread > 0 && (
        <span className="bell-count">
          {toArabicDigits(unread > 9 ? 9 : unread)}
          {unread > 9 ? '+' : ''}
        </span>
      )}
    </NavLink>
  )
}

/** «صباح الخير» before noon (the teacher's own time), «مساء الخير» after. */
const greeting = (nowTime: string) => (nowTime < '12:00' ? 'صباح الخير' : 'مساء الخير')

const QUICK_ADD = [
  { to: '/board', label: 'السبورة' },
  { to: '/students/new', label: 'طالب جديد' },
  { to: '/groups/new', label: 'حلقة جديدة' },
  { to: '/trial/new', label: 'حصة تجريبية' },
  { to: '/reschedule?mode=move', label: 'نقل حصة لموعد تاني' },
  { to: '/reschedule?mode=change', label: 'تغيير موعد طالب' },
  { to: '/payments/new', label: 'مبلغ استلمته' },
  { to: '/commitments/new', label: 'التزام جديد' },
]

/** The glass design's top bar: the teacher's photo and name, then search, quick add and the bell. */
function TopBar() {
  const auth = useAuth()
  const user = auth.status === 'signedIn' ? auth.user : null
  const menu = useRef<HTMLDetailsElement>(null)
  const { pathname } = useLocation()
  const { nowTime } = useClock()
  const name = user?.name?.trim() || 'المعلم'
  const close = () => menu.current?.removeAttribute('open')
  return (
    <div className="topbar" key={pathname}>
      <Link to="/settings" className="topbar-me" aria-label={`${name}، الإعدادات`}>
        {user?.photoUrl ? (
          <img className="topbar-photo" src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="topbar-photo topbar-initial" aria-hidden="true">
            {name.charAt(0)}
          </span>
        )}
        <span className="topbar-hello">
          <small>{greeting(nowTime)}</small>
          <b>{name}</b>
        </span>
      </Link>
      <div className="topbar-icons">
        <Link to="/students?find" className="topbar-btn" aria-label="ابحث عن طالب">
          <SearchIcon />
        </Link>
        <details className="topbar-add" ref={menu}>
          <summary className="topbar-btn topbar-plus" aria-label="إضافة">
            <PlusIcon />
          </summary>
          <div className="topbar-menu" role="menu">
            {QUICK_ADD.map((q) => (
              <Link key={q.to} to={q.to} role="menuitem" onClick={close}>
                {q.label}
              </Link>
            ))}
          </div>
        </details>
        <Bell />
      </div>
    </div>
  )
}

export function AppShell() {
  useScrollMemory()
  const design = useDesign()
  return (
    <div className="shell">
      <nav className="nav" aria-label="التنقل الرئيسي">
        <div className="nav-brand">
          <img src="/pwa-64x64.png" alt="" />
          نور القرآن
        </div>
        {ITEMS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} className={['nav-link', !l.mobile && 'rail-only', !l.rail && 'mobile-only'].filter(Boolean).join(' ')}>
            {l.icon}
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="shell-main">
        {design === 'glass' ? <TopBar /> : <Bell />}
        <Outlet />
      </main>
    </div>
  )
}
