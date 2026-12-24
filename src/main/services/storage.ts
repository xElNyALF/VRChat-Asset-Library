import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { app, dialog, shell, nativeImage, type NativeImage } from 'electron'
import type { DriveInfo, StorageStatus, StoredFile } from '../../shared/types'
import { createStoredFile, getSetting, getStoredFile, listStoredFiles, countStoredFiles, setSetting, getStoredFileByHash, relocateStoredFilePaths, setAssetPreview, setBasePreview as dbSetBasePreview, addAssetGalleryImage as dbAddAssetGalleryImage, addBaseGalleryImage as dbAddBaseGalleryImage, getAsset, getBase, commitLibraryRelocation, migratePreviewStorageDirectory, getPreviewStorageDirectory, getPreviewStorageSummary, setPreviewStorageDirectory } from '../database/database'
import { fetchPublicImagesForPendingPage } from './page-importer'

const execFileAsync = promisify(execFile)
const pendingPreviewSelections = new Map<string, { path: string; createdAt: number }>()
let driveCache: { expiresAt: number; drives: DriveInfo[] } | null = null
let driveLookupInFlight: Promise<DriveInfo[]> | null = null
const DRIVE_CACHE_MS = 30_000

export function defaultLibraryRoot(): string {
  return path.join(app.getPath('documents'), 'VRChatAssets')
}


export function defaultDownloadRoot(): string {
  return path.join(app.getPath('documents'), 'VRChatDownloads')
}

export function currentDownloadRoot(): string {
  const configured = getSetting('downloadRoot', '')
  const root = configured || defaultDownloadRoot()
  fs.mkdirSync(root, { recursive: true })
  if (!configured) setSetting('downloadRoot', root)
  return root
}

export async function chooseDownloadFolder(): Promise<string | null> {
  const current = currentDownloadRoot()
  const result = await dialog.showOpenDialog({
    title: 'Elegir carpeta para modelos descargados',
    defaultPath: current,
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || !result.filePaths[0]) return null
  const selected = path.resolve(result.filePaths[0])
  fs.mkdirSync(selected, { recursive: true })
  setSetting('downloadRoot', selected)
  return selected
}

export async function openDownloadFolder(): Promise<void> {
  const root = currentDownloadRoot()
  const error = await shell.openPath(root)
  if (error) throw new Error(error)
}

export function currentLibraryRoot(): string {
  const configured = getSetting('libraryRoot', '')
  if (configured) return configured
  const fallback = defaultLibraryRoot()
  fs.mkdirSync(fallback, { recursive: true })
  ensureLibraryLayout(fallback)
  setSetting('libraryRoot', fallback)
  return fallback
}

export interface LibraryMigrationResult {
  rootPath: string
  migratedFiles: number
  migratedPreviews: number
  skippedMissingFiles: number
  skippedMissingPreviews: number
  copiedBytes: number
  previousRootPreserved: boolean
}

function isSameOrNestedPath(parentValue: string, childValue: string): boolean {
  const parent = path.resolve(parentValue).replace(/[\\/]+$/, '')
  const child = path.resolve(childValue).replace(/[\\/]+$/, '')
  const left = process.platform === 'win32' ? parent.toLowerCase() : parent
  const right = process.platform === 'win32' ? child.toLowerCase() : child
  return right === left || right.startsWith(`${left}${path.sep}`)
}

function ensureLibraryLayout(root: string): void {
  for (const folder of ['objects', 'previews', '.incoming', 'backups', 'exports']) {
    fs.mkdirSync(path.join(root, folder), { recursive: true })
  }
}

async function copyVerifiedFile(sourcePath: string, destinationPath: string, expectedHash: string): Promise<{ copied: boolean; bytes: number }> {
  if (!fs.existsSync(sourcePath)) throw new Error(`No se encontró un archivo registrado: ${sourcePath}`)
  const sourceHash = await hashFile(sourcePath)
  if (sourceHash.toLowerCase() !== expectedHash.toLowerCase()) throw new Error(`El archivo original no coincide con su SHA-256: ${path.basename(sourcePath)}`)
  if (fs.existsSync(destinationPath)) {
    const destinationHash = await hashFile(destinationPath)
    if (destinationHash.toLowerCase() !== expectedHash.toLowerCase()) throw new Error(`La carpeta destino ya contiene un archivo diferente: ${path.basename(destinationPath)}`)
    return { copied: false, bytes: 0 }
  }
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true })
  const temporary = `${destinationPath}.${randomUUID()}.part`
  try {
    await fs.promises.copyFile(sourcePath, temporary)
    const copiedHash = await hashFile(temporary)
    if (copiedHash.toLowerCase() !== expectedHash.toLowerCase()) throw new Error(`Falló la verificación de copia: ${path.basename(sourcePath)}`)
    await fs.promises.rename(temporary, destinationPath)
    return { copied: true, bytes: fs.statSync(destinationPath).size }
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined)
    throw error
  }
}

