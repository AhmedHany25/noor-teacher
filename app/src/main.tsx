import { applyPhoto } from './lib/bgPhoto'
import '@fontsource/noto-sans-arabic/arabic-400.css'
import '@fontsource/noto-sans-arabic/arabic-500.css'
import '@fontsource/noto-sans-arabic/arabic-600.css'
import '@fontsource/noto-sans-arabic/arabic-700.css'
import '@fontsource/noto-naskh-arabic/arabic-500.css'
import '@fontsource/noto-naskh-arabic/arabic-700.css'
import '@fontsource/amiri/arabic-700.css'
import './styles/app.css'
import './styles/design-v2.css'
import './styles/screens-v2.css'
import './styles/games.css'
import './styles/games-fx.css'
import './styles/schedule.css'
import './styles/schedule-views.css'
import './styles/mushaf.css'
import './styles/task.css'
import './styles/noor.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { UpdateBanner } from './components/UpdateBanner'
import { AuthProvider } from './auth/AuthProvider'
import { reportWriteError } from './data/data'
import { firestoreRepos } from './data/firestoreRepos'
import { db, firebaseAuthApi } from './lib/firebase'
import { applyLook } from './lib/look'
import { startUpdates } from './lib/updates'

applyLook()
if (typeof indexedDB !== 'undefined') void applyPhoto()
startUpdates()

let authApi = firebaseAuthApi
let makeRepos = (uid: string) => firestoreRepos(db, uid, reportWriteError)

if (import.meta.env.DEV) {
  if (new URLSearchParams(location.search).has('demo')) sessionStorage.setItem('noor-demo', '1')
  if (sessionStorage.getItem('noor-demo')) {
    const demo = await import('./demo')
    authApi = demo.demoAuth
    makeRepos = demo.demoRepos()
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider api={authApi}>
      <BrowserRouter>
        <App makeRepos={makeRepos} />
        <UpdateBanner />
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
)
