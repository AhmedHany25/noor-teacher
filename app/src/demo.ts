import type { AuthApi } from './auth/auth'
import type { Academy } from './domain/academy'
import type { Session } from './domain/attendance'
import type { Commitment } from './domain/commitment'
import type { Group, Weekday } from './domain/schedule'
import type { Student } from './domain/student'
import { memoryRepos } from './data/memoryRepos'

/** Dev-server only: signed in on made-up students, nothing reaches Firestore. */
export const demoAuth: AuthApi = {
  onChange: (cb) => {
    cb({ uid: 'demo', name: 'معلم تجريبي', email: null, photoUrl: null })
    return () => {}
  },
  signIn: async () => {},
  signOut: async () => {
    sessionStorage.removeItem('noor-demo')
    location.href = '/'
  },
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function seed() {
  const today = new Date()
  const wd = today.getDay()
  const academies: Academy[] = [
    { id: 'a1', name: 'أكاديمية الفرقان', currency: 'جنيه', payMode: 'session', rate: 30, archived: false, cycleLessons: 8, remindHours: 3 },
    { id: 'a2', name: 'أكاديمية النور', currency: 'جنيه', payMode: 'session', rate: 40, archived: false, cycleLessons: 12 },
  ]
  const names = ['يوسف أحمد', 'مريم علي', 'عمر خالد', 'جنى محمود', 'آدم سامي', 'ليلى حسن']
  const students: Student[] = names.map((name, i) => ({
    id: `s${i + 1}`,
    name,
    academyId: i % 2 ? 'a2' : 'a1',
    status: 'active',
    createdAt: 1,
    // يوسف and آدم are brothers, to try a swap.
    ...(i === 0 || i === 4 ? { familyId: 'demo-family' } : {}),
    // The account is started for all but ليلى (frozen at zero until «ابدأ حسابه»).
    ...(i === 5 ? {} : { ledgerFresh: iso(new Date(today.getTime() - 40 * 864e5)) }),
    task: {
      date: iso(today),
      memorize: { from: { s: 78, a: 11 + i * 3 }, to: { s: 78, a: 15 + i * 3 } },
      recite: { from: { s: 78, a: 1 }, to: { s: 78, a: 10 + i * 3 } },
    },
  }))
  const times = ['09:00', '11:30', '16:00', '17:30', '19:00', '20:30']
  const groups: Group[] = students.map((s, i) => ({
    id: `g${i + 1}`,
    studentIds: [s.id],
    startDate: '2026-10-01',
    slots: [
      { weekday: ((wd + (i % 3 === 0 ? 0 : i)) % 7) as Weekday, time: times[i] },
      { weekday: ((wd + 3 + i) % 7) as Weekday, time: times[i] },
    ],
    durationMin: 30,
    pausedMonths: [],
    exceptions: {},
    archived: false,
  }))
  const sessions: Session[] = []
  for (let back = 1; back <= 28; back++) {
    const d = new Date(today)
    d.setDate(d.getDate() - back)
    for (const g of groups) {
      const slot = g.slots.find((x) => x.weekday === d.getDay())
      if (!slot) continue
      const status = back % 9 === 0 ? 'a' : back % 13 === 0 ? 'e' : 'p'
      sessions.push({
        id: `${g.id}_${iso(d)}`,
        groupId: g.id,
        date: iso(d),
        time: slot.time,
        kind: 'regular',
        attendance: { [g.studentIds[0]]: { status, billable: status !== 'e' } },
        // A few made-up mistakes in النبأ and عبس, some on the same words, so the log has something to show.
        notes:
          status === 'p' && (back + Number(g.id.slice(1))) % 3 !== 0
            ? {
                [g.studentIds[0]]: {
                  mistakes: [
                    { s: 78, a: 1 + (back % 4), w: 0, type: 'hifz' as const },
                    ...(back % 2 ? [{ s: 80, a: 1 + (back % 3), w: 1, type: 'hifz' as const, note: 'مد' }] : []),
                  ],
                },
              }
            : undefined,
        updatedAt: 1,
      })
    }
  }
  // A commitment every day, so Today and the schedule show one.
  const commitments: Commitment[] = [{ id: 'k1', name: 'تسميع على الشيخ', kind: 'sheikh', slots: ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((weekday) => ({ weekday, from: '13:00', to: '14:00' })), archived: false }]
  return { academies, students, groups, sessions, commitments }
}

export function demoRepos() {
  const repos = memoryRepos(seed())
  return () => repos
}