export async function chooseLibraryFolder(): Promise<LibraryMigrationResult | null> {
  const currentRoot = path.resolve(currentLibraryRoot())
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar ubicación de la biblioteca',
    defaultPath: currentRoot,
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || !result.filePaths[0]) return null
  const selected = path.resolve(result.filePaths[0])
  if (selected.toLowerCase() === currentRoot.toLowerCase()) return null
  if (isSameOrNestedPath(currentRoot, selected) || isSameOrNestedPath(selected, currentRoot)) {
    throw new Error('Selecciona una carpeta independiente. No se puede mover la biblioteca dentro de sí misma ni a una carpeta que la contenga.')
  }

  const storedFiles = listStoredFiles()
  const previewSummary = getPreviewStorageSummary()
  const estimatedBytes = storedFiles.reduce((total, file) => total + Math.max(0, file.sizeBytes), 0) + previewSummary.bytes
  fs.mkdirSync(selected, { recursive: true })
  try {
    const stats = fs.statfsSync(selected)
    const freeBytes = Number(stats.bavail * stats.bsize)
    if (Number.isFinite(freeBytes) && estimatedBytes > freeBytes) {
      throw new Error(`No hay espacio suficiente en la carpeta elegida. Se necesitan aproximadamente ${Math.ceil(estimatedBytes / (1024 * 1024))} MB.`)
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('No hay espacio suficiente')) throw error
  }

  const confirmation = await dialog.showMessageBox({
    type: 'question',
    title: 'Mover contenido de la biblioteca',
    message: '¿Copiar todos tus archivos a la nueva ubicación?',
    detail: `Se copiarán ${storedFiles.length} archivos vinculados y ${previewSummary.copied} portadas/galerías a:
${selected}

La app verificará las copias y actualizará las rutas. La carpeta anterior NO se eliminará; quedará como respaldo hasta que compruebes que todo está correcto. El catálogo y las claves cifradas permanecerán en este equipo.`,
    buttons: ['Copiar y cambiar ubicación', 'Cancelar'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  })
  if (confirmation.response !== 0) return null

  ensureLibraryLayout(selected)
  const updates: Array<{ id: number; absolutePath: string }> = []
  let migratedFiles = 0
  let skippedMissingFiles = 0
  let copiedBytes = 0
  for (const file of storedFiles) {
    if (!fs.existsSync(file.absolutePath)) { skippedMissingFiles += 1; continue }
    const extension = /^\.[a-z0-9]{1,12}$/i.test(file.extension) ? file.extension.toLowerCase() : path.extname(file.fileName).toLowerCase()
    const targetPath = path.join(selected, 'objects', file.sha256.slice(0, 2), `${file.sha256}${extension}`)
    const copied = await copyVerifiedFile(file.absolutePath, targetPath, file.sha256)
    if (copied.copied) { migratedFiles += 1; copiedBytes += copied.bytes }
    updates.push({ id: file.id, absolutePath: targetPath })
  }

  const oldPreviewDirectory = getPreviewStorageDirectory()
  let previewResult: { copied: number; missing: number; bytes: number } = { copied: 0, missing: 0, bytes: 0 }
  try {
    const manifest = {
      product: 'VRChat Asset Library',
      layoutVersion: 1,
      createdAt: new Date().toISOString(),
      folders: { objects: 'objects', previews: 'previews', incoming: '.incoming', backups: 'backups', exports: 'exports' },
      note: 'El catálogo SQLite y las credenciales cifradas permanecen en el perfil local de esta instalación.'
    }
    const manifestPath = path.join(selected, 'library-manifest.json')
    const manifestTemporary = `${manifestPath}.${randomUUID()}.tmp`
    await fs.promises.writeFile(manifestTemporary, JSON.stringify(manifest, null, 2), 'utf8')
    await fs.promises.rename(manifestTemporary, manifestPath)

    previewResult = migratePreviewStorageDirectory(path.join(selected, 'previews'))
    const selectedRoot = path.parse(selected).root
    const cachedDrives = getCachedDrives() ?? []
    const matched = cachedDrives.find((drive) => process.platform === 'win32'
      ? drive.root.toUpperCase() === selectedRoot.toUpperCase()
      : selected === drive.root || selected.startsWith(`${drive.root}${path.sep}`))
    commitLibraryRelocation(updates, {
      rootPath: selected,
      previousRootPath: currentRoot,
      driveId: matched?.id ?? '',
      driveLabel: matched?.label ?? 'Carpeta local',
      driveRelativePath: matched ? path.relative(matched.root, selected) : ''
    })
    // If the drive inventory was not cached, bind a stable volume ID in the
    // background so removable disks can be recognized after Windows changes letters.
    if (!matched) {
      void listDrives(true).then((drives) => {
        const resolvedDrive = drives.find((drive) => process.platform === 'win32'
          ? drive.root.toUpperCase() === selectedRoot.toUpperCase()
          : selected === drive.root || selected.startsWith(`${drive.root}${path.sep}`))
        if (!resolvedDrive) return
        setSetting('libraryDriveId', resolvedDrive.id)
        setSetting('libraryDriveLabel', resolvedDrive.label)
        setSetting('libraryDriveRelativePath', path.relative(resolvedDrive.root, selected))
      }).catch(() => undefined)
    }
  } catch (error) {
    try { setPreviewStorageDirectory(oldPreviewDirectory) } catch { /* Keep the original migration error. */ }
    throw error
  }

  return {
    rootPath: selected,
    migratedFiles,
    migratedPreviews: previewResult.copied,
    skippedMissingFiles,
    skippedMissingPreviews: previewResult.missing,
    copiedBytes: copiedBytes + previewResult.bytes,
    previousRootPreserved: true
  }
}

