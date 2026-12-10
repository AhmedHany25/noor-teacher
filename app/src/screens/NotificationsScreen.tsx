import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { useData, useNotifications, useProfile } from '../data/data'
import { isRead } from '../data/notifyRead'
import { NOTIFY_KEEP_DAYS, type NotificationEntry } from '../data/repos'
import { useClashes } from '../data/useClashes'
import { useClock } from '../lib/clock'
import { agoText, toArabicDigits } from '../lib/format'

/** Route: /notifications — reminders from the last two days (older ones are removed), each marked read or not, and the week's clashes until fixed or taken off. */
export function NotificationsScreen() {
  const { repos } = useData()
  const { now } = useClock()
  const { items: all, loading } = useNotifications()
  const items = all.filter((n) => n.at >= now.getTime() - NOTIFY_KEEP_DAYS * 86_400_000)
  const { profile, loading: loadingProfile } = useProfile()
  const clashes = useClashes().filter((c) => !profile.clashHidden?.includes(c.text))
  const unread = items.filter((n) => !isRead(n, profile))

  function open(n: NotificationEntry) {
    if (isRead(n, profile)) return
    // Keep only ids still on the list, so the setting stays small.
    const keep = (profile.notifyRead ?? []).filter((id) => items.some((x) => x.id === id))
    repos.profile.patch({ notifyRead: [...keep, n.id] })
  }

  function hideClash(text: string) {
    repos.profile.patch({ clashHidden: [...(profile.clashHidden ?? []), text] })
  }

  return (
    <>
      <PageHeader
        title="الإشعارات"
        subtitle={unread.length ? `${toArabicDigits(unread.length)} لسه ما اطلعتش عليها · آخر يومين بس` : 'آخر يومين بس، والأقدم بيتمسح لوحده'}
        action={
          unread.length > 0 && (
            <button type="button" className="btn btn-ghost-light" onClick={() => repos.profile.patch({ notifySeenAt: Date.now(), notifyRead: [] })}>
              علّم الكل اتقرا
            </button>
          )
        }
      />
      {clashes.length > 0 && (
        <ul className="notif-list" aria-label="تعارضات في جدولك">
          {clashes.map((c) => (
            <li key={c.key} className="notif is-new is-clash">
              <Link to="/schedule" className="notif-link">
                <b className="notif-title">⚠️ تعارض في جدولك</b>
                <span className="notif-body">{c.text}</span>
                <span className="notif-time">هيفضل هنا لحد ما تحله أو تشيله</span>
              </Link>
              <button type="button" className="link-btn notif-hide" aria-label={`شيل التعارض: ${c.text}`} onClick={() => hideClash(c.text)}>
                شيله
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading || loadingProfile ? null : items.length === 0 ? (
        clashes.length === 0 && (
          <section className="empty card">
            <h2>مفيش إشعارات</h2>
            <p>
              التذكيرات اللي بتوصلك قبل الحصص وآخر اليوم هتتسجل هنا. فعّلها من <Link to="/settings">الإعدادات</Link>.
            </p>
          </section>
        )
      ) : (
        <ul className="notif-list" aria-label="الإشعارات">
          {items.map((n) => {
            const read = isRead(n, profile)
            return (
              <li key={n.id} className={read ? 'notif is-read' : 'notif is-new'}>
                <Link to={n.url || '/'} className="notif-link" onClick={() => open(n)}>
                  <b className="notif-title">
                    {!read && <span className="notif-dot" aria-label="جديد" />}
                    {n.title ?? 'تذكير'}
                  </b>
                  {n.body && <span className="notif-body">{n.body}</span>}
                  <span className="notif-time">
                    {agoText(n.at, now.getTime())}
                    {read ? ' · اتقرا' : ''}
                  </span>
                </Link>
                {!read && (
                  <button type="button" className="link-btn notif-hide" onClick={() => open(n)}>
                    علّمه اتقرا
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
