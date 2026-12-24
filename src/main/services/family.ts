import fs from 'node:fs'
import { Buffer } from 'node:buffer'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import type { FamilyApi, FamilyGroupSummary, FamilyItem, FamilyMember, FamilyRole, FamilyShareInput, FamilyState } from '../../shared/types'
import { getSetting, setSetting } from '../database/database'

type SupabaseSession = {
  access_token: string
  refresh_token: string
  expires_at?: number
  expires_in?: number
  token_type?: string
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> }
}

type DbRow = Record<string, unknown>
let activeSession: SupabaseSession | null = null
let refreshPromise: Promise<SupabaseSession | null> | null = null

const SESSION_FILE = 'family-session.secure'
const roles: FamilyRole[] = ['owner', 'admin', 'editor', 'contributor', 'reader']

const FAMILY_OFFLINE_CACHE_SETTING = 'familyOfflineSnapshot'
const BUNDLED_SUPABASE_URL = process.env.VRAL_SUPABASE_URL || 'https://gradbvpxnsgsnzvzxfqh.supabase.co'
const BUNDLED_SUPABASE_KEY = process.env.VRAL_SUPABASE_PUBLISHABLE_KEY || process.env.VRAL_SUPABASE_ANON_KEY || ''

type FamilyOfflineSnapshot = {
  userId: string
  group: FamilyGroupSummary
  members: FamilyMember[]
  items: FamilyItem[]
  activity: FamilyState['activity']
  autoShareNewItems: boolean
  cachedAt: string
}

function config(): { url: string; anonKey: string } {
  const storedUrl = getSetting('familySupabaseUrl', '').replace(/\/$/, '')
  const storedKey = getSetting('familySupabaseAnonKey', '')
  // A packaged build carries one app-wide public Supabase configuration. Existing
  // per-device settings remain as a development/legacy fallback only.
  const bundledReady = Boolean(BUNDLED_SUPABASE_URL && BUNDLED_SUPABASE_KEY)
  return bundledReady
    ? { url: BUNDLED_SUPABASE_URL.replace(/\/$/, ''), anonKey: BUNDLED_SUPABASE_KEY }
    : { url: storedUrl || BUNDLED_SUPABASE_URL, anonKey: storedKey }
}

function readOfflineSnapshot(userId: string): FamilyOfflineSnapshot | null {
  try {
    const raw = getSetting(FAMILY_OFFLINE_CACHE_SETTING, '')
    if (!raw) return null
    const parsed = JSON.parse(raw) as FamilyOfflineSnapshot
    if (!parsed || parsed.userId !== userId || !parsed.group?.id || !Array.isArray(parsed.items) || !Array.isArray(parsed.members)) return null
    return parsed
  } catch { return null }
}

function saveOfflineSnapshot(state: FamilyState, userId: string): void {
  if (!state.group) {
    setSetting(FAMILY_OFFLINE_CACHE_SETTING, '')
    return
  }
  const snapshot: FamilyOfflineSnapshot = {
    userId,
    group: state.group,
    members: state.members,
    items: state.items,
    activity: state.activity,
    autoShareNewItems: state.autoShareNewItems,
    cachedAt: new Date().toISOString()
  }
  setSetting(FAMILY_OFFLINE_CACHE_SETTING, JSON.stringify(snapshot))
}

function clearOfflineSnapshot(): void {
  setSetting(FAMILY_OFFLINE_CACHE_SETTING, '')
}

function isConnectivityError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  if (error && typeof error === 'object' && 'name' in error && ['AbortError', 'TimeoutError'].includes(String((error as { name?: unknown }).name))) return true
  return /failed to fetch|fetch failed|network|internet|timed? ?out|connection refused|offline/i.test(error instanceof Error ? error.message : String(error))
}