function formatDriveType(value: string): DriveInfo['driveType'] {
  const text = value.toLowerCase()
  if (text.includes('removable')) return 'removable'
  if (text.includes('fixed')) return 'fixed'
  if (text.includes('network')) return 'network'
  return 'unknown'
}

async function getWindowsDrives(): Promise<DriveInfo[]> {
  const script = `$items = Get-Volume | Where-Object { $_.DriveLetter } | ForEach-Object { [PSCustomObject]@{ DriveLetter = [string]$_.DriveLetter; UniqueId = [string]$_.UniqueId; FileSystemLabel = [string]$_.FileSystemLabel; FileSystem = [string]$_.FileSystem; Size = [int64]$_.Size; SizeRemaining = [int64]$_.SizeRemaining; DriveType = [string]$_.DriveType } }; ConvertTo-Json -InputObject @($items) -Compress`
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeout: 12000, windowsHide: true, maxBuffer: 1024 * 1024 })
  const parsed = JSON.parse(stdout.trim() || '[]') as Array<Record<string, unknown>>
  return parsed.map((item) => {
    const letter = String(item.DriveLetter ?? '').replace(/:/g, '').toUpperCase()
    const root = `${letter}:\\`
    const label = String(item.FileSystemLabel ?? '').trim() || 'Disco local'
    return {
      id: String(item.UniqueId ?? `volume:${letter}`), root, name: `${letter}:`, label,
      fileSystem: String(item.FileSystem ?? 'Desconocido'), totalBytes: Number(item.Size ?? 0),
      freeBytes: Number(item.SizeRemaining ?? 0), driveType: formatDriveType(String(item.DriveType ?? 'unknown')), connected: true
    }
  })
}

async function getUnixDrives(): Promise<DriveInfo[]> {
  const candidates = ['/mnt', '/media', '/Volumes', os.homedir()]
  const roots = new Set<string>()
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue
    try {
      const entries = fs.readdirSync(candidate, { withFileTypes: true })
      for (const entry of entries) if (entry.isDirectory()) roots.add(path.join(candidate, entry.name))
    } catch { /* directorio no accesible */ }
  }
  const list: DriveInfo[] = []
  for (const root of roots) {
    try {
      const stat = fs.statfsSync(root)
      list.push({ id: `mount:${root}`, root, name: path.basename(root), label: path.basename(root), fileSystem: 'Desconocido', totalBytes: Number(stat.blocks * stat.bsize), freeBytes: Number(stat.bavail * stat.bsize), driveType: 'unknown', connected: true })
    } catch { /* mount no disponible */ }
  }
  return list
}

export function getCachedDrives(): DriveInfo[] | undefined {
  if (!driveCache) return undefined
  return driveCache.drives.map((drive) => ({ ...drive }))
}

export async function listDrives(forceRefresh = false): Promise<DriveInfo[]> {
  if (!forceRefresh && driveCache && Date.now() < driveCache.expiresAt) return driveCache.drives.map((drive) => ({ ...drive }))
  if (driveLookupInFlight) return driveLookupInFlight.then((drives) => drives.map((drive) => ({ ...drive })))
  driveLookupInFlight = (async () => {
    let drives: DriveInfo[]
    if (process.platform === 'win32') {
      try { drives = await getWindowsDrives() } catch { drives = [] }
    } else drives = await getUnixDrives()
    driveCache = { drives, expiresAt: Date.now() + DRIVE_CACHE_MS }
    return drives
  })()
  try { return (await driveLookupInFlight).map((drive) => ({ ...drive })) }
  finally { driveLookupInFlight = null }
}

