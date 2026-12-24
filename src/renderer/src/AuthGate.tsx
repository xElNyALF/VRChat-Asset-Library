import { useEffect, useState, type ReactNode } from 'react'
import { Minus, Square, X } from 'lucide-react'
import AuthPanel from './AuthPanel'
import appIcon from './assets/atlas-app-icon.png'

const SEEN_KEY = 'vral-welcome-seen'
const seen = () => { try { return localStorage.getItem(SEEN_KEY) === '1' } catch { return false } }
const remember = () => { try { localStorage.setItem(SEEN_KEY, '1') } catch { /* sin almacenamiento */ } }

export default function AuthGate({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<'checking' | 'welcome' | 'app'>('checking')

  useEffect(() => {
    let alive = true
    window.family.getState()
      .then((state) => {
        if (!alive) return
        if (state.authenticated) remember()
        const ask = state.configured && !state.authenticated && !seen()
        setStep((current) => current === 'checking' ? (ask ? 'welcome' : 'app') : current)
      })
      .catch(() => { if (alive) setStep('app') })
    return () => { alive = false }
  }, [])

  const enter = () => { remember(); setStep('app') }

  if (step === 'app') return <>{children}</>

  return <div className="au-screen">
    <div className="au-titlebar">
      <button type="button" aria-label="Minimizar" onClick={() => window.library.windowMinimize()}><Minus size={15} /></button>
      <button type="button" aria-label="Maximizar" onClick={() => window.library.windowToggleMaximize()}><Square size={12} /></button>
      <button type="button" aria-label="Cerrar" onClick={() => window.library.windowClose()}><X size={15} /></button>
    </div>
    <main className="au-column">
      <div className="au-brand"><img src={appIcon} alt="" draggable={false} /><span>VRChat Asset Library</span></div>
      {step === 'checking'
        ? <div role="status">
            <h1>Iniciando sesión…</h1>
            <div className="au-bar" />
            <button type="button" className="au-skip" onClick={() => setStep('app')}>Entrar sin esperar</button>
          </div>
        : <>
            <h1>Te damos la bienvenida</h1>
            <p className="au-lead">Entra para compartir Assets y Bases en una biblioteca privada de hasta 10 personas.</p>
            <AuthPanel onState={(state) => { if (state.authenticated) enter() }} />
            <button type="button" className="au-skip" onClick={enter}>Usar sin cuenta</button>
          </>}
    </main>
  </div>
}