function validateConfig(input: { url: string; anonKey: string }): { url: string; anonKey: string } {
  let parsed: URL
  try { parsed = new URL(String(input?.url ?? '').trim()) } catch { throw new Error('Introduce la URL válida de tu proyecto Supabase.') }
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) {
    throw new Error('Por seguridad, la URL debe ser HTTPS y pertenecer a un proyecto *.supabase.co.')
  }
  const anonKey = String(input?.anonKey ?? '').trim()
  if (anonKey.length < 20 || anonKey.length > 4000) throw new Error('La clave pública de Supabase no parece válida.')
  if (anonKey.startsWith('sb_secret_')) throw new Error('No uses una clave sb_secret_ en la aplicación. Introduce únicamente sb_publishable_ o la antigua anon.')
  if (anonKey.startsWith('sb_publishable_')) {
    if (!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(anonKey)) throw new Error('La clave publishable no tiene un formato válido.')
  } else {
    const parts = anonKey.split('.')
    if (parts.length !== 3) throw new Error('Introduce una clave sb_publishable_ o la clave anon heredada de Supabase.')
    try {
      const legacyPayload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: string }
      if (legacyPayload.role !== 'anon') throw new Error('role')
    } catch {
      throw new Error('La clave heredada no es una clave anon pública. Nunca introduzcas service_role ni otra clave secreta aquí.')
    }
  }
  return { url: parsed.origin, anonKey }
}

function sessionPath(): string { return path.join(app.getPath('userData'), SESSION_FILE) }

async function persistSession(session: SupabaseSession | null): Promise<void> {
  const target = sessionPath()
  if (!session) { activeSession = null; try { fs.rmSync(target, { force: true }) } catch { /* ignore */ }; return }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    activeSession = null
    throw new Error('El cifrado del sistema no está disponible. No se guardó la sesión; activa el almacén seguro de Windows y vuelve a iniciar sesión.')
  }
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(session))
  const temporary = `${target}.${process.pid}.tmp`
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(temporary, encrypted)
  fs.renameSync(temporary, target)
  activeSession = session
}

async function loadSession(): Promise<SupabaseSession | null> {
  if (activeSession) return activeSession
  const target = sessionPath()
  if (!fs.existsSync(target)) return null
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return null
  try {
    const encrypted = fs.readFileSync(target)
    const decrypted = await safeStorage.decryptStringAsync(encrypted)
    const parsed = JSON.parse(decrypted.result) as SupabaseSession
    if (!parsed?.access_token || !parsed?.refresh_token || !parsed?.user?.id) throw new Error('invalid session')
    activeSession = parsed
    return activeSession
  } catch (error) {
    console.warn('No se pudo recuperar la sesión familiar cifrada:', error)
    return null
  }
}

async function requestJson(url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20_000) })
  const raw = await response.text()
  let data: any = null
  try { data = raw ? JSON.parse(raw) : null } catch { data = raw }
  if (!response.ok) {
    const message = typeof data === 'object' && data ? (data.msg || data.message || data.error_description || data.error || data.details) : null
    throw new Error(String(message || `Supabase respondió con HTTP ${response.status}.`))
  }
  return data
}

function authHeaders(token?: string): HeadersInit {
  const cfg = config()
  if (!cfg.url || !cfg.anonKey) throw new Error('Configura primero la URL y la clave pública de Supabase.')
  // Publishable keys (sb_publishable_...) are API keys, not user JWTs.
  // Only a real signed-in access token belongs in the Authorization header.
  const headers: Record<string, string> = { apikey: cfg.anonKey, 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function authRequest(endpoint: string, body: unknown, token?: string): Promise<any> {
  const cfg = config()
  return requestJson(`${cfg.url}/auth/v1/${endpoint}`, { method: 'POST', headers: authHeaders(token), body: JSON.stringify(body) })
}

async function refreshSession(): Promise<SupabaseSession | null> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    const session = await loadSession()
    if (!session) return null
    const expiresAt = session.expires_at ?? 0
    if (expiresAt * 1000 > Date.now() + 90_000) return session
    const refreshed = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token }) as SupabaseSession
    if (!refreshed?.access_token || !refreshed?.refresh_token) throw new Error('Supabase no devolvió una sesión renovada.')
    if (!refreshed.expires_at && refreshed.expires_in) refreshed.expires_at = Math.floor(Date.now() / 1000) + refreshed.expires_in
    await persistSession(refreshed)
    return refreshed
  })().finally(() => { refreshPromise = null })
  return refreshPromise
}

