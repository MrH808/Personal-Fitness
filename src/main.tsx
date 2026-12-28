import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { initSync } from './sync/engine'
import { watchForUpdates } from './lib/update'
import { loadLibrary } from './lib/exercises'

// ask the browser not to evict our data under storage pressure
navigator.storage?.persist?.().catch(() => {})
loadLibrary()
initSync()
watchForUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