/** Fast local-only status used during app startup; it never spawns PowerShell or calls a network service. */
export function getStorageStatusSnapshot(): StorageStatus {
  const normalized = path.resolve(currentLibraryRoot())
  const rootExists = fs.existsSync(normalized)
  if (rootExists) { try { ensureLibraryLayout(normalized) } catch { /* A read-only library can still be browsed. */ } }
  let totalBytes: number | null = null
  let freeBytes: number | null = null
  if (rootExists) {
    try {
      const stat = fs.statfsSync(normalized)
      totalBytes = Number(stat.blocks * stat.bsize)
      freeBytes = Number(stat.bavail * stat.bsize)
    } catch { /* optional filesystem details */ }
  }
  const expectedId = getSetting('libraryDriveId', '')
  const label = getSetting('libraryDriveLabel', '')
  return {
    rootPath: normalized, rootExists, driveId: expectedId || null,
    driveLabel: label || (rootExists ? 'Carpeta local' : 'Unidad no disponible'),
    connected: rootExists, totalBytes, freeBytes, fileCount: countStoredFiles()
  }
}

export async function getStorageStatus(forceDriveRefresh = false): Promise<StorageStatus> {
  let normalized = path.resolve(currentLibraryRoot())
  const drives = await listDrives(forceDriveRefresh)
  const expectedId = getSetting('libraryDriveId', '')
  const relativePath = getSetting('libraryDriveRelativePath', '')
  let matched = expectedId ? drives.find((drive) => drive.id === expectedId) : undefined

  // If Windows assigns a different letter to the same physical volume, remap the saved root.
  if (matched && process.platform === 'win32') {
    const relocatedRoot = path.resolve(matched.root, relativePath)
    if (path.parse(normalized).root.toUpperCase() !== path.parse(relocatedRoot).root.toUpperCase()) {
      const oldRoot = normalized
      relocateStoredFilePaths(oldRoot, relocatedRoot)
      normalized = relocatedRoot
      setSetting('libraryRoot', normalized)
      try {
        ensureLibraryLayout(relocatedRoot)
        migratePreviewStorageDirectory(path.join(relocatedRoot, 'previews'))
      } catch (error) {
        console.warn('No se pudieron reubicar las imágenes después del cambio de letra de unidad; se conserva la ubicación previa:', error)
      }
    }
  }

  const rootLetter = process.platform === 'win32' ? path.parse(normalized).root.toUpperCase() : ''
  const volumeAtSavedLetter = process.platform === 'win32'
    ? drives.find((drive) => drive.root.toUpperCase() === rootLetter)
    : drives.find((drive) => normalized === drive.root || normalized.startsWith(`${drive.root}${path.sep}`))
  if (!expectedId) matched = volumeAtSavedLetter
  const correctVolume = !expectedId || (matched?.id === expectedId)
  const rootExists = correctVolume && fs.existsSync(normalized)
  if (rootExists) {
    try {
      ensureLibraryLayout(normalized)
      const activePreviewTarget = path.join(normalized, 'previews')
      if (path.resolve(getPreviewStorageDirectory()).toLowerCase() !== path.resolve(activePreviewTarget).toLowerCase()) {
        // Also handles reconnecting the same drive letter after an offline startup.
        migratePreviewStorageDirectory(activePreviewTarget)
      }
    } catch (error) {
      console.warn('No se pudo activar la carpeta de portadas/galerías de la biblioteca:', error)
    }
  }
  let totalBytes: number | null = null
  let freeBytes: number | null = null
  if (rootExists) {
    try {
      const stat = fs.statfsSync(normalized)
      totalBytes = Number(stat.blocks * stat.bsize)
      freeBytes = Number(stat.bavail * stat.bsize)
    } catch { /* algunos sistemas de archivos no exponen statfs */ }
  } else if (matched) {
    totalBytes = matched.totalBytes
    freeBytes = matched.freeBytes
  }
  const savedLabel = getSetting('libraryDriveLabel', '')
  return {
    rootPath: normalized,
    rootExists,
    driveId: expectedId || matched?.id || null,
    driveLabel: matched?.label ?? (expectedId ? `${savedLabel || 'Disco'} (desconectado)` : rootExists ? 'Carpeta local' : 'Unidad no disponible'),
    connected: Boolean(matched) && rootExists && correctVolume,
    totalBytes,
    freeBytes,
    fileCount: countStoredFiles()
  }
}

export async function ensureLibraryRootAvailable(): Promise<string> {
  const status = await getStorageStatus() // Also remaps paths if Windows changed the volume letter.
  const root = path.resolve(status.rootPath)
  const expectedId = getSetting('libraryDriveId', '')
  if (expectedId && !status.connected) {
    throw new Error(`El disco "${getSetting('libraryDriveLabel', 'Biblioteca')}" no está conectado o su carpeta no está disponible. Conéctalo o elige otra ubicación en Configuración.`)
  }
  ensureLibraryLayout(root)
  const targetPreviews = path.join(root, 'previews')
  if (path.resolve(getPreviewStorageDirectory()).toLowerCase() !== path.resolve(targetPreviews).toLowerCase()) {
    // A removable disk may have been disconnected during startup. When it returns,
    // bring any previews created in the local fallback into the selected library.
    migratePreviewStorageDirectory(targetPreviews)
  }
  return root
}

