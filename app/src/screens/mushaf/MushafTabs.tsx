import { Link } from 'react-router'

/** «المصحف» and «سجل الأخطاء» are two tabs of one place; the student chosen in one opens in the other. */
export function MushafTabs({ current, studentId }: { current: 'mushaf' | 'log'; studentId?: string }) {
  const q = studentId ? `?student=${studentId}` : ''
  return (
    <nav className="mushaf-tabs" aria-label="المصحف وسجل الأخطاء">
      <Link to={`/mushaf${q}`} aria-current={current === 'mushaf' ? 'page' : undefined}>
        المصحف
      </Link>
      <Link to={`/mistakes${q}`} aria-current={current === 'log' ? 'page' : undefined}>
        سجل الأخطاء
      </Link>
    </nav>
  )
}