async function authedRequest(pathname: string, init: RequestInit = {}): Promise<any> {
  let session = await refreshSession()
  if (!session) throw new Error('Inicia sesión para acceder a Proyecto Enlace.')
  const cfg = config()
  const send = (current: SupabaseSession) => {
    const headers = new Headers(authHeaders(current.access_token))
    new Headers(init.headers).forEach((value, key) => headers.set(key, value))
    return requestJson(`${cfg.url}/rest/v1/${pathname}`, { ...init, headers })
  }
  try { return await send(session) }
  catch (error) {
    if (/JWT|token.*expired|invalid claim/i.test(error instanceof Error ? error.message : String(error))) {
      activeSession = { ...session, expires_at: 0 }
      session = await refreshSession()
      if (session) return send(session)
    }
    throw error
  }
}

async function rpc(name: string, args: Record<string, unknown> = {}): Promise<any> {
  return authedRequest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) })
}

function mapRole(value: unknown): FamilyRole {
  return roles.includes(value as FamilyRole) ? value as FamilyRole : 'reader'
}

function safeWebUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length > 2048) return null
  const raw = value.trim()
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null
  } catch { return null }
}

function safeSharePayload(value: unknown): Record<string, unknown> {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  const result: Record<string, unknown> = {}
  for (const key of ['originalTitle', 'description', 'format', 'priceType', 'priceLabel', 'notes']) {
    const field = source[key]
    if (typeof field === 'string') result[key] = field.slice(0, key === 'description' || key === 'notes' ? 6000 : 500)
  }
  if (Array.isArray(source.compatibleBases)) {
    result.compatibleBases = source.compatibleBases.filter((item): item is string => typeof item === 'string').slice(0, 80).map((item) => item.slice(0, 140))
  }
  return result
}