export async function openLibraryFolder(): Promise<void> {
  const root = await ensureLibraryRootAvailable()
  const error = await shell.openPath(root)
  if (error) throw new Error(error)
}

export async function revealStoredFile(fileId: number): Promise<void> {
  const file = getStoredFile(fileId)
  if (!file) throw new Error('No se encontró el archivo registrado.')
  if (!fs.existsSync(file.absolutePath)) throw new Error('El archivo no está disponible en este momento. Comprueba que el disco esté conectado.')
  shell.showItemInFolder(file.absolutePath)
}

export async function chooseImportFile(): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    title: 'Importar archivo al asset seleccionado',
    properties: ['openFile'],
    filters: [{ name: 'Archivos de assets', extensions: ['unitypackage', 'fbx', 'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'webp', 'tga', 'psd', 'blend', 'obj', 'glb', 'gltf', 'prefab', 'mat', 'asset', 'txt', '*'] }]
  })
  if (result.canceled || !result.filePaths[0]) return null
  return result.filePaths[0]
}

export async function hashFile(filePath: string): Promise<string> {
  const { createHash } = await import('node:crypto')
  const { createReadStream } = await import('node:fs')
  const hash = createHash('sha256')
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolve)
  })
  return hash.digest('hex')
}

async function storeLocalFileForOwner(owner: { assetId?: number; baseId?: number }, sourcePath: string, preferredFileName?: string): Promise<StoredFile> {
  if (!fs.existsSync(sourcePath)) throw new Error('El archivo de origen ya no existe.')
  const stat = fs.statSync(sourcePath)
  if (!stat.isFile()) throw new Error('La ruta seleccionada no es un archivo.')
  const sha256 = await hashFile(sourcePath)
  const displayName = preferredFileName?.trim() || path.basename(sourcePath)
  const extension = path.extname(displayName).toLowerCase() || path.extname(sourcePath).toLowerCase()
  const fileName = path.basename(displayName)
  const root = await ensureLibraryRootAvailable()
  const existing = getStoredFileByHash(sha256)
  if (existing && fs.existsSync(existing.absolutePath)) {
    try {
      const existingHash = await hashFile(existing.absolutePath)
      if (existingHash.toLowerCase() === sha256.toLowerCase()) {
        return createStoredFile({ ...owner, fileName, extension: existing.extension || extension, sizeBytes: stat.size, sha256, absolutePath: existing.absolutePath })
      }
    } catch { /* el archivo registrado está dañado o no se puede leer; se reconstruirá */ }
  }

  const objectDirectory = path.join(root, 'objects', sha256.slice(0, 2))
  const storedExtension = existing?.extension || extension
  const destination = path.join(objectDirectory, `${sha256}${storedExtension}`)
  fs.mkdirSync(objectDirectory, { recursive: true })
  let destinationIsValid = false
  if (fs.existsSync(destination)) {
    try { destinationIsValid = (await hashFile(destination)).toLowerCase() === sha256.toLowerCase() }
    catch { destinationIsValid = false }
  }
  if (!destinationIsValid && path.resolve(sourcePath) !== path.resolve(destination)) {
    const temporary = `${destination}.${randomUUID()}.part`
    fs.copyFileSync(sourcePath, temporary)
    if (fs.existsSync(destination)) fs.rmSync(destination, { force: true })
    fs.renameSync(temporary, destination)
  }
  return createStoredFile({ ...owner, fileName, extension: storedExtension, sizeBytes: stat.size, sha256, absolutePath: destination })
}

export async function storeLocalFile(assetId: number, sourcePath: string, preferredFileName?: string): Promise<StoredFile> {
  return storeLocalFileForOwner({ assetId }, sourcePath, preferredFileName)
}

export async function storeLocalFileForBase(baseId: number, sourcePath: string, preferredFileName?: string): Promise<StoredFile> {
  return storeLocalFileForOwner({ baseId }, sourcePath, preferredFileName)
}

export async function importFileForAsset(assetId: number): Promise<StoredFile | null> {
  const selected = await chooseImportFile()
  if (!selected) return null
  return storeLocalFile(assetId, selected)
}

export async function importFileForBase(baseId: number): Promise<StoredFile | null> {
  const selected = await chooseImportFile()
  if (!selected) return null
  return storeLocalFileForBase(baseId, selected)
}



