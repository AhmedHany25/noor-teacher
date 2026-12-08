// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { PlannedEvent } from '../src/domain/calendarSync'
import { CalendarError, eventId, problemOf, syncCalendar, type Fetch } from './googleCalendar'

type Ev = { id: string; summary: string; status: string; start: { dateTime: string }; end: { dateTime: string }; extendedProperties?: { private: Record<string, string> } }

/** A stand-in for Google Calendar: keeps deleted ids, as the real one does. */
function fakeGoogle(initial: Ev[] = []) {
  const events = new Map(initial.map((e) => [e.id, e]))
  const writes: string[] = []
  const fetch: Fetch = async (url, init) => {
    const u = new URL(url)
    const id = u.pathname.split('/events/')[1]
    const reply = (status: number, body: unknown = {}) => ({ status, text: async () => JSON.stringify(body) })
    if (init.method === 'GET') {
      const uid = u.searchParams.get('privateExtendedProperty')!.split('=')[1]
      return reply(200, { items: [...events.values()].filter((e) => e.status !== 'cancelled' && e.extendedProperties?.private.noorUid === uid) })
    }
    writes.push(init.method)
    if (init.method === 'DELETE') {
      events.get(id)!.status = 'cancelled'
      return reply(204)
    }
    const body = JSON.parse(init.body!) as Ev
    if (init.method === 'POST' && events.has(body.id)) return reply(409)
    events.set(body.id, body)
    return reply(200)
  }
  return { fetch, writes, live: () => [...events.values()].filter((e) => e.status !== 'cancelled').map((e) => e.summary) }
}

const now = Date.UTC(2026, 10, 27, 10)
const lesson = (key: string, title: string): PlannedEvent => ({ key, title, start: now + 3_600_000, end: now + 5_400_000 })
const sync = (g: ReturnType<typeof fakeGoogle>, planned: PlannedEvent[], uid = 'u1') =>
  syncCalendar({ calendarId: 'c@group.calendar.google.com', uid, planned, now, token: 't', fetch: g.fetch })

describe('syncing a Google calendar', () => {
  it('adds, then leaves everything alone, then updates and removes', async () => {
    const g = fakeGoogle()
    expect(await sync(g, [lesson('a', 'حصة يوسف'), lesson('b', 'حصة عمر')])).toEqual({ saved: 2, removed: 0 })
    g.writes.length = 0
    expect(await sync(g, [lesson('a', 'حصة يوسف'), lesson('b', 'حصة عمر')])).toEqual({ saved: 0, removed: 0 })
    expect(g.writes).toEqual([])
    expect(await sync(g, [lesson('a', 'حصة يوسف أحمد')])).toEqual({ saved: 1, removed: 1 })
    expect(g.live()).toEqual(['حصة يوسف أحمد'])
  })

  it('sends the reminder times and updates the event when they change', async () => {
    const g = fakeGoogle()
    await sync(g, [{ ...lesson('a', 'حصة يوسف'), remind: [15] }])
    g.writes.length = 0
    expect(await sync(g, [{ ...lesson('a', 'حصة يوسف'), remind: [15] }])).toEqual({ saved: 0, removed: 0 })
    expect(await sync(g, [{ ...lesson('a', 'حصة يوسف'), remind: [15, 720] }])).toEqual({ saved: 1, removed: 0 })
    expect(g.writes).toEqual(['PUT'])
  })

  it('brings back a lesson that was cancelled and restored', async () => {
    const g = fakeGoogle()
    await sync(g, [lesson('a', 'حصة يوسف')])
    await sync(g, [])
    await sync(g, [lesson('a', 'حصة يوسف')])
    expect(g.live()).toEqual(['حصة يوسف'])
  })

  it('never touches events it did not create, nor those of another teacher', async () => {
    const at = { start: { dateTime: new Date(now + 1e6).toISOString() }, end: { dateTime: new Date(now + 2e6).toISOString() }, status: 'confirmed' }
    const g = fakeGoogle([
      { id: 'own', summary: 'موعد دكتور', ...at },
      { id: 'other', summary: 'حصة معلم تاني', ...at, extendedProperties: { private: { noorUid: 'u2', noorKey: 'x' } } },
    ])
    await sync(g, [])
    expect(g.live()).toEqual(['موعد دكتور', 'حصة معلم تاني'])
  })

  it('makes ids Google accepts, the same every time', () => {
    expect(eventId('u1', 'lesson:g:2026-11-27:17:00:')).toMatch(/^[a-v0-9]{5,1024}$/)
    expect(eventId('u1', 'a')).toBe(eventId('u1', 'a'))
    expect(eventId('u1', 'a')).not.toBe(eventId('u2', 'a'))
  })

  it('tells the teacher what to fix', async () => {
    expect(problemOf(404, '')).toBe('not-shared')
    expect(problemOf(403, '{"error":{"errors":[{"reason":"accessNotConfigured"}]}}')).toBe('api-off')
    expect(problemOf(403, '{"error":{"errors":[{"reason":"requiredAccessLevel"}]}}')).toBe('read-only')
    expect(problemOf(403, '{"error":{"errors":[{"domain":"usageLimits","reason":"rateLimitExceeded"}]}}')).toBe('failed')
    const fetch: Fetch = async () => ({ status: 404, text: async () => 'Not Found' })
    await expect(syncCalendar({ calendarId: 'c', uid: 'u', planned: [], now, token: 't', fetch })).rejects.toBeInstanceOf(CalendarError)
  })
})