async function getState(message: string | null = null): Promise<FamilyState> {
  const cfg = config()
  const session = await loadSession()
  const base: FamilyState = {
    configured: Boolean(cfg.url && cfg.anonKey), authenticated: Boolean(session), email: session?.user.email ?? null,
    userId: session?.user.id ?? null, group: null, members: [], items: [], activity: [],
    autoShareNewItems: getSetting('familyAutoShareNewItems', 'false') === 'true', offline: false, lastSyncedAt: null, message
  }
  if (!session) return base

  const cached = readOfflineSnapshot(session.user.id)
  if (!cfg.url || !cfg.anonKey) {
    if (cached) return { ...base, group: cached.group, members: cached.members, items: cached.items, activity: cached.activity, autoShareNewItems: cached.autoShareNewItems, offline: true, lastSyncedAt: cached.cachedAt, message: 'Mostrando la última biblioteca familiar guardada. La conexión de Proyecto Enlace no está configurada en esta compilación.' }
    return base
  }

  try {
    const memberships = await authedRequest(`family_members?select=family_id,role,joined_at,display_name,family:family_groups(id,name,created_by,created_at)&user_id=eq.${encodeURIComponent(session.user.id)}&status=eq.active&limit=2`) as DbRow[]
    const membership = memberships?.[0]
    if (!membership) {
      clearOfflineSnapshot()
      return base
    }
    const family = (membership.family || {}) as DbRow
    const familyId = String(membership.family_id)
    base.group = {
      id: familyId,
      name: String(family.name ?? 'Grupo familiar'),
      createdBy: String(family.created_by ?? ''),
      role: mapRole(membership.role),
      createdAt: String(family.created_at ?? '')
    } satisfies FamilyGroupSummary

    const [memberRows, itemRows, activityRows] = await Promise.all([
      authedRequest(`family_members?select=user_id,display_name,role,joined_at&family_id=eq.${encodeURIComponent(familyId)}&status=eq.active&order=joined_at.asc`) as Promise<DbRow[]>,
      authedRequest(`family_items?select=id,item_type,title,creator,category,source_url,download_url,added_by,created_at&family_id=eq.${encodeURIComponent(familyId)}&order=created_at.desc`) as Promise<DbRow[]>,
      authedRequest(`family_activity?select=id,action,item_title,actor_id,created_at&family_id=eq.${encodeURIComponent(familyId)}&order=created_at.desc&limit=30`) as Promise<DbRow[]>
    ])
    base.members = memberRows.map((row) => ({ userId: String(row.user_id), displayName: String(row.display_name || String(row.user_id).slice(0, 8)), role: mapRole(row.role), joinedAt: String(row.joined_at ?? '') })) satisfies FamilyMember[]
    base.items = itemRows.map((row) => ({
      id: String(row.id), itemType: row.item_type === 'base' ? 'base' : 'asset', title: String(row.title ?? 'Sin título'), creator: String(row.creator ?? ''),
      category: String(row.category ?? ''), sourceUrl: row.source_url ? String(row.source_url) : null, downloadUrl: row.download_url ? String(row.download_url) : null,
      addedBy: String(row.added_by ?? ''), createdAt: String(row.created_at ?? '')
    })) satisfies FamilyItem[]
    base.activity = activityRows.map((row) => ({ id: Number(row.id), action: String(row.action ?? ''), itemTitle: String(row.item_title ?? ''), actorId: row.actor_id ? String(row.actor_id) : null, createdAt: String(row.created_at ?? '') }))
    base.lastSyncedAt = new Date().toISOString()
    saveOfflineSnapshot(base, session.user.id)
    return base
  } catch (error) {
    if (isConnectivityError(error) && cached) {
      return {
        ...base, group: cached.group, members: cached.members, items: cached.items, activity: cached.activity,
        autoShareNewItems: cached.autoShareNewItems, offline: true, lastSyncedAt: cached.cachedAt,
        message: `Sin conexión. Mostrando la última biblioteca familiar sincronizada (${new Date(cached.cachedAt).toLocaleString('es-ES')}).`
      }
    }
    throw error
  }
}

export async function familyConfigure(input: { url: string; anonKey: string }): Promise<FamilyState> {
  const next = validateConfig(input)
  setSetting('familySupabaseUrl', next.url)
  setSetting('familySupabaseAnonKey', next.anonKey)
  return getState('Conexión de Supabase configurada. Ahora puedes crear una cuenta o iniciar sesión.')
}

export async function familyResetConfiguration(): Promise<FamilyState> {
  await persistSession(null)
  clearOfflineSnapshot()
  setSetting('familySupabaseUrl', '')
  setSetting('familySupabaseAnonKey', '')
  setSetting('familyAutoShareNewItems', 'false')
  return getState('Conexión local eliminada. Vuelve a introducir los datos del proyecto Supabase.')
}

export async function familySetAutoShare(enabled: boolean): Promise<FamilyState> {
  if (enabled) {
    const state = await getState()
    if (!state.group || !['owner', 'admin', 'editor', 'contributor'].includes(state.group.role)) {
      throw new Error('Necesitas permisos de colaborador o superiores para compartir nuevas incorporaciones.')
    }
  }
  setSetting('familyAutoShareNewItems', enabled ? 'true' : 'false')
  const next = await getFamilyState()
  next.message = enabled ? 'Las nuevas incorporaciones se compartirán automáticamente cuando este equipo esté conectado.' : 'Se desactivó la publicación automática. Los elementos ya compartidos permanecerán en el grupo.'
  return next
}

