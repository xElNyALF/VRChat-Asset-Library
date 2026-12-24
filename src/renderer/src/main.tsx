import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import AuthGate from './AuthGate'
import './styles/app.css'
import './styles/stitch-remake.css'
import './styles/sidebar-redesign.css'
import { installUiZoom } from './ui-zoom'

try {
  const savedLayout = localStorage.getItem('ui-layout') || 'classic'
  // Los diseños retirados vuelven al clásico.
  document.documentElement.dataset.layout = ['neon', 'explorador', 'studio'].includes(savedLayout) ? 'classic' : savedLayout
} catch { document.documentElement.dataset.layout = 'classic' }

installUiZoom()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate><App /></AuthGate>
  </StrictMode>
)
