import { registerBackupHandlers } from '../services/backup'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { app, ipcMain, dialog, shell, nativeImage, type BrowserWindow } from 'electron'
import type { AssetInput, AssetCategory, AssetPreviewSelection, BaseInput, BoothImportInput, BoothCatalogSearchInput, DetectedRequirement, UnityPackageSaveCandidate } from '../../shared/types'
import {
  createBase, deleteAsset, deleteBase, getAsset, getBase, getSetting, listAssets, listBases, listCategories, listDownloads, clearDownloadHistory, reorderAssets, reorderBases,
  saveAsset, saveBase, setAssetCover, setBaseCover, setSetting, toggleFavorite, replaceEntityRequirements, removeAssetGalleryImage, removeBaseGalleryImage
} from '../database/database'
import {
  chooseAssetPreviewFile, chooseAssetPreviewFiles, chooseLibraryFolder, chooseDownloadFolder, openDownloadFolder, openDownloadDestination, getStorageStatus, getStorageStatusSnapshot, getCachedDrives, importFileForAsset, importFileForBase, importBoothImagesForAsset, importBoothImagesForBase, listDrives, openLibraryFolder, revealStoredFile, saveAssetPreview, saveAssetGalleryImage, saveBaseGalleryImage, importPublicPageImages, createPublicPageImagePreviews, storeLocalFile, storeLocalFileForBase
} from '../services/storage'
import { cancelAssetDownload, startAssetDownload, startBaseDownload, getActiveDownloadCount, checkDownloadInstallation } from '../services/downloads'
import { clearPendingBoothImport, getPendingBoothImport, previewBoothProduct } from '../services/booth-importer'
import { resolveBoothCatalogCover, searchBoothCatalog } from '../services/booth-catalog'
import { getPendingPageImport, previewPublicPage } from '../services/page-importer'
import { analyzePendingPageWithGemini, analyzeUnityPackageWithGemini, getGeminiSettingsSummary, listGeminiModels, removeGeminiApiKey, saveGeminiConfig, testGeminiConnection } from '../services/gemini'
import { completePendingUnityPackage, createPendingUnityPackage, discardPendingUnityPackage, getPendingUnityPackage, resolveUnityPackageCompatibleBaseIds, sanitizeUnityPackageAnalysis } from '../services/unitypackage-importer'
import { familyConfigure, familyCreateGroup, familyCreateInvite, familyJoinGroup, familyLeaveGroup, familyRemoveItem, familyRemoveMember, familyResetConfiguration, familySetAutoShare, familyShareItem, familyShareItems, familySignIn, familySignOut, familySignUp, familyUpdateMemberRole, getFamilyState } from '../services/family'

