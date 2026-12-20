import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted fonts (bundled by Vite, no third-party requests).
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/instrument-sans'
import App from './app/App.jsx'
import './styles/index.css'
import './styles/luxury-house.css'
import './styles/brand.css'
import { installStaleChunkRecovery } from './utils/staleChunks.js'

installStaleChunkRecovery()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
