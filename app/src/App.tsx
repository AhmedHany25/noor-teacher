import { useMemo } from 'react'
import { TafsirPicsScreen } from './screens/mushaf/TafsirPicsScreen'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './auth/auth'
import { AppShell } from './components/AppShell'
import { DataProvider } from './data/DataProvider'
import { withLessonLog } from './data/lessonLog'
import type { Repos } from './data/repos'
import { ClockContext, TEACHER_TZ } from './lib/clock'
import { AccountScreen } from './screens/account/AccountScreen'
import { ReceiveScreen } from './screens/account/ReceiveScreen'
import { StartScreen } from './screens/account/StartScreen'
import { AcademyFormScreen } from './screens/academies/AcademyFormScreen'
import { GroupFormScreen } from './screens/groups/GroupFormScreen'
import { TrialFormScreen } from './screens/groups/TrialFormScreen'
import { BoardScreen } from './screens/board/BoardScreen'
import { AttendanceScreen } from './screens/lessons/AttendanceScreen'
import { LessonScreen } from './screens/lessons/LessonScreen'
import { ReviewScreen } from './screens/lessons/ReviewScreen'
import { GameContentScreen } from './screens/games/GameContentScreen'
import { GamePlayScreen, GameSeriesScreen } from './screens/games/GamePlayScreen'
import { GamesScreen } from './screens/games/GamesScreen'
import { MoreScreen } from './screens/MoreScreen'
import { CommitmentFormScreen } from './screens/schedule/CommitmentFormScreen'
import { CommitmentsScreen } from './screens/schedule/CommitmentsScreen'
import { RescheduleScreen } from './screens/schedule/RescheduleScreen'
import { ScheduleScreen } from './screens/schedule/ScheduleScreen'
import { MistakesScreen } from './screens/mushaf/MistakesScreen'
import { MushafScreen } from './screens/mushaf/MushafScreen'
import { NotificationsScreen } from './screens/NotificationsScreen'
import { PlannedScreen } from './screens/PlannedScreen'
import { PlayScreen } from './screens/play/PlayScreen'
import { SettingsScreen } from './screens/settings/SettingsScreen'
import { PictureDesignsScreen } from './screens/settings/PictureDesignsScreen'
import { CardDesignScreen } from './screens/settings/CardDesignScreen'
import { SignInScreen } from './screens/SignInScreen'
import { RatingsScreen } from './screens/ratings/RatingsScreen'
import { StudentFormScreen } from './screens/students/StudentFormScreen'
import { StudentProfileScreen } from './screens/students/StudentProfileScreen'
import { StudentsScreen } from './screens/students/StudentsScreen'
import { TodayScreen } from './screens/TodayScreen'

type AppProps = {
  makeRepos: (uid: string) => Repos
  /** Fixed time for tests; the live clock is used when omitted. */
  now?: Date
  timeZone?: string
}

export function App({ makeRepos, now, timeZone }: AppProps) {
  const auth = useAuth()
  const clock = useMemo(() => ({ fixed: now, timeZone: timeZone ?? TEACHER_TZ }), [now, timeZone])
  const { pathname } = useLocation()

  // The students' games are public: no sign-in, nothing read from the teacher's data.
  if (pathname === '/play') return <PlayScreen />

  if (auth.status === 'loading') {
    return (
      <div className="splash" role="status" aria-label="جارٍ التحميل">
        <img src="/pwa-192x192.png" alt="" />
      </div>
    )
  }

  if (auth.status === 'signedOut') return <SignInScreen />

  return (
    <ClockContext.Provider value={clock}>
      <SignedInApp uid={auth.user.uid} makeRepos={makeRepos} />
    </ClockContext.Provider>
  )
}

function SignedInApp({ uid, makeRepos }: { uid: string; makeRepos: (uid: string) => Repos }) {
  // Every change to a recorded lesson goes to the lesson log, wherever it is made.
  const repos = useMemo(() => withLessonLog(makeRepos(uid)), [uid, makeRepos])

  return (
    <DataProvider repos={repos}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<TodayScreen />} />
          <Route path="students" element={<StudentsScreen />} />
          <Route path="students/new" element={<StudentFormScreen />} />
          <Route path="students/:id" element={<StudentProfileScreen />} />
          <Route path="students/:id/edit" element={<StudentFormScreen />} />
          <Route path="ratings" element={<RatingsScreen />} />
          <Route path="groups" element={<Navigate to="/schedule" replace />} />
          <Route path="groups/new" element={<GroupFormScreen />} />
          <Route path="groups/:id" element={<GroupFormScreen />} />
          <Route path="trial/new" element={<TrialFormScreen />} />
          <Route path="lessons/:groupId/:date" element={<LessonScreen />} />
          <Route path="review" element={<ReviewScreen />} />
          <Route path="attendance" element={<AttendanceScreen />} />
          <Route path="academies" element={<AccountScreen />} />
          <Route path="academies/new" element={<AcademyFormScreen />} />
          <Route path="academies/review" element={<Navigate to="/academies/start" replace />} />
          <Route path="academies/start" element={<StartScreen />} />
          <Route path="academies/old" element={<Navigate to="/academies" replace />} />
          <Route path="academies/:id" element={<AcademyFormScreen />} />
          <Route path="payments/new" element={<ReceiveScreen />} />
          <Route path="settings" element={<SettingsScreen />} />
          <Route path="designs" element={<PictureDesignsScreen />} />
          <Route path="designs/new" element={<CardDesignScreen />} />
          <Route path="designs/:id" element={<CardDesignScreen />} />
          <Route path="more" element={<MoreScreen />} />
          <Route path="mushaf" element={<MushafScreen />} />
          <Route path="mistakes" element={<MistakesScreen />} />
          <Route path="tafsir-pics" element={<TafsirPicsScreen />} />
          <Route path="schedule" element={<ScheduleScreen />} />
          <Route path="reschedule" element={<RescheduleScreen />} />
          <Route path="commitments" element={<CommitmentsScreen />} />
          <Route path="commitments/new" element={<CommitmentFormScreen />} />
          <Route path="commitments/:id" element={<CommitmentFormScreen />} />
          <Route path="games" element={<GamesScreen />} />
          <Route path="games/content" element={<GameContentScreen />} />
          <Route path="games/series" element={<GameSeriesScreen />} />
          <Route path="games/:game" element={<GamePlayScreen />} />
          <Route path="notifications" element={<NotificationsScreen />} />
          <Route path="board" element={<BoardScreen />} />
          <Route path="board/:studentId" element={<BoardScreen />} />
          <Route path="*" element={<PlannedScreen title="الصفحة غير موجودة" what="ارجع إلى «اليوم» من القائمة." />} />
        </Route>
      </Routes>
    </DataProvider>
  )
}
