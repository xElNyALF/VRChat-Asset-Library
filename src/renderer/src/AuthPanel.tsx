import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import type { FamilyState } from '../../shared/types'
import './styles/auth.css'

function readableError(reason: unknown): string {
  const raw = reason instanceof Error ? reason.message : ''
  const text = raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  if (/invalid login credentials/i.test(text)) return 'El correo o la contraseña no coinciden. Revísalos y vuelve a intentarlo.'
  if (/email not confirmed/i.test(text)) return 'Aún falta confirmar tu correo. Abre el enlace que te enviamos.'
  if (/already registered/i.test(text)) return 'Ese correo ya tiene una cuenta. Inicia sesión.'
  if (/fetch failed|network|timeout/i.test(text)) return 'No hay conexión con el servicio. Revisa internet y vuelve a intentarlo.'
  return text || 'No se pudo completar. Vuelve a intentarlo.'
}

export default function AuthPanel({ onState }: { onState: (state: FamilyState) => void }) {
  const [register, setRegister] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const pick = (value: boolean) => { setRegister(value); setError(''); setNotice('') }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const state = register
        ? await window.family.signUp({ email, password, displayName: name })
        : await window.family.signIn({ email, password })
      if (!state.authenticated) { setRegister(false); setNotice(state.message ?? 'Revisa tu correo y después inicia sesión.') }
      onState(state)
    } catch (reason) { setError(readableError(reason)) }
    finally { setBusy(false) }
  }

  return <form className="au-form" onSubmit={(event) => void submit(event)}>
    <div className="au-switch">
      <button type="button" aria-pressed={!register} onClick={() => pick(false)} disabled={busy}>Iniciar sesión</button>
      <button type="button" aria-pressed={register} onClick={() => pick(true)} disabled={busy}>Crear cuenta</button>
    </div>
    {register && <label>Nombre que verán los demás<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} autoComplete="nickname" required /></label>}
    <label>Correo electrónico<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
    <label>Contraseña
      <span className="au-password">
        <input type={visible ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} required />
        <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </span>
      {register && <small>Mínimo 8 caracteres.</small>}
    </label>
    {error && <p className="au-error" role="alert">{error}</p>}
    {notice && <p className="au-notice" role="status">{notice}</p>}
    <button className="au-submit" type="submit" disabled={busy}>
      {busy && <LoaderCircle size={16} className="au-spin" />}
      {busy ? (register ? 'Creando cuenta…' : 'Iniciando sesión…') : register ? 'Crear cuenta' : 'Iniciar sesión'}
    </button>
  </form>
}