function registerPreviewSelection(selectedPathValue: string): { token: string; fileName: string; previewDataUrl: string } {
  const selectedPath = path.resolve(selectedPathValue)
  if (!fs.existsSync(selectedPath) || !fs.statSync(selectedPath).isFile()) throw new Error('No se encontró la imagen seleccionada.')
  const extension = path.extname(selectedPath).toLowerCase()
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) throw new Error('Formato de imagen no admitido. Utiliza PNG, JPG o WEBP.')
  const stat = fs.statSync(selectedPath)
  if (stat.size < 1 || stat.size > 20 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 20 MB.')
  const image = nativeImage.createFromPath(selectedPath)
  if (image.isEmpty()) throw new Error('Electron no pudo leer la imagen seleccionada.')
  const thumbnail = image.resize({ width: 240, height: 240, quality: 'good' }).toJPEG(76)
  const now = Date.now()
  for (const [key, value] of pendingPreviewSelections) if (now - value.createdAt > 10 * 60 * 1000) pendingPreviewSelections.delete(key)
  const token = randomUUID()
  pendingPreviewSelections.set(token, { path: selectedPath, createdAt: now })
  return { token, fileName: path.basename(selectedPath), previewDataUrl: `data:image/jpeg;base64,${thumbnail.toString('base64')}` }
}

export async function chooseAssetPreviewFile(): Promise<{ token: string; fileName: string; previewDataUrl: string } | null> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar imagen de vista previa',
    properties: ['openFile'],
    filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
  })
  if (result.canceled || !result.filePaths[0]) return null
  return registerPreviewSelection(result.filePaths[0])
}

export async function chooseAssetPreviewFiles(): Promise<Array<{ token: string; fileName: string; previewDataUrl: string }>> {
  const result = await dialog.showOpenDialog({
    title: 'Seleccionar imágenes del asset o de la base',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
  })
  if (result.canceled || !result.filePaths.length) return []
  return result.filePaths.slice(0, 30).map(registerPreviewSelection)
}

async function consumePreviewSelection(selection: { token: string; fileName: string }): Promise<{ fileName: string; data: Uint8Array; mimeType: string }> {
  const pending = pendingPreviewSelections.get(selection.token)
  pendingPreviewSelections.delete(selection.token)
  if (!pending || Date.now() - pending.createdAt > 10 * 60 * 1000) throw new Error('La selección de imagen expiró. Vuelve a elegirla.')
  const resolved = path.resolve(pending.path)
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error('No se encontró la imagen seleccionada.')
  const extension = path.extname(resolved).toLowerCase()
  const mimeTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }
  if (!mimeTypes[extension]) throw new Error('Formato de imagen no admitido. Utiliza PNG, JPG o WEBP.')
  const stat = fs.statSync(resolved)
  if (stat.size < 1 || stat.size > 20 * 1024 * 1024) throw new Error('La imagen debe pesar menos de 20 MB.')
  const image = nativeImage.createFromPath(resolved)
  if (image.isEmpty()) throw new Error('Electron no pudo leer la imagen seleccionada.')

  // Keep the original file untouched. Store a presentation rendition that keeps
  // the original aspect ratio; PNG/WEBP inputs retain transparency as PNG.
  const thumbnail = image.resize({ width: 1600, height: 1600, quality: 'good' })
  const preserveAlpha = extension === '.png' || extension === '.webp'
  let compressed = preserveAlpha ? thumbnail.toPNG() : thumbnail.toJPEG(88)
  let mimeType = preserveAlpha ? 'image/png' : 'image/jpeg'
  let outputExtension = preserveAlpha ? 'png' : 'jpg'

  if (compressed.byteLength > 8 * 1024 * 1024) {
    const smaller = image.resize({ width: 1100, height: 1100, quality: 'good' })
    compressed = preserveAlpha ? smaller.toPNG() : smaller.toJPEG(84)
  }
  if (compressed.byteLength > 8 * 1024 * 1024) throw new Error('La imagen optimizada supera el límite de 8 MB. Reduce su tamaño e inténtalo de nuevo.')

  const fileName = `${randomUUID()}.${outputExtension}`
  return { fileName, data: new Uint8Array(compressed), mimeType }
}

export async function saveAssetPreview(assetId: number, selection: { token: string; fileName: string }): Promise<void> {
  await ensureLibraryRootAvailable()
  const preview = await consumePreviewSelection(selection)
  setAssetPreview(assetId, `custom/${preview.fileName}`, preview.mimeType, preview.data)
}

export async function saveBasePreview(baseId: number, selection: { token: string; fileName: string }): Promise<void> {
  await ensureLibraryRootAvailable()
  const preview = await consumePreviewSelection(selection)
  dbSetBasePreview(baseId, `custom/${preview.fileName}`, preview.mimeType, preview.data)
}