export async function familySignUp(input: { email: string; password: string; displayName: string }): Promise<FamilyState> {
  const email = String(input.email ?? '').trim().toLowerCase()
  const password = String(input.password ?? '')
  const name = String(input.displayName ?? '').trim().slice(0, 60)
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Introduce un correo electrónico válido.')
  if (password.length < 8 || password.length > 128) throw new Error('La contraseña debe tener entre 8 y 128 caracteres.')
  if (name.length < 2) throw new Error('Introduce un nombre de perfil de al menos 2 caracteres.')
  const data = await authRequest('signup', { email, password, data: { display_name: name } })
  if (data?.access_token && data?.refresh_token) {
    const session = data as SupabaseSession
    if (!session.expires_at && session.expires_in) session.expires_at = Math.floor(Date.now() / 1000) + session.expires_in
    await persistSession(session)
    return getState('Cuenta creada. Ya puedes crear o unirte a un grupo familiar.')
  }
  return getState('Cuenta creada. Revisa tu correo para confirmar la dirección y después inicia sesión.')
}

export async function familySignIn(input: { email: string; password: string }): Promise<FamilyState> {
  const data = await authRequest('token?grant_type=password', { email: String(input.email ?? '').trim().toLowerCase(), password: String(input.password ?? '') }) as SupabaseSession
  if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw new Error('Supabase no devolvió una sesión válida. Comprueba el correo, la contraseña y la confirmación de cuenta.')
  if (!data.expires_at && data.expires_in) data.expires_at = Math.floor(Date.now() / 1000) + data.expires_in
  await persistSession(data)
  return getState('Sesión iniciada correctamente.')
}

export async function familySignOut(): Promise<FamilyState> {
  const session = await loadSession()
  if (session) {
    try { await authRequest('logout', {}, session.access_token) } catch (error) { console.warn('No se pudo invalidar la sesión remota; se limpiará la sesión local:', error) }
  }
  await persistSession(null)
  clearOfflineSnapshot()
  setSetting('familyAutoShareNewItems', 'false')
  return getState('Sesión cerrada. Tus bibliotecas locales no se han modificado.')
}

export async function familyCreateGroup(name: string): Promise<FamilyState> {
  const clean = String(name ?? '').trim().slice(0, 40)
  if (clean.length < 2) throw new Error('El nombre del grupo debe tener entre 2 y 40 caracteres.')
  await rpc('create_family_group', { p_name: clean })
  return getState('Grupo familiar creado. Comparte un código de invitación para añadir miembros.')
}

export async function familyCreateInvite(role: FamilyRole): Promise<string> {
  if (!roles.includes(role) || role === 'owner') throw new Error('El rol de invitación no es válido.')
  const value = await rpc('rotate_family_invite', { p_role: role })
  const code = typeof value === 'string' ? value : (value?.code ?? value?.invite_code)
  if (!code) throw new Error('Supabase no devolvió un código de invitación.')
  return String(code)
}

export async function familyJoinGroup(code: string): Promise<FamilyState> {
  const clean = String(code ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
  if (clean.length < 8 || clean.length > 32) throw new Error('El código de invitación no parece válido.')
  await rpc('accept_family_invite', { p_code: clean })
  return getState('Te has unido al grupo. Ya puedes consultar la biblioteca familiar.')
}

export async function familyShareItems(inputs: FamilyShareInput[]): Promise<FamilyState> {
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 500) throw new Error('Selecciona entre 1 y 500 elementos para compartir.')
  const session = await refreshSession()
  if (!session) throw new Error('Inicia sesión para compartir contenido.')
  const rows = inputs.map((input) => {
    if (!input || !['asset', 'base'].includes(input.itemType)) throw new Error('El tipo de elemento no es válido.')
    if (!Number.isSafeInteger(input.sourceItemId) || input.sourceItemId <= 0) throw new Error('Uno de los elementos seleccionados no es válido.')
    const title = String(input.title ?? '').trim().slice(0, 140)
    if (title.length < 2) throw new Error('Cada elemento necesita un nombre válido.')
    return {
      item_type: input.itemType,
      source_item_key: `${session.user.id}:${input.itemType}:${input.sourceItemId}`,
      title,
      creator: String(input.creator ?? '').slice(0, 100),
      category: String(input.category ?? '').slice(0, 80),
      source_url: safeWebUrl(input.sourceUrl),
      download_url: safeWebUrl(input.downloadUrl),
      payload: safeSharePayload(input.payload)
    }
  })
  const inserted = await rpc('publish_family_items', { p_items: rows })
  const count = Number(inserted ?? 0)
  return getState(`${count} ficha(s) se compartieron o actualizaron en la biblioteca familiar.`)
}

