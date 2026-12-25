import type { Board, BoardInput } from '../domain/board'
import type { Commitment, CommitmentInput } from '../domain/commitment'
import type { CardDesign, CardDesignInput } from '../domain/cardDesign'
import type { TafsirPic, TafsirPicInput } from '../domain/tafsirPics'
import type { GameContent, GameContentInput } from '../domain/gameContent'
import type { Academy } from '../domain/academy'
import type { Session } from '../domain/attendance'
import type { Payment } from '../domain/dues'
import type { LessonChange, LessonChangeInput } from '../domain/lessonLog'
import type { SheetEntry, SheetEntryInput } from '../domain/sheet'
import { BACKUP_COLLECTIONS, type BackupData } from '../domain/importData'
import type { Group } from '../domain/schedule'
import type { Student } from '../domain/student'
import type { CollectionRepo, Device, NotificationEntry, Profile, ReminderMark, Repos } from './repos'

type Store<T> = { all: () => T[] }

function memRepo<T extends { id: string }, I extends object>(prefix: string, seed: T[], onCreate: () => object = () => ({})): CollectionRepo<T, I> & Store<T> {
  let items = [...seed]
  const listeners = new Set<(l: T[]) => void>()
  const emit = () => listeners.forEach((l) => l([...items]))
  const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
  let n = 0
  return {
    all: () => [...items],
    subscribe: (cb) => {
      listeners.add(cb)
      cb([...items])
      return () => {
        listeners.delete(cb)
      }
    },
    create: (input) => {
      // Never reuse an id the seed already has.
      let id = `${prefix}${++n}`
      while (items.some((x) => x.id === id)) id = `${prefix}${++n}`
      items.push({ ...clean(input), ...onCreate(), id } as unknown as T)
      emit()
      return id
    },
    update: (id, input) => {
      items = items.map((x) => {
        if (x.id !== id) return x
        const next: Record<string, unknown> = { ...x, ...input }
        for (const [k, v] of Object.entries(input)) if (v === undefined) delete next[k]
        return next as T
      })
      emit()
    },
    put: (id, input) => {
      const next = { ...clean(input), id } as unknown as T
      items = items.some((x) => x.id === id) ? items.map((x) => (x.id === id ? next : x)) : [...items, next]
      emit()
    },
    remove: (id) => {
      items = items.filter((x) => x.id !== id)
      emit()
    },
    patch: (id, fields) => {
      items = items.map((x) => {
        if (x.id !== id) return x
        const next: Record<string, unknown> = { ...x, ...fields }
        for (const [k, v] of Object.entries(fields)) if (v === undefined) delete next[k]
        return next as T
      })
      emit()
    },
  }
}

/** In-memory repos with the same contract as Firestore, for tests. */
export function memoryRepos(
  seed: {
    students?: Student[]
    academies?: Academy[]
    groups?: Group[]
    sessions?: Session[]
    payments?: Payment[]
    lessonLog?: LessonChange[]
    sheet?: SheetEntry[]
    gameContent?: GameContent[]
    cardDesigns?: CardDesign[]
    tafsirPics?: TafsirPic[]
    commitments?: Commitment[]
    boards?: Board[]
    profile?: Profile
    notifications?: NotificationEntry[]
  } = {},
) {
  let legacy: Record<string, unknown> = {}
  let profile: Profile = seed.profile ?? {}
  const profileListeners = new Set<(p: Profile) => void>()
  const repos = {
    students: memRepo<Student, Omit<Student, 'id' | 'createdAt'>>('s', seed.students ?? [], () => ({ createdAt: 1 })),
    academies: memRepo<Academy, Omit<Academy, 'id'>>('a', seed.academies ?? []),
    groups: memRepo<Group, Omit<Group, 'id'>>('g', seed.groups ?? []),
    sessions: memRepo<Session, Omit<Session, 'id'>>('x', seed.sessions ?? []),
    payments: memRepo<Payment, Omit<Payment, 'id'>>('p', seed.payments ?? []),
    lessonLog: memRepo<LessonChange, LessonChangeInput>('l', seed.lessonLog ?? []),
    sheet: memRepo<SheetEntry, SheetEntryInput>('sh', seed.sheet ?? []),
    devices: memRepo<Device, Omit<Device, 'id'>>('d', []),
    reminderMarks: memRepo<ReminderMark, Omit<ReminderMark, 'id'>>('r', []),
    gameContent: memRepo<GameContent, GameContentInput>('c', seed.gameContent ?? []),
    cardDesigns: memRepo<CardDesign, CardDesignInput>('cd', seed.cardDesigns ?? []),
    tafsirPics: memRepo<TafsirPic, TafsirPicInput>('tp', seed.tafsirPics ?? []),
    commitments: memRepo<Commitment, CommitmentInput>('k', seed.commitments ?? []),
    boards: memRepo<Board, BoardInput>('b', seed.boards ?? []),
  }
  return {
    ...repos,
    importAll: (data: BackupData) => {
      for (const name of BACKUP_COLLECTIONS) {
        const r = repos[name] as unknown as CollectionRepo<{ id: string }, object>
        for (const { id, ...rest } of (data[name] ?? []) as { id: string }[]) r.put(id, rest)
      }
      if (data.profile) {
        profile = { ...profile, ...(data.profile as Profile) }
        profileListeners.forEach((l) => l(profile))
      }
      legacy = { ...legacy, ...data.legacy }
    },
    loadLegacy: async () => legacy,
    notifications: {
      subscribe: (cb: (l: NotificationEntry[]) => void) => {
        cb([...(seed.notifications ?? [])].sort((a, b) => b.at - a.at))
        return () => {}
      },
    },
    profile: {
      subscribe: (cb: (p: Profile) => void) => {
        profileListeners.add(cb)
        cb(profile)
        return () => {
          profileListeners.delete(cb)
        }
      },
      patch: (fields: Partial<Profile>) => {
        profile = { ...profile, ...fields }
        profileListeners.forEach((l) => l(profile))
      },
    },
    /** Test helper: the profile as stored. */
    profileNow: () => profile,
  } satisfies Repos & { profileNow: () => Profile }
}
