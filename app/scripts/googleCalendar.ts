/**
 * Makes one Google calendar match the plan. Touches only events this app created for this teacher
 * (marked with private properties). Never prints names or ids: the workflow's log is public.
 */
import { createHash } from 'node:crypto'
import { JWT } from 'google-auth-library'
import { calendarChanges, type CalendarProblem, type PlannedEvent, type StoredEvent } from '../src/domain/calendarSync'

const API = 'https://www.googleapis.com/calendar/v3/calendars'

export class CalendarError extends Error {
  constructor(public problem: CalendarProblem) {
    super(problem)
  }
}

type ApiEvent = {
  id: string
  summary?: string
  location?: string
  start?: { dateTime?: string }
  end?: { dateTime?: string }
  reminders?: { useDefault?: boolean; overrides?: { method?: string; minutes?: number }[] }
  extendedProperties?: { private?: Record<string, string> }
}

export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; text: () => Promise<string> }>

/** What went wrong, from Google's answer. */
export function problemOf(status: number, body: string): CalendarProblem {
  if (status === 404) return 'not-shared'
  if (status === 403 && /accessNotConfigured|SERVICE_DISABLED/.test(body)) return 'api-off'
  if (status === 403 && /requiredAccessLevel|forbidden|writer access/i.test(body)) return 'read-only'
  return 'failed'
}

/** The same lesson always gets the same id, so two runs can never add it twice. */
export const eventId = (uid: string, key: string) => createHash('sha256').update(`${uid}|${key}`).digest('hex')

/** The event's own reminders, sorted, or nothing when it follows the calendar's default. */
export function storedReminders(e: Pick<ApiEvent, 'reminders'>): { remind?: number[] } {
  if (!e.reminders || e.reminders.useDefault !== false) return {}
  const remind = (e.reminders.overrides ?? []).map((o) => o.minutes ?? 0).sort((a, b) => a - b)
  return { remind }
}

export async function calendarToken(serviceAccount: { client_email: string; private_key: string }): Promise<string> {
  const jwt = new JWT({ email: serviceAccount.client_email, key: serviceAccount.private_key, scopes: ['https://www.googleapis.com/auth/calendar.events'] })
  const { token } = await jwt.getAccessToken()
  if (!token) throw new CalendarError('failed')
  return token
}

export async function syncCalendar(input: {
  calendarId: string
  uid: string
  planned: PlannedEvent[]
  now: number
  token: string
  fetch?: Fetch
}): Promise<{ saved: number; removed: number }> {
  const { uid, planned, now, token } = input
  const doFetch: Fetch = input.fetch ?? ((url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(15_000) }))
  const base = `${API}/${encodeURIComponent(input.calendarId)}/events`

  async function call(method: string, url: string, body?: object, ok: number[] = []): Promise<{ status: number; text: string }> {
    const res = await doFetch(url, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const text = await res.text()
    if (res.status >= 300 && !ok.includes(res.status)) throw new CalendarError(problemOf(res.status, text))
    return { status: res.status, text }
  }

  const stored: StoredEvent[] = []
  let page = ''
  do {
    const q = new URLSearchParams({ timeMin: new Date(now).toISOString(), maxResults: '2500', privateExtendedProperty: `noorUid=${uid}` })
    if (page) q.set('pageToken', page)
    const data = JSON.parse((await call('GET', `${base}?${q}`)).text) as { items?: ApiEvent[]; nextPageToken?: string }
    for (const e of data.items ?? []) {
      const key = e.extendedProperties?.private?.noorKey
      if (!key || e.extendedProperties?.private?.noorUid !== uid) continue
      stored.push({
        id: e.id,
        key,
        title: e.summary ?? '',
        start: Date.parse(e.start?.dateTime ?? ''),
        end: Date.parse(e.end?.dateTime ?? ''),
        ...(e.location ? { place: e.location } : {}),
        ...storedReminders(e),
      })
    }
    page = data.nextPageToken ?? ''
  } while (page)

  const { save, remove } = calendarChanges(planned, stored, now)
  for (const e of save) {
    const id = eventId(uid, e.key)
    const body = {
      id,
      summary: e.title,
      start: { dateTime: new Date(e.start).toISOString(), timeZone: 'Africa/Cairo' },
      end: { dateTime: new Date(e.end).toISOString(), timeZone: 'Africa/Cairo' },
      status: 'confirmed',
      ...(e.place ? { location: e.place } : {}),
      reminders: e.remind ? { useDefault: false, overrides: e.remind.map((minutes) => ({ method: 'popup', minutes })) } : { useDefault: true },
      extendedProperties: { private: { noorUid: uid, noorKey: e.key } },
    }
    // Google keeps the id of a deleted event: inserting it again says 409, updating brings it back.
    const r = stored.some((s) => s.key === e.key) ? { status: 409 } : await call('POST', base, body, [409])
    if (r.status === 409) await call('PUT', `${base}/${id}`, body)
  }
  for (const id of remove) await call('DELETE', `${base}/${id}`, undefined, [404, 410])
  return { saved: save.length, removed: remove.length }
}
