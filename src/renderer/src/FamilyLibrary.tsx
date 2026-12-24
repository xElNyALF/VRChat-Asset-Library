import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, Clock3, Copy, Download, ExternalLink, Library, LoaderCircle, LogOut, Package, Plus, RefreshCw, Shield, Share2, UserPlus, Users, WifiOff, X } from 'lucide-react'
import type { Asset, AvatarBase, FamilyRole, FamilyShareInput, FamilyState } from '../../shared/types'
import AuthPanel from './AuthPanel'

type Props = { assets: Asset[]; bases: AvatarBase[]; onNotice: (message: string, tone?: 'success' | 'error' | 'info') => void }

const ROLE_LABELS: Record<FamilyRole, string> = {
  owner: 'Propietario', admin: 'Administrador', editor: 'Editor', contributor: 'Colaborador', reader: 'Lector'
}

function sharePayloads(assets: Asset[], bases: AvatarBase[]): FamilyShareInput[] {
  const assetItems = assets.map((asset): FamilyShareInput => ({
    itemType: 'asset', sourceItemId: asset.id, title: asset.name, creator: asset.creator || '', category: asset.category,
    sourceUrl: asset.sourceUrl, downloadUrl: asset.downloadUrl,
    payload: {
      originalTitle: asset.originalTitle, description: asset.description, format: asset.format, priceType: asset.priceType,
      priceLabel: asset.priceLabel, notes: asset.notes, compatibleBases: asset.bases.map((base) => base.name),
      isFavorite: asset.isFavorite, createdAt: asset.createdAt, updatedAt: asset.updatedAt
    }
  }))
  const baseItems = bases.map((base): FamilyShareInput => ({
    itemType: 'base', sourceItemId: base.id, title: base.name, creator: base.creator || '', category: 'Base de avatar',
    sourceUrl: base.sourceUrl, downloadUrl: base.downloadUrl,
    payload: { originalTitle: base.originalTitle, description: base.description, format: base.format, priceType: base.priceType, priceLabel: base.priceLabel, notes: base.notes }
  }))
  return [...assetItems, ...baseItems]
}