/** Add an image to the asset's detail gallery without changing its catalog cover. */
export async function saveAssetGalleryImage(assetId: number, selection: { token: string; fileName: string }): Promise<void> {
  await ensureLibraryRootAvailable()
  const image = await consumePreviewSelection(selection)
  dbAddAssetGalleryImage(assetId, `custom/${image.fileName}`, image.mimeType, image.data)
}

/** Add an image to the base's detail gallery without changing its catalog cover. */
export async function saveBaseGalleryImage(baseId: number, selection: { token: string; fileName: string }): Promise<void> {
  await ensureLibraryRootAvailable()
  const image = await consumePreviewSelection(selection)
  dbAddBaseGalleryImage(baseId, `custom/${image.fileName}`, image.mimeType, image.data)
}


/** Creates bounded local data-URL thumbnails for the generic WEB image picker. */
export async function createPublicPageImagePreviews(token: string, imageUrls: string[]): Promise<{ images: Array<{ url: string; dataUrl: string }>; warnings: string[] }> {
  const read = await fetchPublicImagesForPendingPage(token, imageUrls, { maxImages: 20, maxImageBytes: 1_500_000, maxTotalBytes: 12_000_000 })
  const warnings = [...read.warnings]
  const images: Array<{ url: string; dataUrl: string }> = []
  for (const entry of read.images) {
    try {
      const image = nativeImage.createFromBuffer(Buffer.from(entry.base64, 'base64'))
      if (image.isEmpty()) throw new Error('La imagen no se pudo previsualizar.')
      const thumbnail = image.resize({ width: 360, height: 360, quality: 'good' }).toJPEG(78)
      images.push({ url: entry.url, dataUrl: `data:image/jpeg;base64,${thumbnail.toString('base64')}` })
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'No se pudo crear una miniatura.')
    }
  }
  return { images, warnings: [...new Set(warnings)].slice(0, 20) }
}

/** Imports administrator-selected images already extracted from a public WEB preview. */
export async function importPublicPageImages(owner: { kind: 'asset' | 'base'; id: number }, token: string, imageUrls: string[]): Promise<{ imported: number; warnings: string[] }> {
  await ensureLibraryRootAvailable()
  const read = await fetchPublicImagesForPendingPage(token, imageUrls, { maxImages: 20, maxImageBytes: 5_000_000, maxTotalBytes: 25_000_000 })
  const warnings = [...read.warnings]
  let imported = 0
  let coverAssigned = false

  for (const entry of read.images) {
    try {
      const image = nativeImage.createFromBuffer(Buffer.from(entry.base64, 'base64'))
      if (image.isEmpty()) throw new Error('Electron no pudo decodificar esta imagen.')
      const normalized = normalizeBoothImageVariant(image, entry.mimeType, 1600)
      const key = `custom/${randomUUID()}.${normalized.extension}`
      const before = owner.kind === 'asset' ? (getAsset(owner.id)?.galleryKeys.length ?? 0) : (getBase(owner.id)?.galleryKeys.length ?? 0)
      if (owner.kind === 'asset') dbAddAssetGalleryImage(owner.id, key, normalized.mimeType, normalized.data)
      else dbAddBaseGalleryImage(owner.id, key, normalized.mimeType, normalized.data)
      const after = owner.kind === 'asset' ? (getAsset(owner.id)?.galleryKeys.length ?? 0) : (getBase(owner.id)?.galleryKeys.length ?? 0)
      if (after > before) {
        if (!coverAssigned) {
          if (owner.kind === 'asset') setAssetPreview(owner.id, key, normalized.mimeType, normalized.data)
          else dbSetBasePreview(owner.id, key, normalized.mimeType, normalized.data)
          coverAssigned = true
        }
        imported += 1
      }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'No se pudo guardar una imagen de la página.')
    }
  }
  if (imageUrls.length && imported === 0 && read.images.length > 0) warnings.push('Las imágenes seleccionadas ya estaban en la galería o eran visualmente duplicadas.')
  return { imported, warnings: [...new Set(warnings)].slice(0, 20) }
}


const BOOTH_IMAGE_HOST = 'booth.pximg.net'

function normalizeBoothImageVariant(image: NativeImage, mimeType: string, maxDimension: number): { data: Uint8Array; mimeType: string; extension: string } {
  const resized = image.resize({ width: maxDimension, height: maxDimension, quality: 'good' })
  if (mimeType === 'image/jpeg') return { data: new Uint8Array(resized.toJPEG(maxDimension >= 1400 ? 88 : 82)), mimeType: 'image/jpeg', extension: 'jpg' }
  return { data: new Uint8Array(resized.toPNG()), mimeType: 'image/png', extension: 'png' }
}

async function readImageResponseLimited(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.body) throw new Error('El CDN no devolvió contenido de imagen.')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel()
        throw new Error('La imagen supera el límite de 12 MB.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)), totalBytes)
}