export function registerIpcHandlers(getWindow: () => BrowserWindow | null): void {
  registerBackupHandlers(() => {
    assertAdminMode()
    if (getActiveDownloadCount() > 0) throw new Error('Espera a que terminen las descargas antes de restaurar.')
  })

  ipcMain.handle('family:state', () => getFamilyState())
  ipcMain.handle('family:configure', (_event, input: { url: string; anonKey: string }) => familyConfigure(input))
  ipcMain.handle('family:reset-configuration', () => familyResetConfiguration())
  ipcMain.handle('family:set-auto-share', (_event, enabled: boolean) => familySetAutoShare(Boolean(enabled)))
  ipcMain.handle('family:signup', (_event, input: { email: string; password: string; displayName: string }) => familySignUp(input))
  ipcMain.handle('family:signin', (_event, input: { email: string; password: string }) => familySignIn(input))
  ipcMain.handle('family:signout', () => familySignOut())
  ipcMain.handle('family:create-group', (_event, name: string) => familyCreateGroup(name))
  ipcMain.handle('family:create-invite', (_event, role: import('../../shared/types').FamilyRole) => familyCreateInvite(role))
  ipcMain.handle('family:join', (_event, code: string) => familyJoinGroup(code))
  ipcMain.handle('family:share-item', (_event, input: import('../../shared/types').FamilyShareInput) => familyShareItem(input))
  ipcMain.handle('family:share-items', (_event, input: import('../../shared/types').FamilyShareInput[]) => familyShareItems(input))
  ipcMain.handle('family:remove-item', (_event, itemId: string) => familyRemoveItem(itemId))
  ipcMain.handle('family:leave', () => familyLeaveGroup())
  ipcMain.handle('family:update-role', (_event, userId: string, role: import('../../shared/types').FamilyRole) => familyUpdateMemberRole(userId, role))
  ipcMain.handle('family:remove-member', (_event, userId: string) => familyRemoveMember(userId))

  const autoShareSavedEntry = async (kind: 'asset' | 'base', id: number): Promise<void> => {
    if (getSetting('familyAutoShareNewItems', 'false') !== 'true') return
    try {
      const family = await getFamilyState()
      if (!family.group || !['owner', 'admin', 'editor', 'contributor'].includes(family.group.role)) return
      if (kind === 'asset') {
        const item = getAsset(id)
        if (!item) return
        await familyShareItem({
          itemType: 'asset', sourceItemId: item.id, title: item.name, creator: item.creator || '', category: item.category,
          sourceUrl: item.sourceUrl, downloadUrl: item.downloadUrl,
          payload: { originalTitle: item.originalTitle, description: item.description, format: item.format, priceType: item.priceType, priceLabel: item.priceLabel, notes: item.notes, compatibleBases: item.bases.map((base) => base.name) }
        })
      } else {
        const item = getBase(id)
        if (!item) return
        await familyShareItem({
          itemType: 'base', sourceItemId: item.id, title: item.name, creator: item.creator || '', category: 'Base de avatar',
          sourceUrl: item.sourceUrl, downloadUrl: item.downloadUrl,
          payload: { originalTitle: item.originalTitle, description: item.description, format: item.format, priceType: item.priceType, priceLabel: item.priceLabel, notes: item.notes }
        })
      }
    } catch (error) {
      // A local save must never fail because family sync is temporarily offline.
      console.warn(`No se pudo compartir automáticamente ${kind} ${id}:`, error)
    }
  }

  const withFileStatuses = async (assets: ReturnType<typeof listAssets>, cachedDrives = getCachedDrives()) => {
    const drives = cachedDrives ?? []
    return assets.map((asset) => ({
      ...asset,
      files: asset.files.map((file) => {
        if (fs.existsSync(file.absolutePath)) return { ...file, status: 'available' as const }
        const root = path.parse(file.absolutePath).root
        const driveConnected = process.platform === 'win32' && drives.some((drive) => drive.root.toUpperCase() === root.toUpperCase())
        const driveStatusKnown = drives.length > 0
        return { ...file, status: driveStatusKnown && process.platform === 'win32' && !driveConnected ? 'drive-offline' as const : 'missing' as const }
      })
    }))
  }

  const withBaseFileStatuses = async (bases: ReturnType<typeof listBases>, cachedDrives = getCachedDrives()) => {
    const drives = cachedDrives ?? []
    return bases.map((base) => ({
      ...base,
      files: base.files.map((file) => {
        if (fs.existsSync(file.absolutePath)) return { ...file, status: 'available' as const }
        const root = path.parse(file.absolutePath).root
        const driveConnected = process.platform === 'win32' && drives.some((drive) => drive.root.toUpperCase() === root.toUpperCase())
        const driveStatusKnown = drives.length > 0
        return { ...file, status: driveStatusKnown && process.platform === 'win32' && !driveConnected ? 'drive-offline' as const : 'missing' as const }
      })
    }))
  }


  const withDownloadAvailability = (downloads: ReturnType<typeof listDownloads>) => {
    // Only the newest completed install per asset/base determines the current
    // local state. Older history rows are not rescanned every five seconds.
    const currentInstallationIds = new Set<number>()
    const seenOwners = new Set<string>()
    for (const download of downloads) {
      if (download.status !== 'completed') continue
      const ownerKey = download.assetId !== null
        ? `asset:${download.assetId}`
        : download.baseId !== null ? `base:${download.baseId}` : `download:${download.id}`
      if (seenOwners.has(ownerKey)) continue
      seenOwners.add(ownerKey)
      currentInstallationIds.add(download.id)
    }
    return downloads.map((download) => {
      if (download.status !== 'completed') return { ...download, localAvailable: false, isCurrentInstallation: false }
      if (!currentInstallationIds.has(download.id)) return { ...download, localAvailable: undefined, isCurrentInstallation: false }
      const manifestAvailability = checkDownloadInstallation(download.id, download.destination)
      return { ...download, localAvailable: manifestAvailability, isCurrentInstallation: true }
    })
  }

  ipcMain.handle('app:initial', async (event) => {
    // Keep offline startup responsive; only local catalogue and storage are required.
    const storage = getStorageStatusSnapshot()
    const geminiSettings = await getGeminiSettingsSummary()
    const settings = {
      libraryRoot: getSetting('libraryRoot', storage.rootPath),
      downloadRoot: getSetting('downloadRoot', path.join(app.getPath('documents'), 'VRChatDownloads')),
      showDemoAssets: getSetting('showDemoAssets', 'true') === 'true',
      adminMode: getSetting('adminMode', 'false') === 'true',
      geminiConfigured: geminiSettings.configured,
      geminiModel: geminiSettings.model,
      geminiSecureStorageAvailable: geminiSettings.secureStorageAvailable,
      geminiStorageBackend: geminiSettings.storageBackend
    }
    const initialData = {
      // Only use an already-cached disk inventory here. If it is not available,
      // paths are checked locally and the definitive drive status arrives later.
      assets: await withFileStatuses(listAssets()),
      bases: await withBaseFileStatuses(listBases()),
      categories: listCategories(),
      downloads: withDownloadAvailability(listDownloads()),
      storage,
      settings,
      appVersion: process.env.npm_package_version ?? '0.1.0'
    }
    const sender = event.sender
    // Disk inventory is optional and must never postpone local library use.
    void getStorageStatus().then(async (updatedStorage) => {
      const drives = await listDrives()
      const [updatedAssets, updatedBases] = await Promise.all([
        withFileStatuses(listAssets(), drives),
        withBaseFileStatuses(listBases(), drives)
      ])
      if (!sender.isDestroyed()) {
        sender.send('storage:changed', updatedStorage)
        sender.send('catalog:file-statuses-changed', { assets: updatedAssets, bases: updatedBases })
      }
    }).catch((error) => console.warn('No se pudo actualizar el diagnóstico de almacenamiento:', error))

    return initialData
  })

  ipcMain.handle('catalog:list', async (_event, filters?: { baseId?: number | null; category?: AssetCategory | null; query?: string; favoritesOnly?: boolean }) => {
    return withFileStatuses(listAssets(filters))
  })

  ipcMain.handle('catalog:refresh-local-status', async () => {
    // Refresh local disk state; no external service is contacted.
    const drives = await listDrives()
    const [assets, bases] = await Promise.all([
      withFileStatuses(listAssets(), drives),
      withBaseFileStatuses(listBases(), drives)
    ])
    return { assets, bases, downloads: withDownloadAvailability(listDownloads()) }
  })
  const assertAdminMode = () => {
    if (getSetting('adminMode', 'false') !== 'true') throw new Error('Activa el modo administrador desde Configuración para importar contenido.')
  }
  ipcMain.handle('catalog:save', async (_event, input: AssetInput) => { assertAdminMode(); const asset = saveAsset(input); await autoShareSavedEntry('asset', asset.id); return asset })
  ipcMain.handle('catalog:create-base', async (_event, name: string) => { assertAdminMode(); const base = createBase(name); await autoShareSavedEntry('base', base.id); return base })
  ipcMain.handle('catalog:save-base', async (_event, input: BaseInput) => { assertAdminMode(); const base = saveBase(input); await autoShareSavedEntry('base', base.id); return base })


  ipcMain.handle('unitypackage:preview', async () => {
    assertAdminMode()
    const selected = await dialog.showOpenDialog({
      title: 'Seleccionar UnityPackage para analizar',
      properties: ['openFile'],
      filters: [{ name: 'Unity Package', extensions: ['unitypackage'] }]
    })
    if (selected.canceled || !selected.filePaths[0]) return null
    return createPendingUnityPackage(selected.filePaths[0])
  })
  ipcMain.handle('unitypackage:analyze', async (_event, token: string) => {
    assertAdminMode()
    getPendingUnityPackage(String(token ?? ''))
    return analyzeUnityPackageWithGemini(String(token ?? ''))
  })
  ipcMain.handle('unitypackage:discard', async (_event, token: string) => {
    assertAdminMode()
    discardPendingUnityPackage(String(token ?? ''))
  })
  ipcMain.handle('unitypackage:save', async (_event, input: { token: string; candidates: UnityPackageSaveCandidate[] }) => {
    assertAdminMode()
    if (!input || typeof input.token !== 'string' || !Array.isArray(input.candidates)) throw new Error('La solicitud de importación UnityPackage no es válida.')
    const pending = getPendingUnityPackage(input.token)
    const selectedRaw = input.candidates.filter((candidate) => candidate?.include)
    const selected = sanitizeUnityPackageAnalysis(selectedRaw)
    if (!selected.length) throw new Error('Selecciona al menos un recurso para importar.')
    if (selected.length > 12) throw new Error('Puedes importar como máximo 12 recursos desde un paquete por operación.')
    if (new Set(selected.map((candidate) => candidate.id)).size !== selected.length) throw new Error('La selección contiene identificadores de recurso duplicados. Vuelve a analizar el paquete.')

    const currentAssets = listAssets()
    const currentBases = listBases()
    const selectedBaseCandidates = selected.filter((candidate) => candidate.entityType === 'base')
    const selectedBaseCandidateIds = new Set(selectedBaseCandidates.map((candidate) => candidate.id))
    const seenNames = new Set<string>()

    // Validate the full batch before writing anything. Assets may reference
    // existing bases or bases being created from this same package.
    for (let index = 0; index < selected.length; index += 1) {
      const candidate = selected[index]
      const rawCandidate = selectedRaw[index]
      const nameKey = `${candidate.entityType}:${candidate.name.toLocaleLowerCase('es')}`
      if (seenNames.has(nameKey)) throw new Error(`Hay recursos repetidos con el nombre «${candidate.name}». Cambia uno de los nombres antes de importar.`)
      seenNames.add(nameKey)

      if (candidate.entityType === 'asset') {
        const baseIds = Array.isArray(rawCandidate?.baseIds) ? [...new Set(rawCandidate.baseIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))] : []
        const baseCandidateIds = Array.isArray(rawCandidate?.baseCandidateIds) ? [...new Set(rawCandidate.baseCandidateIds.filter((id): id is string => typeof id === 'string' && id.length <= 80))] : []
        if (!baseIds.length && !baseCandidateIds.length) throw new Error(`Selecciona al menos una base compatible para «${candidate.name}».`)
        if (baseIds.some((id) => !currentBases.some((base) => base.id === id))) throw new Error(`Una de las bases seleccionadas para «${candidate.name}» ya no existe.`)
        if (baseCandidateIds.some((id) => !selectedBaseCandidateIds.has(id))) throw new Error(`Una de las bases detectadas para «${candidate.name}» no está incluida en la importación.`)
        if (currentAssets.some((asset) => asset.name.toLocaleLowerCase('es') === candidate.name.toLocaleLowerCase('es'))) throw new Error(`Ya existe un asset llamado «${candidate.name}». Puedes cambiar el nombre o actualizarlo manualmente.`)
      } else if (currentBases.some((base) => base.name.toLocaleLowerCase('es') === candidate.name.toLocaleLowerCase('es'))) {
        throw new Error(`Ya existe una base llamada «${candidate.name}». Puedes cambiar el nombre o actualizarla manualmente.`)
      }
    }

    const saved: Array<{ entityType: 'asset' | 'base'; id: number; name: string; compatibleBaseCount: number; requirementsCount: number }> = []
    const createdRecords: Array<{ entityType: 'asset' | 'base'; id: number }> = []
    const filePath = pending.filePath
    const createdBaseIds = new Map<string, number>()

    try {
      // Create bases first so an asset in the same package can be linked to one
      // or several of those bases regardless of the order returned by Gemini.
      for (let index = 0; index < selected.length; index += 1) {
        const candidate = selected[index]
        if (candidate.entityType !== 'base') continue
        const base = saveBase({
          name: candidate.name,
          creator: candidate.creator,
          description: candidate.description,
          format: 'UnityPackage',
          notes: [`Importado desde ${pending.preview.fileName}`, ...candidate.evidence.slice(0, 12).map((entry) => `Evidencia: ${entry}`)].join('\n')
        })
        createdRecords.push({ entityType: 'base', id: base.id })
        createdBaseIds.set(candidate.id, base.id)
        replaceEntityRequirements('base', base.id, candidate.requirements)
        await storeLocalFileForBase(base.id, filePath, pending.preview.fileName)
        await autoShareSavedEntry('base', base.id)
        saved.push({ entityType: 'base', id: base.id, name: base.name, compatibleBaseCount: 0, requirementsCount: candidate.requirements.length })
      }

      for (let index = 0; index < selected.length; index += 1) {
        const candidate = selected[index]
        if (candidate.entityType !== 'asset') continue
        const rawCandidate = selectedRaw[index]
        const baseIds = resolveUnityPackageCompatibleBaseIds(rawCandidate ?? {}, createdBaseIds)
        const asset = saveAsset({
          name: candidate.name,
          creator: candidate.creator || 'Sin especificar',
          category: candidate.category,
          description: candidate.description,
          format: 'UnityPackage',
          baseIds,
          notes: [`Importado desde ${pending.preview.fileName}`, ...candidate.evidence.slice(0, 12).map((entry) => `Evidencia: ${entry}`)].join('\n')
        })
        createdRecords.push({ entityType: 'asset', id: asset.id })
        replaceEntityRequirements('asset', asset.id, candidate.requirements)
        await storeLocalFile(asset.id, filePath, pending.preview.fileName)
        await autoShareSavedEntry('asset', asset.id)
        saved.push({ entityType: 'asset', id: asset.id, name: asset.name, compatibleBaseCount: baseIds.length, requirementsCount: candidate.requirements.length })
      }
    } catch (error) {
      // Avoid leaving half-created catalog entries if storing or linking the
      // original package fails midway through a batch import.
      for (const record of createdRecords.filter((item) => item.entityType === 'asset').reverse()) {
        try { deleteAsset(record.id) } catch { /* best-effort rollback */ }
      }
      for (const record of createdRecords.filter((item) => item.entityType === 'base').reverse()) {
        try { deleteBase(record.id) } catch { /* best-effort rollback */ }
      }
      const message = error instanceof Error ? error.message : 'Error desconocido.'
      throw new Error(`No se pudo completar la importación. Se intentó revertir los registros creados: ${message}`)
    }

    completePendingUnityPackage(input.token)
    return { saved, skipped: input.candidates.length - saved.length }
  })

  ipcMain.handle('booth:catalog-search', async (_event, input: BoothCatalogSearchInput) => {
    if (!input || typeof input !== 'object') throw new Error('Los filtros del catálogo BOOTH no son válidos.')
    return searchBoothCatalog(input)
  })

  // Read-only fallback: resolve the canonical cover from the public product page
  // only when a visible catalog card cannot load its listing thumbnail.
  ipcMain.handle('booth:catalog-cover', async (_event, itemId: string) => {
    if (typeof itemId !== 'string' || !/^\d{1,12}$/.test(itemId)) throw new Error('El identificador de publicación BOOTH no es válido.')
    return resolveBoothCatalogCover(itemId)
  })

  ipcMain.handle('booth:preview', async (_event, url: string) => {
    assertAdminMode()
    if (typeof url !== 'string' || url.length > 2048) throw new Error('El enlace de BOOTH no es válido.')
    return previewBoothProduct(url)
  })

  ipcMain.handle('page:preview', async (_event, url: string) => { assertAdminMode(); return previewPublicPage(url) })
  ipcMain.handle('page:preview-images', async (_event, input: { token: string; imageUrls: string[] }) => {
    assertAdminMode()
    if (!input || typeof input.token !== 'string' || !Array.isArray(input.imageUrls)) throw new Error('La selección de imágenes de la página no es válida.')
    const page = getPendingPageImport(input.token)
    const allowed = new Set(page.imageCandidates.map((candidate) => candidate.url))
    const requested = [...new Set(input.imageUrls.filter((url): url is string => typeof url === 'string'))]
    if (requested.some((url) => !allowed.has(url))) throw new Error('La selección contiene una imagen que no pertenece a la vista previa validada.')
    return createPublicPageImagePreviews(input.token, requested)
  })
  ipcMain.handle('page:import-images', async (_event, input: { token: string; kind: 'asset' | 'base'; id: number; imageUrls: string[] }) => {
    assertAdminMode()
    if (!input || !['asset', 'base'].includes(input.kind) || !Number.isSafeInteger(input.id) || input.id <= 0 || !Array.isArray(input.imageUrls)) throw new Error('La selección de imágenes de la página no es válida.')
    const page = getPendingPageImport(String(input.token ?? ''))
    const allowed = new Set(page.imageCandidates.map((candidate) => candidate.url))
    const requested = [...new Set(input.imageUrls.filter((url): url is string => typeof url === 'string'))]
    if (requested.some((url) => !allowed.has(url))) throw new Error('La selección contiene una imagen que no pertenece a la vista previa validada.')
    if (requested.length > 20) throw new Error('Puedes importar como máximo 20 imágenes por publicación.')
    const result = await importPublicPageImages({ kind: input.kind, id: input.id }, String(input.token), requested)
    return result
  })
  ipcMain.handle('gemini:analyze-page', async (event, token: string) => {
    assertAdminMode()
    return analyzePendingPageWithGemini(String(token ?? ''), (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send('gemini:analysis-progress', progress)
    })
  })
  ipcMain.handle('gemini:config', async (_event, input: { apiKey?: string; model?: string }) => saveGeminiConfig(input ?? {}))
  ipcMain.handle('gemini:remove-key', async () => removeGeminiApiKey())
  ipcMain.handle('gemini:models', async () => listGeminiModels())
  ipcMain.handle('gemini:test', async () => testGeminiConnection())

  ipcMain.handle('booth:import', async (_event, input: BoothImportInput) => {
    assertAdminMode()
    if (!input || typeof input !== 'object' || !['asset', 'base'].includes(input.kind)) throw new Error('Tipo de importación no válido.')
    const preview = getPendingBoothImport(String(input.token ?? ''))
    const name = String(input.name ?? '').trim().slice(0, 180)
    const creator = String(input.creator ?? '').trim().slice(0, 120)
    const description = String(input.description ?? '').slice(0, 24000)
    const notes = String(input.notes ?? '').slice(0, 500_000)
    const format = String(input.format ?? 'Sin especificar').trim().slice(0, 100) || 'Sin especificar'
    if (name.length < 2) throw new Error('El nombre del recurso debe tener al menos 2 caracteres.')

    const selectedBaseIds = Array.isArray(input.baseIds) ? Array.from(new Set(input.baseIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))) : []
    const requirements = Array.isArray(input.requirements) ? input.requirements.slice(0, 40) : []
    const requestedImageUrls = Array.isArray(input.imageUrls) ? new Set(input.imageUrls.filter((value): value is string => typeof value === 'string')) : null
    const selectedImageUrls = requestedImageUrls ? preview.imageUrls.filter((url) => requestedImageUrls.has(url)) : preview.imageUrls
    if (input.kind === 'asset') {
      const currentAssets = listAssets()
      const targetAsset = input.targetAssetId ? currentAssets.find((asset) => asset.id === Number(input.targetAssetId)) : undefined
      if (input.targetAssetId && !targetAsset) throw new Error('El asset que elegiste para actualizar ya no existe.')
      if (targetAsset && targetAsset.sourceUrl !== preview.sourceUrl) throw new Error('Solo puedes actualizar un asset con la misma publicación original de BOOTH.')
      const duplicate = currentAssets.find((asset) => asset.sourceUrl === preview.sourceUrl && asset.id !== targetAsset?.id)
      if (duplicate) throw new Error(`Este enlace ya está registrado como asset: "${duplicate.name}". Selecciónalo para actualizarlo.`)
      const existingBase = listBases().find((base) => base.sourceUrl === preview.sourceUrl)
      if (existingBase) throw new Error(`Este enlace ya está registrado como base: "${existingBase.name}".`)
      if (!selectedBaseIds.length) throw new Error('Selecciona al menos una base compatible para este asset.')
      const saved = saveAsset({
        id: targetAsset?.id, name, originalTitle: input.originalTitle ?? preview.title, creator, description, sourceUrl: preview.sourceUrl, downloadUrl: targetAsset?.downloadUrl ?? '',
        category: input.category, format, baseIds: selectedBaseIds, notes: notes || targetAsset?.notes || ''
      })
      replaceEntityRequirements('asset', saved.id, requirements)
      const imageResult = await importBoothImagesForAsset(saved.id, selectedImageUrls)
      await autoShareSavedEntry('asset', saved.id)
      clearPendingBoothImport(preview.token)
      return { kind: 'asset' as const, id: saved.id, name: saved.name, imagesImported: imageResult.imported, imageWarnings: imageResult.warnings }
    }

    const allBases = listBases()
    const targetBase = input.targetBaseId ? allBases.find((base) => base.id === input.targetBaseId) : undefined
    if (input.targetBaseId && !targetBase) throw new Error('La base que elegiste para actualizar ya no existe.')
    const duplicateBase = allBases.find((base) => base.sourceUrl === preview.sourceUrl && base.id !== targetBase?.id)
    if (duplicateBase) throw new Error(`Este enlace ya está registrado como la base "${duplicateBase.name}".`)
    const duplicateAsset = listAssets().find((asset) => asset.sourceUrl === preview.sourceUrl)
    if (duplicateAsset) throw new Error(`Este enlace ya está registrado como asset: "${duplicateAsset.name}".`)
    const saved = saveBase({ id: targetBase?.id, name, originalTitle: input.originalTitle ?? preview.title, creator, description, sourceUrl: preview.sourceUrl, downloadUrl: targetBase?.downloadUrl ?? '', format, notes: [targetBase?.notes || `Importado desde BOOTH · ID ${preview.productId}`, notes].filter(Boolean).join('\n\n') })
    replaceEntityRequirements('base', saved.id, requirements)
    const imageResult = await importBoothImagesForBase(saved.id, selectedImageUrls)
    await autoShareSavedEntry('base', saved.id)
    clearPendingBoothImport(preview.token)
    return { kind: 'base' as const, id: saved.id, name: saved.name, imagesImported: imageResult.imported, imageWarnings: imageResult.warnings }
  })
  ipcMain.handle('catalog:set-base-preview', async (_event, baseId: number, selection: AssetPreviewSelection) => {
    assertAdminMode()
    const { saveBasePreview } = await import('../services/storage')
    await saveBasePreview(baseId, selection)
    const base = listBases().find((item) => item.id === baseId)
    if (!base) throw new Error('No se encontró la base.')
    return base
  })
  ipcMain.handle('catalog:add-asset-gallery-image', async (_event, assetId: number, selection: AssetPreviewSelection) => { assertAdminMode(); await saveAssetGalleryImage(assetId, selection); const asset = listAssets().find((item) => item.id === assetId); if (!asset) throw new Error('No se encontró el asset.'); return asset })
  ipcMain.handle('catalog:add-base-gallery-image', async (_event, baseId: number, selection: AssetPreviewSelection) => { assertAdminMode(); await saveBaseGalleryImage(baseId, selection); const base = listBases().find((item) => item.id === baseId); if (!base) throw new Error('No se encontró la base.'); return base })
  ipcMain.handle('catalog:remove-asset-gallery-image', async (_event, assetId: number, previewKey: string) => { assertAdminMode(); return removeAssetGalleryImage(assetId, String(previewKey ?? '')) })
  ipcMain.handle('catalog:remove-base-gallery-image', async (_event, baseId: number, previewKey: string) => { assertAdminMode(); return removeBaseGalleryImage(baseId, String(previewKey ?? '')) })
  ipcMain.handle('catalog:set-requirements', async (_event, kind: 'asset' | 'base', id: number, requirements: DetectedRequirement[]) => { assertAdminMode(); return replaceEntityRequirements(kind, id, Array.isArray(requirements) ? requirements : []) })
  ipcMain.handle('catalog:set-asset-cover', async (_event, assetId: number, cover: { offsetX: number; offsetY: number; scale: number }) => { assertAdminMode(); return setAssetCover(assetId, cover) })
  ipcMain.handle('catalog:set-base-cover', async (_event, baseId: number, cover: { offsetX: number; offsetY: number; scale: number }) => { assertAdminMode(); return setBaseCover(baseId, cover) })
  ipcMain.handle('catalog:delete', async (_event, assetId: number) => { assertAdminMode(); deleteAsset(assetId) })
  ipcMain.handle('catalog:delete-base', async (_event, baseId: number) => { assertAdminMode(); deleteBase(baseId) })
  ipcMain.handle('catalog:reorder-assets', async (_event, assetIds: number[]) => { assertAdminMode(); reorderAssets(assetIds) })
  ipcMain.handle('catalog:reorder-bases', async (_event, baseIds: number[]) => { assertAdminMode(); reorderBases(baseIds) })
  ipcMain.handle('catalog:favorite', async (_event, assetId: number) => toggleFavorite(assetId))
  ipcMain.handle('catalog:set-preview', async (_event, assetId: number, selection: AssetPreviewSelection) => { assertAdminMode(); await saveAssetPreview(assetId, selection); const asset = listAssets().find((item) => item.id === assetId); if (!asset) throw new Error('No se encontró el asset.'); return asset })

  ipcMain.handle('storage:choose-root', async () => {
    if (getActiveDownloadCount() > 0) throw new Error('Hay descargas en curso. Espera a que terminen o cancélalas antes de cambiar la ubicación de la biblioteca.')
    return chooseLibraryFolder()
  })
  ipcMain.handle('storage:choose-download-root', async () => { if (getActiveDownloadCount() > 0) throw new Error('Espera a que terminen o cancela las descargas antes de cambiar la carpeta de destino.'); return chooseDownloadFolder() })
  ipcMain.handle('storage:open-download-root', async () => openDownloadFolder())
  ipcMain.handle('downloads:open-destination', async (_event, destination: string) => openDownloadDestination(String(destination ?? '')))
  ipcMain.handle('storage:status', async () => getStorageStatus(true))
  ipcMain.handle('storage:drives', async () => listDrives())
  ipcMain.handle('storage:open-root', async () => openLibraryFolder())
  ipcMain.handle('storage:reveal-file', async (_event, fileId: number) => revealStoredFile(fileId))
  ipcMain.handle('storage:import-file', async (_event, assetId: number) => { assertAdminMode(); return importFileForAsset(assetId) })
  ipcMain.handle('storage:import-base-file', async (_event, baseId: number) => { assertAdminMode(); return importFileForBase(baseId) })
  ipcMain.handle('storage:choose-preview', async () => { assertAdminMode(); return chooseAssetPreviewFile() })
  ipcMain.handle('storage:choose-previews', async () => { assertAdminMode(); return chooseAssetPreviewFiles() })

  ipcMain.handle('appearance:choose-background', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Elegir fondo de VRChat Asset Library',
      properties: ['openFile'],
      filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    const selectedPath = result.filePaths[0]
    const stat = fs.statSync(selectedPath)
    if (!stat.isFile() || stat.size < 1 || stat.size > 30 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 30 MB.')
    const image = nativeImage.createFromPath(selectedPath)
    if (image.isEmpty()) throw new Error('No se pudo leer la imagen seleccionada.')
    const size = image.getSize()
    const scale = Math.min(1, 2560 / Math.max(size.width, 1), 1800 / Math.max(size.height, 1))
    const processed = scale < 1 ? image.resize({ width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)), quality: 'good' }) : image
    const jpeg = processed.toJPEG(86)
    const folder = path.join(app.getPath('userData'), 'theme-backgrounds')
    fs.mkdirSync(folder, { recursive: true })
    const fileName = `${randomUUID()}.jpg`
    fs.writeFileSync(path.join(folder, fileName), jpeg)
    // Keep only the currently selected wallpaper to avoid accumulating unused copies.
    for (const existing of fs.readdirSync(folder)) {
      if (existing !== fileName && /^[a-f0-9-]{36}\.jpg$/i.test(existing)) {
        try { fs.unlinkSync(path.join(folder, existing)) } catch { /* Best-effort cleanup. */ }
      }
    }
    return `theme-background://image/${fileName}`
  })
  ipcMain.handle('appearance:clear-background', async () => {
    const folder = path.join(app.getPath('userData'), 'theme-backgrounds')
    if (!fs.existsSync(folder)) return
    for (const fileName of fs.readdirSync(folder)) {
      if (/^[a-f0-9-]{36}\.jpg$/i.test(fileName)) {
        try { fs.unlinkSync(path.join(folder, fileName)) } catch { /* Best-effort cleanup. */ }
      }
    }
  })

  ipcMain.handle('downloads:start', async (_event, assetId: number) => startAssetDownload(assetId, getWindow()))
  ipcMain.handle('downloads:start-base', async (_event, baseId: number) => startBaseDownload(baseId, getWindow()))
  ipcMain.handle('downloads:cancel', async (_event, downloadId: number) => cancelAssetDownload(downloadId))
  ipcMain.handle('downloads:list', async () => withDownloadAvailability(listDownloads()))
  ipcMain.handle('downloads:clear-history', async () => {
    // Keep installation manifests: a completed install may be retained by the
    // database as the current state for an asset/base, even if it is outside
    // the visible history page. These small files are operational metadata.
    return clearDownloadHistory()
  })

  ipcMain.handle('external:open', async (_event, urlValue: string) => {
    const url = new URL(urlValue)
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Solo se pueden abrir enlaces HTTP o HTTPS.')
    await shell.openExternal(url.toString())
  })

  ipcMain.handle('settings:update', async (_event, input: { showDemoAssets?: boolean; adminMode?: boolean }) => {
    if (typeof input.showDemoAssets === 'boolean') setSetting('showDemoAssets', String(input.showDemoAssets))
    if (typeof input.adminMode === 'boolean') setSetting('adminMode', String(input.adminMode))
    return {
      showDemoAssets: getSetting('showDemoAssets', 'true') === 'true',
      adminMode: getSetting('adminMode', 'false') === 'true'
    }
  })

  ipcMain.handle('dialog:open-file', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'] })
    return result.canceled ? null : result.filePaths[0] ?? null
  })

  ipcMain.on('window:minimize', () => getWindow()?.minimize())
  ipcMain.on('window:toggle-maximize', () => {
    const window = getWindow()
    if (!window) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })
  ipcMain.on('window:close', () => getWindow()?.close())
  ipcMain.handle('window:is-maximized', () => Boolean(getWindow()?.isMaximized()))
  ipcMain.handle('window:set-zoom-factor', (event, requestedFactor: number) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender)
    if (!targetWindow || targetWindow.isDestroyed() || !Number.isFinite(requestedFactor)) return 1
    const factor = Math.max(0.75, Math.min(1.5, requestedFactor))
    targetWindow.webContents.setZoomFactor(factor)
    return factor
  })
}
