import type { NotificationEntry, Profile } from './repos'

/** Read: opened from the list, or older than the last «mark all read». */
export const isRead = (n: NotificationEntry, p: Profile) => n.at <= (p.notifySeenAt ?? 0) || !!p.notifyRead?.includes(n.id)
