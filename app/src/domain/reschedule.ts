/** Moving one lesson, or changing a group's weekly time from a date on, with a check for clashes. */
import { commitmentsOn, type Commitment } from './commitment'
import { addDays, occurrencesOn, weekdayOf, type Group, type GroupInput, type Slot } from './schedule'

export type Clash = { type: 'lesson'; groupId: string; time: string } | { type: 'commitment'; name: string; time: string }

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** What is already on `date` that overlaps `time` for `durationMin` (the lesson being moved left out). */
export function clashesAt(input: {
  groups: Group[]
  commitments: Commitment[]
  date: string
  time: string
  durationMin: number
  skip?: { groupId: string; date?: string }
}): Clash[] {
  const start = mins(input.time)
  const end = start + input.durationMin
  const out: Clash[] = []
  for (const o of occurrencesOn(input.groups, input.date)) {
    if (o.cancelledBy) continue
    if (input.skip && o.groupId === input.skip.groupId && (!input.skip.date || o.date === input.skip.date || o.movedFrom === input.skip.date)) continue
    const s = mins(o.time)
    if (s < end && start < s + o.durationMin) out.push({ type: 'lesson', groupId: o.groupId, time: o.time })
  }
  for (const c of commitmentsOn(input.commitments, input.date)) {
    if (mins(c.from) < end && start < mins(c.to)) out.push({ type: 'commitment', name: c.name, time: c.from })
  }
  return out
}

/** The clashes of a weekly slot over its next four weeks from `from`, each with its date. */
export function weeklyClashes(input: { groups: Group[]; commitments: Commitment[]; slot: Slot; from: string; durationMin: number; groupId: string }): (Clash & { date: string })[] {
  let d = input.from
  while (weekdayOf(d) !== input.slot.weekday) d = addDays(d, 1)
  const out: (Clash & { date: string })[] = []
  for (let i = 0; i < 4; i++, d = addDays(d, 7)) {
    for (const c of clashesAt({ ...input, date: d, time: input.slot.time, skip: { groupId: input.groupId } })) out.push({ ...c, date: d })
  }
  return out
}

/**
 * A new weekly time for one of the group's slots, from `from` on. Lessons before stay as they were:
 * a group that already started ends the day before and a copy with the new time starts on `from`.
 */
export function changeSlot(g: Group, index: number, slot: Slot, from: string): { update: GroupInput } | { end: GroupInput; create: GroupInput } {
  const { id: _id, ...rest } = g
  const slots = g.slots.map((s, i) => (i === index ? slot : s))
  if (g.startDate >= from) return { update: { ...rest, slots } }
  const before = Object.fromEntries(Object.entries(g.exceptions).filter(([d]) => d < from))
  const after = Object.fromEntries(Object.entries(g.exceptions).filter(([d]) => d >= from))
  return {
    end: { ...rest, endDate: addDays(from, -1), exceptions: before },
    create: { ...rest, startDate: from, slots, exceptions: after },
  }
}