async function fetchBoothImage(urlValue: string): Promise<{ image: NativeImage; mimeType: string }> {
  let url: URL
  try { url = new URL(urlValue) } catch { throw new Error('URL de imagen inválida.') }
  if (url.protocol !== 'https:' || (url.port !== '' && url.port !== '443') || !(url.hostname === BOOTH_IMAGE_HOST || url.hostname.endsWith(`.${BOOTH_IMAGE_HOST}`))) {
    throw new Error('Se rechazó una imagen fuera del CDN público de BOOTH.')
  }
  if (!/\/i\/\d+\//.test(url.pathname)) throw new Error('La ruta de imagen no parece pertenecer a un producto de BOOTH.')
  const response = await fetch(url.toString(), { redirect: 'error', signal: AbortSignal.timeout(18_000), headers: { 'User-Agent': 'VRChat-Asset-Library/0.1 (user-initiated BOOTH image import)', 'Accept': 'image/avif,image/webp,image/png,image/jpeg' } })
  if (!response.ok) throw new Error(`El CDN de BOOTH respondió HTTP ${response.status}.`)
  const mimeType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) throw new Error('BOOTH devolvió un formato de imagen no compatible.')
  const contentLength = Number(response.headers.get('content-length') ?? 0)
  if (contentLength > 12 * 1024 * 1024) throw new Error('La imagen supera el límite de 12 MB.')
  const bytes = await readImageResponseLimited(response, 12 * 1024 * 1024)
  if (!bytes.length) throw new Error('La imagen está vacía.')
  const image = nativeImage.createFromBuffer(bytes)
  if (image.isEmpty()) throw new Error('No se pudo decodificar la imagen de BOOTH.')
  return { image, mimeType }
}

/**
 * Imports only public product presentation images from BOOTH. It never fetches
 * the creator's downloadable product archive. Cover and detail-gallery renditions
 * are stored separately so their UI roles remain independent.
 */
export async function importBoothImagesForAsset(assetId: number, imageUrls: string[]): Promise<{ imported: number; warnings: string[] }> {
  return importBoothImages({ kind: 'asset', id: assetId }, imageUrls)
}

export async function importBoothImagesForBase(baseId: number, imageUrls: string[]): Promise<{ imported: number; warnings: string[] }> {
  return importBoothImages({ kind: 'base', id: baseId }, imageUrls)
}

async function importBoothImages(owner: { kind: 'asset' | 'base'; id: number }, imageUrls: string[]): Promise<{ imported: number; warnings: string[] }> {
  await ensureLibraryRootAvailable()
  const unique = Array.from(new Set(imageUrls)).slice(0, 20)
  const warnings: string[] = []
  let imported = 0
  let firstUsable = true

  for (let index = 0; index < unique.length; index += 1) {
    const url = unique[index]
    try {
      // Sequential requests and a small pause avoid stressing the image host.
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, 180))
      const { image, mimeType } = await fetchBoothImage(url)
      const gallery = normalizeBoothImageVariant(image, mimeType, 1600)
      const galleryKey = `custom/${randomUUID()}.${gallery.extension}`
      // Reuse the first downloaded image as the cover and the first gallery reference.
      // The renderer excludes the cover key from the gallery list, so it is displayed once.
      if (firstUsable) {
        if (owner.kind === 'asset') setAssetPreview(owner.id, galleryKey, gallery.mimeType, gallery.data)
        else dbSetBasePreview(owner.id, galleryKey, gallery.mimeType, gallery.data)
        // The first accepted image becomes the cover, so count it once.
        imported += 1
      }
      const beforeCount = owner.kind === 'asset' ? (getAsset(owner.id)?.galleryKeys.length ?? 0) : (getBase(owner.id)?.galleryKeys.length ?? 0)
      if (owner.kind === 'asset') dbAddAssetGalleryImage(owner.id, galleryKey, gallery.mimeType, gallery.data)
      else dbAddBaseGalleryImage(owner.id, galleryKey, gallery.mimeType, gallery.data)
      const afterCount = owner.kind === 'asset' ? (getAsset(owner.id)?.galleryKeys.length ?? 0) : (getBase(owner.id)?.galleryKeys.length ?? 0)
      if (!firstUsable && afterCount > beforeCount) imported += 1
      firstUsable = false
    } catch (error) {
      warnings.push(`${index + 1}. ${error instanceof Error ? error.message : 'No se pudo importar la imagen.'}`)
    }
  }
  return { imported, warnings }
}

export async function openDownloadDestination(destination: string): Promise<void> {
  const root = path.resolve(currentDownloadRoot())
  const target = path.resolve(destination)
  const relative = path.relative(root, target)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('La carpeta solicitada está fuera del destino de descargas configurado.')
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) throw new Error('La carpeta de instalación ya no existe.')
  const { shell } = await import('electron')
  const error = await shell.openPath(target)
  if (error) throw new Error(error)
}
