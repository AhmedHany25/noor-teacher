import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useGoBack } from '../lib/navigation'
import { LookDecor } from './LookDecor'

const ROOTS = ['/', '/mushaf', '/mistakes', '/students', '/schedule', '/academies', '/more', '/play']

export function PageHeader({
  title,
  subtitle,
  action,
  big = false,
  titleClassName,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  big?: boolean
  titleClassName?: string
}) {
  const { pathname } = useLocation()
  const goBack = useGoBack('/')
  const isRoot = ROOTS.includes(pathname)
  return (
    <header className={big ? 'look-hd page-hd page-hd-big' : 'look-hd page-hd'}>
      <LookDecor />
      {!isRoot && (
        <button type="button" className="back" aria-label="رجوع" onClick={goBack}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <div className="page-hd-text">
        <h1 className={titleClassName}>{title}</h1>
        {subtitle && <p className="page-hd-sub">{subtitle}</p>}
      </div>
      {action && <div className="page-hd-action">{action}</div>}
    </header>
  )
}