export async function familyShareItem(input: FamilyShareInput): Promise<FamilyState> {
  return familyShareItems([input])
}

export async function familyRemoveItem(itemId: string): Promise<FamilyState> {
  const id = String(itemId ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('El identificador del elemento compartido no es válido.')
  await authedRequest(`family_items?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  return getState('Elemento retirado de la biblioteca familiar. La copia personal permanece intacta.')
}

export async function familyLeaveGroup(): Promise<FamilyState> {
  const session = await refreshSession()
  if (!session) throw new Error('Inicia sesión primero.')
  const state = await getState()
  if (!state.group) throw new Error('No perteneces a ningún grupo familiar.')
  if (state.group.role === 'owner') throw new Error('El propietario debe transferir la propiedad o eliminar el grupo antes de salir.')
  await authedRequest(`family_members?family_id=eq.${encodeURIComponent(state.group.id)}&user_id=eq.${encodeURIComponent(session.user.id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  clearOfflineSnapshot()
  setSetting('familyAutoShareNewItems', 'false')
  return getState('Has abandonado el grupo. Tu biblioteca personal permanece intacta.')
}

export async function familyUpdateMemberRole(userId: string, role: FamilyRole): Promise<FamilyState> {
  if (!roles.includes(role) || role === 'owner') throw new Error('El rol seleccionado no es válido.')
  const target = String(userId ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(target)) throw new Error('El miembro seleccionado no es válido.')
  await rpc('update_family_member_role', { p_user_id: target, p_role: role })
  return getState('Permisos del miembro actualizados.')
}

export async function familyRemoveMember(userId: string): Promise<FamilyState> {
  const session = await refreshSession()
  if (!session) throw new Error('Inicia sesión primero.')
  const target = String(userId ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(target)) throw new Error('El miembro seleccionado no es válido.')
  if (target === session.user.id) throw new Error('Usa «Abandonar grupo» para salir de tu propio grupo.')
  const state = await getState()
  if (!state.group || !['owner','admin'].includes(state.group.role)) throw new Error('No tienes permisos para retirar miembros.')
  await authedRequest(`family_members?family_id=eq.${encodeURIComponent(state.group.id)}&user_id=eq.${encodeURIComponent(target)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  return getState('Miembro retirado del grupo. Sus elementos personales siguen en su equipo y las aportaciones existentes permanecen en la biblioteca familiar.')
}

export async function getFamilyState(): Promise<FamilyState> {
  try { return await getState() }
  catch (error) {
    const cfg = config()
    const session = await loadSession()
    const base: FamilyState = { configured: Boolean(cfg.url && cfg.anonKey), authenticated: Boolean(session), email: session?.user.email ?? null, userId: session?.user.id ?? null, group: null, members: [], items: [], activity: [], autoShareNewItems: getSetting('familyAutoShareNewItems', 'false') === 'true', offline: false, lastSyncedAt: null, message: error instanceof Error ? error.message : 'No se pudo conectar con Proyecto Enlace.' }
    if (session && isConnectivityError(error)) {
      const cached = readOfflineSnapshot(session.user.id)
      if (cached) return { ...base, group: cached.group, members: cached.members, items: cached.items, activity: cached.activity, autoShareNewItems: cached.autoShareNewItems, offline: true, lastSyncedAt: cached.cachedAt, message: `Sin conexión. Mostrando la última biblioteca familiar sincronizada (${new Date(cached.cachedAt).toLocaleString('es-ES')}).` }
    }
    return base
  }
}