export default function FamilyLibrary({ assets, bases, onNotice }: Props) {
  const [state, setState] = useState<FamilyState | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [groupName, setGroupName] = useState('Mi familia')
  const [inviteCode, setInviteCode] = useState('')
  const [inviteRole, setInviteRole] = useState<FamilyRole>('contributor')
  const [generatedCode, setGeneratedCode] = useState('')
  const [inviteSecondsLeft, setInviteSecondsLeft] = useState(0)
  const [tab, setTab] = useState<'library' | 'members' | 'activity'>('library')
  const [selectedItem, setSelectedItem] = useState('')

  const localItems = useMemo(() => sharePayloads(assets, bases), [assets, bases])
  const canContribute = Boolean(state?.group && !state.offline && ['owner', 'admin', 'editor', 'contributor'].includes(state.group.role))
  const canManage = Boolean(state?.group && !state.offline && ['owner', 'admin'].includes(state.group.role))

  const load = async () => {
    setLoading(true)
    setError('')
    try { setState(await window.family.getState()) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo cargar Proyecto Enlace.') }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  // Keep the family catalogue fresh while connected and refresh it automatically
  // when Windows reports that the network has returned.
  useEffect(() => {
    let disposed = false
    const syncLatest = async () => {
      if (!navigator.onLine) return
      try {
        const latest = await window.family.getState()
        if (!disposed) setState(latest)
      } catch { /* The cached snapshot remains visible if the connection is unstable. */ }
    }
    const onOnline = () => { void syncLatest() }
    window.addEventListener('online', onOnline)
    const timer = window.setInterval(() => { void syncLatest() }, 45_000)
    return () => { disposed = true; window.clearInterval(timer); window.removeEventListener('online', onOnline) }
  }, [])

  useEffect(() => {
    if (!state?.group || !canManage || state.offline || tab !== 'members') {
      setGeneratedCode('')
      setInviteSecondsLeft(0)
      return
    }
    let cancelled = false
    let rotating = false
    let expiresAt = 0
    const rotate = async () => {
      if (cancelled || rotating) return
      rotating = true
      try {
        const code = await window.family.createInvite(inviteRole)
        if (cancelled) return
        setGeneratedCode(code)
        expiresAt = Date.now() + 65_000
        setInviteSecondsLeft(60)
        setError('')
      } catch (reason) {
        if (!cancelled) { setGeneratedCode(''); setInviteSecondsLeft(0); setError(reason instanceof Error ? reason.message : 'No se pudo renovar el código de invitación.') }
      } finally { rotating = false }
    }
    void rotate()
    const tick = () => {
      if (cancelled) return
      if (document.visibilityState === 'visible' && expiresAt && Date.now() >= expiresAt - 5_000) void rotate()
      if (expiresAt) setInviteSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)))
    }
    const timer = window.setInterval(tick, 1000)
    const onVisibility = () => { if (document.visibilityState === 'visible' && (!expiresAt || Date.now() >= expiresAt - 5_000)) void rotate() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { cancelled = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility) }
  }, [state?.group?.id, state?.offline, canManage, inviteRole, tab])

  const execute = async (task: () => Promise<FamilyState>, successMessage?: string) => {
    setBusy(true)
    setError('')
    try {
      const next = await task()
      setState(next)
      if (successMessage) onNotice(successMessage, 'success')
      else if (next.message) onNotice(next.message, 'success')
      return next
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'No se pudo completar la operación.'
      setError(message)
      onNotice(message, 'error')
      return null
    } finally { setBusy(false) }
  }

  const shareSelected = async () => {
    const item = localItems.find((entry) => `${entry.itemType}:${entry.sourceItemId}` === selectedItem)
    if (!item) { setError('Selecciona un elemento de tu biblioteca personal.'); return }
    const next = await execute(() => window.family.shareItem(item))
    if (next) setSelectedItem('')
  }
  const shareEntireLibrary = async () => {
    if (!localItems.length) { setError('Tu biblioteca personal todavía está vacía.'); return }
    const ok = window.confirm(`Se compartirán ${localItems.length} fichas (Assets y Bases) con todos los miembros del grupo. Tus elementos personales no se moverán ni se eliminarán. ¿Continuar?`)
    if (!ok) return
    await execute(async () => {
      let latest: FamilyState | null = null
      for (let index = 0; index < localItems.length; index += 500) {
        latest = await window.family.shareItems(localItems.slice(index, index + 500))
      }
      if (!latest) throw new Error('No se pudo compartir la colección.')
      return latest
    })
  }
  const copyCode = async () => {
    if (!generatedCode) return
    try { await navigator.clipboard.writeText(generatedCode); onNotice('Código copiado.', 'success') }
    catch { setError('No se pudo copiar automáticamente. Selecciona el código y cópialo manualmente.') }
  }
  const openUrl = async (url: string | null) => {
    if (!url) return
    try { await window.library.openExternal(url) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo abrir el enlace.') }
  }

  if (loading) return <div className="family-page"><div className="family-loading"><LoaderCircle className="spin" size={22}/> Cargando Proyecto Enlace…</div></div>

  return <div className="catalog-scroll family-page">
    <header className="main-header family-header">
      <div><div className="eyebrow">PROYECTO ENLACE · ESPACIO PRIVADO</div><h1>Biblioteca Familiar</h1><p className="header-sub">Una biblioteca compartida donde se reúnen los Assets y las Bases aportados por los miembros.</p></div>
      <div className="header-actions"><button type="button" className="secondary-button" onClick={() => void load()} disabled={busy}><RefreshCw size={14}/> Actualizar</button></div>
    </header>

    {state?.offline && <div className="family-security-note"><WifiOff size={15}/> Sin conexión: estás viendo la última copia sincronizada de la biblioteca familiar. Las acciones de cambios se reactivarán al reconectar.</div>}
    {state?.message && <div className="family-inline-message"><Check size={15}/>{state.message}</div>}
    {error && <div className="family-error"><X size={15}/>{error}</div>}

    {!state?.configured && !state?.offline ? <section className="family-setup-panel">
      <div className="family-panel-icon"><Shield size={22}/></div>
      <div><h2>Proyecto Enlace no está disponible</h2><p>Esta compilación de VRChat Asset Library no incluye la conexión del servicio. La configuración se incorpora una sola vez al preparar la aplicación; los miembros no tienen que introducir direcciones ni claves.</p></div>
      <p className="family-footnote">El administrador del software debe preparar la versión con la clave pública del proyecto. No se debe utilizar una clave secreta ni pedirla a cada miembro.</p>
    </section> : !state.authenticated ? <section className="family-setup-panel family-auth-panel au-embed">
      <h2>Entra en tu Biblioteca Familiar</h2>
      <AuthPanel onState={(next) => { setState(next); if (next.message) onNotice(next.message, 'success') }} />
    </section> : !state.group ? <section className="family-setup-panel family-group-entry">
      <div className="family-panel-icon"><Users size={22}/></div>
      <div><h2>Comienza tu grupo familiar</h2><p>Tu cuenta todavía no pertenece a un grupo. Puedes crear uno o unirte con una invitación.</p></div>
      <div className="family-entry-grid">
        <form onSubmit={(event) => { event.preventDefault(); void execute(() => window.family.createGroup(groupName)) }}>
          <h3>Crear un grupo</h3><label className="family-field"><span>Nombre del grupo</span><input value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={40} placeholder="Mi familia"/></label><button type="submit" className="primary-button" disabled={busy || groupName.trim().length < 2}><Plus size={14}/> Crear grupo</button>
        </form>
        <form onSubmit={(event) => { event.preventDefault(); void execute(() => window.family.joinGroup(inviteCode)) }}>
          <h3>Unirse a un grupo</h3><label className="family-field"><span>Código de invitación</span><input value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} maxLength={32} placeholder="ENLACE-XXXXXXXXXX"/></label><button type="submit" className="secondary-button" disabled={busy || inviteCode.trim().length < 8}><UserPlus size={14}/> Unirme</button>
        </form>
      </div>
      <button type="button" className="family-signout" onClick={() => void execute(() => window.family.signOut())} disabled={busy}><LogOut size={14}/> Cerrar sesión ({state.email})</button>
    </section> : <>
      <section className="family-group-overview">
        <div className="family-group-identity"><span className="family-group-avatar"><Users size={23}/></span><div><div className="eyebrow">TU GRUPO</div><h2>{state.group.name}</h2><p>{state.members.length} de 10 miembros · conectado como {state.email}</p></div></div>
        <span className="family-role-pill"><Shield size={13}/>{ROLE_LABELS[state.group.role]}</span>
      </section>
      <nav className="family-tabs"><button type="button" className={tab === 'library' ? 'active' : ''} onClick={() => setTab('library')}><Library size={15}/> Biblioteca <span>{state.items.length}</span></button><button type="button" className={tab === 'members' ? 'active' : ''} onClick={() => setTab('members')}><Users size={15}/> Miembros <span>{state.members.length}</span></button><button type="button" className={tab === 'activity' ? 'active' : ''} onClick={() => setTab('activity')}><RefreshCw size={15}/> Actividad</button></nav>

      {tab === 'library' ? <>
        <section className="family-shared-library">
          <div className="family-section-heading"><div><h2>Catálogo compartido</h2><p>Todo lo que comparten los miembros aparece aquí, sin importar quién lo añadió.</p></div><strong>{state.items.length} elementos</strong></div>
          {state.items.length ? <div className="family-item-list">{state.items.map((item) => <article className="family-item-row" key={item.id}>
            <span className={`family-item-icon ${item.itemType}`}><Package size={18}/></span><div className="family-item-copy"><div><strong>{item.title}</strong><span className="family-item-type">{item.itemType === 'base' ? 'BASE' : 'ASSET'}</span></div><p>{item.creator || 'Creador no especificado'}{item.category ? ` · ${item.category}` : ''}</p><small>Añadido por {state.members.find((member) => member.userId === item.addedBy)?.displayName ?? 'un miembro'}</small></div>
            <div className="family-item-actions">{item.sourceUrl && <button type="button" className="ghost-button" title="Abrir publicación" disabled={state.offline} onClick={() => void openUrl(item.sourceUrl!)}><ExternalLink size={14}/></button>}{item.downloadUrl ? <button type="button" className="secondary-button" disabled={state.offline} onClick={() => void openUrl(item.downloadUrl)}><Download size={14}/> Descargar</button> : <span className="family-no-link">Sin enlace</span>}{(['owner','admin','editor'].includes(state.group!.role) || (state.group!.role === 'contributor' && item.addedBy === state.userId)) && <button type="button" className="family-remove-member" title="Retirar de la biblioteca familiar" disabled={busy || state.offline} onClick={() => { if (window.confirm(`¿Retirar «${item.title}» de la biblioteca familiar? La ficha personal no se eliminará.`)) void execute(() => window.family.removeItem(item.id)) }}><X size={14}/></button>}</div>
          </article>)}</div> : <div className="family-empty"><Library size={32}/><strong>La biblioteca familiar está vacía</strong><span>Cuando tú u otro miembro compartan Assets o Bases, aparecerán aquí para todos.</span></div>}
        </section>
        <section className="family-add-library">
          <div className="family-section-heading"><div><h2>Añadir desde mi biblioteca</h2><p>Comparte un elemento concreto o incorpora tu colección personal existente.</p></div><Share2 size={19}/></div>
          {!canContribute ? <div className="family-security-note"><Shield size={15}/> Tu rol permite consultar el catálogo, pero no publicar elementos.</div> : <>
            <div className="family-share-controls"><select value={selectedItem} onChange={(event) => setSelectedItem(event.target.value)}><option value="">Seleccionar Asset o Base…</option><optgroup label="Assets">{assets.map((asset) => <option key={`asset:${asset.id}`} value={`asset:${asset.id}`}>{asset.name}</option>)}</optgroup><optgroup label="Bases">{bases.map((base) => <option key={`base:${base.id}`} value={`base:${base.id}`}>{base.name}</option>)}</optgroup></select><button type="button" className="secondary-button" onClick={() => void shareSelected()} disabled={busy || state.offline || !selectedItem}><Share2 size={14}/> Compartir elemento</button></div>
            <div className="family-bulk-share"><div><strong>Compartir toda mi biblioteca</strong><span>{assets.length} Assets y {bases.length} Bases · no mueve ni elimina tus fichas personales.</span></div><button type="button" className="ghost-button" onClick={() => void shareEntireLibrary()} disabled={busy || state.offline || localItems.length === 0}>{busy ? 'Compartiendo…' : 'Compartir colección'} <ArrowUpRight size={14}/></button></div>
            <label className="family-auto-share"><input type="checkbox" checked={state.autoShareNewItems} disabled={busy || state.offline} onChange={async (event) => { const enabled = event.target.checked; const next = await execute(() => window.family.setAutoShare(enabled)); if (next) setState(next) }}/><span><strong>Compartir automáticamente las nuevas incorporaciones</strong><small>Cuando haya conexión, los nuevos Assets y Bases también se publicarán en la biblioteca familiar. Si trabajas sin Internet, permanecerán en tu biblioteca personal hasta que los compartas al reconectar.</small></span></label>
          </>}
        </section>
      </> : tab === 'members' ? <section className="family-members-panel">
        <div className="family-section-heading"><div><h2>Miembros</h2><p>El propietario y los administradores gestionan invitaciones y roles.</p></div><span>{state.members.length}/10</span></div>
        <div className="family-member-list">{state.members.map((member) => <article className="family-member-row" key={member.userId}><span className="family-member-avatar">{member.displayName.slice(0,1).toUpperCase()}</span><div className="family-member-copy"><strong>{member.displayName}{member.userId === state.userId ? ' (tú)' : ''}</strong><small>{member.userId === state.group?.createdBy ? 'Propietario del grupo' : 'Miembro del grupo'}</small></div>{canManage && member.role !== 'owner' && member.userId !== state.userId ? <select value={member.role} disabled={busy || state.offline} onChange={(event) => void execute(() => window.family.updateMemberRole(member.userId, event.target.value as FamilyRole))}><option value="admin">Administrador</option><option value="editor">Editor</option><option value="contributor">Colaborador</option><option value="reader">Lector</option></select> : <span className="family-role-pill">{ROLE_LABELS[member.role]}</span>}{canManage && member.role !== 'owner' && member.userId !== state.userId && <button type="button" className="family-remove-member" title="Retirar del grupo" disabled={busy || state.offline} onClick={() => { if (window.confirm(`¿Retirar a ${member.displayName} del grupo? Sus aportaciones compartidas permanecerán.`)) void execute(() => window.family.removeMember(member.userId)) }}><X size={14}/></button>}</article>)}</div>
        {canManage && <div className="family-invite-panel"><div><h3>Código de invitación</h3><p>El código se renueva automáticamente cada minuto. Quien lo use quedará miembro del grupo; no tendrá que volver a introducirlo.</p></div><div className="family-invite-controls"><label className="family-field"><span>Rol para los nuevos miembros</span><select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as FamilyRole)}><option value="contributor">Colaborador</option><option value="reader">Lector</option><option value="editor">Editor</option><option value="admin">Administrador</option></select></label><span className="family-invite-countdown"><Clock3 size={14}/> {inviteSecondsLeft > 0 ? `Se renueva en ${inviteSecondsLeft}s` : 'Generando código…'}</span></div>{generatedCode && <div className="family-generated-code"><code>{generatedCode}</code><button type="button" className="secondary-button" onClick={() => void copyCode()}><Copy size={14}/> Copiar código</button></div>}<small className="family-footnote">El cambio del código no expulsa a los miembros actuales. El grupo admite un máximo de 10 personas.</small></div>}
        <div className="family-permission-guide"><h3>Permisos de los roles</h3><div><strong>Administrador</strong><span>Gestiona miembros, invitaciones y biblioteca.</span></div><div><strong>Editor</strong><span>Publica, modifica y retira contenido.</span></div><div><strong>Colaborador</strong><span>Publica sus Assets y Bases en el grupo.</span></div><div><strong>Lector</strong><span>Consulta y descarga el contenido compartido.</span></div></div>
      </section> : <section className="family-members-panel family-activity-panel"><div className="family-section-heading"><div><h2>Actividad reciente</h2><p>Registro de incorporaciones, publicaciones y cambios de roles.</p></div><span>{state.activity.length} eventos</span></div>{state.activity.length ? <div className="family-member-list">{state.activity.map((entry) => <article className="family-activity-row" key={entry.id}><span className="family-item-icon"><RefreshCw size={15}/></span><div className="family-member-copy"><strong>{entry.action === 'group_created' ? 'Grupo creado' : entry.action === 'member_joined' ? 'Nuevo miembro' : entry.action === 'member_left' ? 'Miembro salió del grupo' : entry.action === 'member_removed' ? 'Miembro retirado' : entry.action === 'item_added' ? 'Elemento compartido' : entry.action === 'item_updated' ? 'Elemento actualizado' : entry.action === 'item_removed' ? 'Elemento retirado' : entry.action === 'member_role_changed' ? 'Rol actualizado' : entry.action}</strong><small>{entry.itemTitle}</small></div><time>{entry.createdAt ? new Date(entry.createdAt).toLocaleString('es-ES') : ''}</time></article>)}</div> : <div className="family-empty"><RefreshCw size={28}/><strong>Sin actividad todavía</strong></div>}</section>}
      <footer className="family-footer"><span><Shield size={14}/> Tu biblioteca personal no se modifica al compartir o abandonar el grupo.</span><button type="button" className="ghost-button danger" disabled={busy || state.offline || state.group.role === 'owner'} onClick={() => { if (window.confirm('¿Abandonar este grupo? Tus elementos personales permanecerán intactos y las aportaciones que ya publicaste seguirán en la biblioteca familiar.')) void execute(() => window.family.leaveGroup()) }}><LogOut size={14}/> Abandonar grupo</button><button type="button" className="family-signout" onClick={() => void execute(() => window.family.signOut())} disabled={busy}>Cerrar sesión</button></footer>
    </>}
  </div>
}
