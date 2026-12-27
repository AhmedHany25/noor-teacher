/**
 * Where a student's messages and files go on WhatsApp: the group (or number) written in the student's details,
 * «تذكير الحلقة يتبعت على», else the guardian's number. A link writes a ready message only in a chat with a number;
 * a group link only opens the group.
 */
import { DEFAULT_TIME_ZONE } from '../domain/countries'
import { reminderTarget, type Student } from '../domain/student'

export type SendTarget = { group: string } | { phone: string } | null

export function sendTarget(s: Pick<Student, 'reminderTo' | 'guardianPhone' | 'timeZone'>): SendTarget {
  return reminderTarget(s, DEFAULT_TIME_ZONE)
}

/** The chat to open: the group, the number, or WhatsApp's own pick of a chat. */
export function chatUrl(target: SendTarget): string {
  if (target && 'group' in target) return target.group
  return `https://wa.me/${target?.phone ?? ''}`
}

/** The link that sends `text`: written ready in a number's chat; a group only opens (the text is pasted). */
export function messageUrl(target: SendTarget, text: string): string {
  if (target && 'group' in target) return target.group
  return `${chatUrl(target)}?text=${encodeURIComponent(text)}`
}
