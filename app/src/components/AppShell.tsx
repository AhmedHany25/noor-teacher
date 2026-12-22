import { useRef, type ReactNode } from 'react'
import { useAuth } from '../auth/auth'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useNotifications, useProfile } from '../data/data'
import { useClashes } from '../data/useClashes'
import { isRead } from '../data/notifyRead'
import { toArabicDigits } from '../lib/format'
import { useScrollMemory } from '../lib/navigation'
import {
  AcademyIcon,
  BellIcon,
  BookIcon,
  GamesIcon,
  WeekIcon,
  MoreIcon,
  LogIcon,
  PlusIcon,
  SettingsIcon,
  StudentsIcon,
  SunIcon,
} from './icons'

type Item = { to: string; label: string; icon: ReactNode; mobile: boolean; rail: boolean }

/** Five items on the phone's bottom bar; the desktop rail shows everything. */
const ITEMS: Item[] = [
  { to: '/', label: 'اليوم', icon: <SunIcon />, mobile: true, rail: true },
  { to: '/schedule', label: 'الجدول', icon: <WeekIcon />, mobile: true, rail: true },
  { to: '/mushaf', label: 'المصحف', icon: <BookIcon />, mobile: true, rail: true },
  { to: '/students', label: 'الطلاب', icon: <StudentsIcon />, mobile: true, rail: true },
  { to: '/mistakes', label: 'سجل الأخطاء', icon: <LogIcon />, mobile: false, rail: true },
  { to: '/games', label: 'الألعاب', icon: <GamesIcon />, mobile: false, rail: true },
  { to: '/academies', label: 'الحساب', icon: <AcademyIcon />, mobile: true, rail: true },
  { to: '/settings', label: 'الإعدادات', icon: <SettingsIcon />, mobile: false, rail: true },
  { to: '/more', label: 'المزيد', icon: <MoreIcon />, mobile: false, rail: true },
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

/** «+», the bell and the teacher's initial (opens «المزيد»), beside the day's name on Today. */
export function TopIcons() {
  const auth = useAuth()
  const user = auth.status === 'signedIn' ? auth.user : null
  const menu = useRef<HTMLDetailsElement>(null)
  const name = user?.name?.trim() || 'المعلم'
  const close = () => menu.current?.removeAttribute('open')
  return (
    <div className="top-icons">
      <details className="top-add" ref={menu}>
        <summary className="top-btn" aria-label="إضافة">
          <PlusIcon />
        </summary>
        <div className="top-menu" role="menu">
          {QUICK_ADD.map((q) => (
            <Link key={q.to} to={q.to} role="menuitem" onClick={close}>
              {q.label}
            </Link>
          ))}
        </div>
      </details>
      <Bell />
      <Link to="/more" className="top-btn top-me" aria-label={`${name}، المزيد والإعدادات`}>
        {user?.photoUrl ? <img src={user.photoUrl} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{name.charAt(0)}</span>}
      </Link>
    </div>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  // A game takes the whole screen (shared on Zoom): no navigation bars around it.
  const playing = /^\/games\/(?!content)[^/]+/.test(pathname)
  useScrollMemory()
  return (
    <div className={`shell${playing ? ' shell-play' : ''}`}>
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
        <Outlet />
      </main>
    </div>
  )
}
