import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/sora/600.css'
import '@fontsource/sora/700.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import './styles.css'
import App from './App'

// Cada vez que se vuelve a la app se busca una versión nueva; si la hay, se actualiza sola.
registerSW({
  immediate: true,
  onRegisteredSW: (_, registro) => document.addEventListener('visibilitychange', () => { if (!document.hidden) registro?.update().catch(() => {}) })
})
navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
