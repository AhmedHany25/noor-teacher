import '@fontsource/cairo/arabic-400.css'
import '@fontsource/cairo/arabic-600.css'
import '@fontsource/cairo/arabic-700.css'
import '@fontsource/amiri/arabic-700.css'
import './styles/app.css'
import './styles/design-v2.css'
import './styles/screens-v2.css'
import './styles/games.css'
import './styles/games-fx.css'
import './styles/schedule.css'
import './styles/schedule-views.css'
import './styles/design-glass.css'
import './styles/mushaf.css'
import './styles/task.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { Backdrop } from './components/Backdrop'
import { UpdateBanner } from './components/UpdateBanner'
import { AuthProvider } from './auth/AuthProvider'
import { reportWriteError } from './data/data'
import { firestoreRepos } from './data/firestoreRepos'
import { db, firebaseAuthApi } from './lib/firebase'
import { applyLook } from './lib/look'
import { startUpdates } from './lib/updates'

applyLook()
startUpdates()

const makeRepos = (uid: string) => firestoreRepos(db, uid, reportWriteError)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider api={firebaseAuthApi}>
      <Backdrop />
      <BrowserRouter>
        <App makeRepos={makeRepos} />
        <UpdateBanner />
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
)
