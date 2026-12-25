import { Link } from 'react-router'
import { AcademyIcon, BoardIcon, CircleIcon, GamesIcon, LogIcon, ReportIcon, SettingsIcon, PictureIcon } from '../components/icons'
import { PageHeader } from '../components/PageHeader'

const LINKS = [
  { to: '/academies', label: 'الحساب', hint: 'الأكاديميات والمستحقات والمبالغ المستلمة', icon: <AcademyIcon /> },
  { to: '/mistakes', label: 'سجل الأخطاء', hint: 'غلطات كل طالب في أي فترة، بالحصص أو بالسور، وابعتها لولي الأمر', icon: <LogIcon /> },
  { to: '/commitments', label: 'التزاماتي', hint: 'تسميع على شيخ، شغل، دراسة…', icon: <CircleIcon /> },
  { to: '/tafsir-pics', label: 'التفسير المصوّر', hint: 'صورة لكل آية تشرحها للطالب، وتقدر تغيّرها أو تضيف صورك وكلامك', icon: <PictureIcon /> },
  { to: '/board', label: 'السبورة', hint: 'اشرح بالقلم والآيات والصور، من غير كيبورد', icon: <BoardIcon /> },
  { to: '/games', label: 'الألعاب', hint: 'ألعاب الحفظ والمعاني للحصة، ومحتواها', icon: <GamesIcon /> },
  { to: '/designs', label: 'صورة الأخطاء', hint: 'شكلها حسب عدد الغلطات، وتصميماتك', icon: <PictureIcon /> },
  { to: '/ratings', label: 'التقييمات', hint: 'ترتيب الطلاب في الحضور والمستوى، وتطور كل طالب', icon: <ReportIcon /> },
  { to: '/settings', label: 'الإعدادات', hint: 'الإشعارات، والمظهر، والنسخة الاحتياطية', icon: <SettingsIcon /> },
]

/** Route: /more — the sections that do not fit the phone's bottom bar. */
export function MoreScreen() {
  return (
    <>
      <PageHeader title="المزيد" />
      <ul className="more-links">
        {LINKS.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="more-link">
              <span className="more-icon">{l.icon}</span>
              <span className="more-text">
                <b>{l.label}</b>
                <span>{l.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
