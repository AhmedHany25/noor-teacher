import type { CelebSettings } from '../domain/celebrations'
import type { GameId } from '../domain/gameCatalog'
import type { DaysOff } from '../domain/dayPlan'
import type { NoteKind } from '../domain/tajweed'
import type { Academy, AcademyInput } from '../domain/academy'
import type { Session, SessionInput } from '../domain/attendance'
import type { CalendarSettings, CalendarStatus } from '../domain/calendarSync'
import type { Board, BoardInput } from '../domain/board'
import type { CardDesign, CardDesignInput } from '../domain/cardDesign'
import type { TafsirPic, TafsirPicInput } from '../domain/tafsirPics'
import type { Commitment, CommitmentInput } from '../domain/commitment'
import type { Payment, PaymentInput } from '../domain/dues'
import type { WorkDays } from '../domain/freeTime'
import type { GameContent, GameContentInput } from '../domain/gameContent'
import type { BackupData } from '../domain/importData'
import type { NotifySettings } from '../domain/reminders'
import type { Group, GroupInput, Weekday } from '../domain/schedule'
import type { LessonChange, LessonChangeInput } from '../domain/lessonLog'
import type { SheetEntry, SheetEntryInput } from '../domain/sheet'
import type { Student, StudentInput } from '../domain/student'

export type Unsubscribe = () => void

/**
 * A live collection. Writes return immediately: Firestore applies them to the local cache
 * at once and syncs in the background, so the app never waits on the network.
 * `update` replaces every field of the input; a field set to `undefined` is removed.
 */
export type CollectionRepo<T extends { id: string }, I> = {
  subscribe: (cb: (list: T[]) => void, onError: (e: Error) => void) => Unsubscribe
  create: (input: I) => string
  update: (id: string, input: I) => void
  /** Creates or fully replaces the document with this id. */
  put: (id: string, input: I) => void
  remove: (id: string) => void
  /** Changes only the given fields; a field set to `undefined` is removed. */
  patch: (id: string, fields: Partial<Omit<T, 'id'>>) => void
}

/** The teacher's own settings document, users/{uid}. */
export type Profile = {
  notify?: NotifySettings
  /** Bell: notifications before this time (ms) count as read. */
  notifySeenAt?: number
  /** Notifications opened one by one (ids, the last few days only). */
  notifyRead?: string[]
  /** Clashes the teacher took off the notifications (their sentence). */
  clashHidden?: string[]
  /** Payments taken out of «استلمت الشهر ده» by the reset button (ids). */
  receivedHidden?: string[]
  /** The day students' months were started fresh from; lessons before it are left out of the dues. */
  cyclesFrom?: string
  /** The teacher's own ready words on the whiteboard. */
  boardPhrases?: string[]
  /** The whiteboard look new boards start with (the last one picked). */
  boardTheme?: string
  /** The words on the mistakes picture by number of mistakes, and the sad face (see lib/cards Verdicts). */
  /** When a mistake is marked «repeated» (lesson list and picture); see domain/notes RepeatRule. */
  repeatRule?: { on?: boolean; by?: 'word' | 'ayah'; times?: number; text?: string }
  /** Built-in picture designs the teacher hid. */
  hiddenCardStyles?: string[]
  cardVerdicts?: {
    perfect?: string
    good?: string
    ok?: string
    sad?: string
    goodMax?: number
    sadFace?: boolean
    levels?: { upTo: number; text: string; emoji: string; face: 'happy' | 'sad' | 'none'; design?: string }[]
  }
  /** Working hours for the free-time view, Egypt time "HH:mm". */
  workHours?: { from: string; to: string }
  /** Working hours per weekday (`null` = day off), overriding `workHours`. */
  workDays?: WorkDays
  /** Days off from the job: weekly «شغل» commitments do not happen then (lessons are not affected). */
  jobDaysOff?: Weekday[]
  /** Shortest gap counted as free time, in minutes. */
  minFreeGap?: number
  /** «أجازة» stretches: no lessons and no free time from one date to another. */
  daysOff?: DaysOff[]
  /** The teacher asked for a test notification at this time (ms); the sender delivers it and clears it. */
  testPushAt?: number
  /** Google calendars the sender fills, so the phone rings without internet. */
  calendar?: CalendarSettings
  /** How the calendar sync is doing; written by the sender. */
  calendarStatus?: CalendarStatus
  /** The teacher's own WhatsApp reminder to families; null = the default. */
  reminderTemplate?: string | null
  /** The teacher's own ready notes for mistakes, each with the colour it gives the word in the mushaf. */
  noteKinds?: NoteKind[]
  /** The ready-made games content was loaded once (so deleted items do not come back). */
  gameSeeded?: boolean
  /** What the student sees after an answer in a game (see domain/celebrations). */
  celebrations?: CelebSettings
  /** Games the teacher plays often together, started with one tap (named). */
  gamePresets?: { name: string; games: GameId[] }[]
}

/** When a student reminder was sent, users/{uid}/studentReminders/{key}. */
export type ReminderMark = { id: string; sentAt: number }

/** Delivered notifications are kept this many days, then removed. */
export const NOTIFY_KEEP_DAYS = 2

/** A reminder the sender delivered, users/{uid}/notifyLog/{key}. */
export type NotificationEntry = { id: string; date: string; at: number; title?: string; body?: string; url?: string; delivered?: number }

/** A browser that receives reminders, users/{uid}/devices/{token}. */
export type Device = { id: string; token: string; label: string; createdAt: number }

export type ProfileRepo = {
  subscribe: (cb: (p: Profile) => void, onError: (e: Error) => void) => Unsubscribe
  patch: (fields: Partial<Profile>) => void
}

export type Repos = {
  students: CollectionRepo<Student, StudentInput>
  academies: CollectionRepo<Academy, AcademyInput>
  groups: CollectionRepo<Group, GroupInput>
  sessions: CollectionRepo<Session, SessionInput>
  /** Changes to lessons after they were recorded (see withLessonLog). */
  lessonLog: CollectionRepo<LessonChange, LessonChangeInput>
  /** The teacher's own sheet of lessons, marked by hand (id = studentId_date). */
  sheet: CollectionRepo<SheetEntry, SheetEntryInput>
  payments: CollectionRepo<Payment, PaymentInput>
  devices: CollectionRepo<Device, Omit<Device, 'id'>>
  reminderMarks: CollectionRepo<ReminderMark, Omit<ReminderMark, 'id'>>
  gameContent: CollectionRepo<GameContent, GameContentInput>
  cardDesigns: CollectionRepo<CardDesign, CardDesignInput>
  /** The teacher's own pictures and words for the illustrated tafsir (id = «s:a»). */
  tafsirPics: CollectionRepo<TafsirPic, TafsirPicInput>
  commitments: CollectionRepo<Commitment, CommitmentInput>
  /** Whiteboards, one per student (id = student id) and «general». */
  boards: CollectionRepo<Board, BoardInput>
  profile: ProfileRepo
  /** Delivered reminders of the last 30 days, newest first. */
  notifications: { subscribe: (cb: (list: NotificationEntry[]) => void, onError: (e: Error) => void) => Unsubscribe }
  /** Writes a whole backup (keeping ids, so importing twice does not duplicate). Returns at once. */
  importAll: (data: BackupData) => void
  /** Old-site data kept for later versions (plans, progress, marks). */
  loadLegacy: () => Promise<Record<string, unknown>>
}
