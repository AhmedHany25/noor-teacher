import type { Board } from '../domain/board'
import type { Commitment } from '../domain/commitment'
import type { CardDesign } from '../domain/cardDesign'
import type { TafsirPic } from '../domain/tafsirPics'
import type { GameContent } from '../domain/gameContent'
import { createContext, useContext, useEffect, useState, useMemo } from 'react'
import type { Academy } from '../domain/academy'
import type { Session } from '../domain/attendance'
import type { Payment } from '../domain/dues'
import type { LessonChange } from '../domain/lessonLog'
import type { SheetEntry } from '../domain/sheet'
import type { Group } from '../domain/schedule'
import type { Student } from '../domain/student'
import type { CollectionRepo, Device, NotificationEntry, Profile, ReminderMark, Repos } from './repos'

export type DataContextValue = {
  repos: Repos
  notify: (message: string) => void
}

export const DataContext = createContext<DataContextValue | null>(null)

/** Dispatched on window when a background Firestore write is rejected. */
export const WRITE_ERROR_EVENT = 'noor:write-error'

export function reportWriteError(e: Error) {
  console.error('Firestore write failed', e)
  window.dispatchEvent(new Event(WRITE_ERROR_EVENT))
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside <DataProvider>')
  return ctx
}

export type Live<T> = { items: T[]; loading: boolean }

function useLive<T extends { id: string }>(repo: CollectionRepo<T, never>): Live<T> {
  const { notify } = useData()
  const [state, setState] = useState<Live<T>>({ items: [], loading: true })
  const subscribe = repo.subscribe
  useEffect(
    () =>
      subscribe(
        (items) => setState({ items, loading: false }),
        () => {
          setState((s) => ({ ...s, loading: false }))
          notify('تعذّر تحميل البيانات. تأكد من الاتصال ثم أعد فتح التطبيق.')
        },
      ),
    [subscribe, notify],
  )
  return state
}

/** Every student, deleted ones included: for dues, past lessons and the backup. */
export const useAllStudents = (): Live<Student> => useLive(useData().repos.students)
export function useStudents(): Live<Student> {
  const { items, loading } = useAllStudents()
  return { items: useMemo(() => items.filter((s) => !s.deletedAt), [items]), loading }
}
export const useAcademies = (): Live<Academy> => useLive(useData().repos.academies)
export const useGroups = (): Live<Group> => useLive(useData().repos.groups)
export const useSessions = (): Live<Session> => useLive(useData().repos.sessions)
export const usePayments = (): Live<Payment> => useLive(useData().repos.payments)
export const useLessonLog = (): Live<LessonChange> => useLive(useData().repos.lessonLog)
export const useSheet = (): Live<SheetEntry> => useLive(useData().repos.sheet)
export const useDevices = (): Live<Device> => useLive(useData().repos.devices)
export const useReminderMarks = (): Live<ReminderMark> => useLive(useData().repos.reminderMarks)
export const useGameContent = (): Live<GameContent> => useLive(useData().repos.gameContent)
export const useCardDesigns = (): Live<CardDesign> => useLive(useData().repos.cardDesigns)
export const useTafsirPics = (): Live<TafsirPic> => useLive(useData().repos.tafsirPics)
export const useCommitments = (): Live<Commitment> => useLive(useData().repos.commitments)
export const useBoards = (): Live<Board> => useLive(useData().repos.boards)

/** Delivered reminders (last few days, newest first). */
export function useNotifications(): { items: NotificationEntry[]; loading: boolean } {
  const { repos } = useData()
  const [state, setState] = useState<{ items: NotificationEntry[]; loading: boolean }>({ items: [], loading: true })
  const subscribe = repos.notifications.subscribe
  useEffect(
    () =>
      subscribe(
        (items) => setState({ items, loading: false }),
        () => setState((s) => ({ ...s, loading: false })),
      ),
    [subscribe],
  )
  return state
}

/** The teacher's settings document (reminder choices, …). */
export function useProfile(): { profile: Profile; loading: boolean } {
  const { repos, notify } = useData()
  const [state, setState] = useState<{ profile: Profile; loading: boolean }>({ profile: {}, loading: true })
  const subscribe = repos.profile.subscribe
  useEffect(
    () =>
      subscribe(
        (profile) => setState({ profile, loading: false }),
        () => {
          setState((s) => ({ ...s, loading: false }))
          notify('تعذّر تحميل الإعدادات.')
        },
      ),
    [subscribe, notify],
  )
  return state
}
