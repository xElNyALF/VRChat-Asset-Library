import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { app, type BrowserWindow } from 'electron'
import type { DownloadProgress } from '../../shared/types'
import { getGoogleDriveFileId } from '../../shared/google-drive'
import { getAsset, getBase, createDownload, updateDownload, listDownloads } from '../database/database'
import { ensureLibraryRootAvailable, currentDownloadRoot, storeLocalFile, storeLocalFileForBase } from './storage'

const activeDownloads = new Map<number, AbortController>()
const execFileAsync = promisify(execFile)

function isHtmlResponse(response: Response): boolean {
  return (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')
}

async function fetchGoogleDriveDownload(fileId: string, signal: AbortSignal): Promise<Response> {
  const firstUrl = new URL('https://drive.usercontent.google.com/download')
  firstUrl.searchParams.set('id', fileId)
  firstUrl.searchParams.set('export', 'download')
  firstUrl.searchParams.set('confirm', 't')
  let response = await fetch(firstUrl, { signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 VRChat-Asset-Library/0.1' } })
  if (!response.ok) throw new Error(`Google Drive respondió HTTP ${response.status}. Comprueba que el archivo esté compartido con acceso de lector.`)
  if (!isHtmlResponse(response)) return response

  // Large public Drive files may show a virus-scan confirmation form. Follow its
  // hidden fields and cookies instead of saving the HTML warning as an asset.
  const html = await response.text()
  const formMatch = html.match(/<form[^>]+action=[\"']([^\"']+)[\"'][^>]*>([\s\S]*?)<\/form>/i)
  if (formMatch) {
    const action = new URL(formMatch[1].replace(/&amp;/g, '&'), response.url || firstUrl.toString())
    const fields = formMatch[2]
    for (const match of fields.matchAll(/<input[^>]+name=[\"']([^\"']+)[\"'][^>]*value=[\"']([^\"']*)[\"'][^>]*>/gi)) {
      action.searchParams.set(match[1], match[2].replace(/&amp;/g, '&'))
    }
    action.searchParams.set('id', fileId)
    action.searchParams.set('export', 'download')
    const cookies = response.headers.get('set-cookie')?.split(/, (?=[^;,]+=)/).map((part) => part.split(';')[0]).join('; ')
    response = await fetch(action, { signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 VRChat-Asset-Library/0.1', ...(cookies ? { Cookie: cookies } : {}) } })
    if (!response.ok) throw new Error(`Google Drive no pudo entregar el archivo (HTTP ${response.status}).`)
    if (!isHtmlResponse(response)) return response
  }
  throw new Error('Google Drive no entregó el archivo. Verifica que el enlace permita acceso a cualquier persona con el enlace y que sea un archivo, no una carpeta.')
}

export function getActiveDownloadCount(): number {
  return activeDownloads.size
}

type DownloadTarget =
  | { assetId: number; baseId: null; name: string; url: string; isDemo: boolean }
  | { assetId: null; baseId: number; name: string; url: string; isDemo: boolean }

function safeName(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 110) || 'asset-download'
}

function fileNameFromUrl(url: string, assetName: string): string {
  try {
    const last = path.posix.basename(new URL(url).pathname)
    if (last && last.includes('.')) return safeName(decodeURIComponent(last))
  } catch { /* URL se valida antes */ }
  return `${safeName(assetName)}.download`
}

async function fetchHttpsDownload(url: string, signal: AbortSignal): Promise<Response> {
  let current = new URL(url)
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    if (current.protocol !== 'https:') throw new Error('La descarga intentó salir de HTTPS y fue bloqueada.')
    const response = await fetch(current, {
      signal,
      redirect: 'manual',
      headers: { 'User-Agent': 'VRChat-Asset-Library/0.1' }
    })
    if (![301, 302, 303, 307, 308].includes(response.status)) return response
    const location = response.headers.get('location')
    if (!location) throw new Error('El servidor devolvió una redirección sin destino.')
    current = new URL(location, current)
  }
  throw new Error('La descarga superó el límite de cinco redirecciones.')
}

function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null
  const utf8 = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plain = header.match(/filename=\"?([^\";]+)\"?/i)?.[1]
  let candidate = plain
  if (utf8) { try { candidate = decodeURIComponent(utf8) } catch { candidate = plain } }
  return candidate ? safeName(candidate) : null
}

function uniqueInstallFolder(root: string, name: string): string {
  const base = safeName(name)
  let candidate = path.join(root, base)
  let suffix = 2
  while (fs.existsSync(candidate)) {
    candidate = path.join(root, `${base} (${suffix})`)
    suffix += 1
  }
  fs.mkdirSync(candidate, { recursive: true })
  return candidate
}

function powershellLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

async function extractZip(archivePath: string, destination: string): Promise<void> {
  if (process.platform === 'win32') {
    const command = `Expand-Archive -LiteralPath ${powershellLiteral(archivePath)} -DestinationPath ${powershellLiteral(destination)} -Force`
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
  } else {
    await execFileAsync('unzip', ['-q', archivePath, '-d', destination], { maxBuffer: 16 * 1024 * 1024 })
  }
}

function findPrimaryExtractedFile(root: string): string | null {
  const preferred = ['.fbx', '.vrm', '.blend', '.glb', '.gltf', '.obj', '.pmx', '.unitypackage', '.vrca']
  const found: Array<{ path: string; size: number; rank: number }> = []
  const visit = (directory: string, depth: number) => {
    if (depth > 8 || found.length > 5000) return
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) visit(fullPath, depth + 1)
      else if (entry.isFile()) {
        const extension = path.extname(entry.name).toLowerCase()
        const rank = preferred.indexOf(extension)
        found.push({ path: fullPath, size: fs.statSync(fullPath).size, rank: rank < 0 ? preferred.length : rank })
      }
    }
  }
  visit(root, 0)
  found.sort((a, b) => a.rank - b.rank || b.size - a.size)
  return found[0]?.path ?? null
}

async function isZipFile(filePath: string): Promise<boolean> {
  const handle = await fs.promises.open(filePath, 'r')
  try {
    const header = Buffer.alloc(4)
    const { bytesRead } = await handle.read(header, 0, 4, 0)
    return bytesRead >= 4 && header[0] === 0x50 && header[1] === 0x4b && [0x03, 0x05, 0x07].includes(header[2])
  } finally {
    await handle.close()
  }
}

type InstallManifest = {
  version: 1 | 2
  downloadId: number
  destination: string
  primaryRelativePath: string
  primarySize: number
  requiredTopLevelEntries: string[]
  // Version 2 tracks nested paths too, so deleting a texture or other file
  // inside the extracted folder is detected, not just deleting the main model.
  requiredFiles?: Array<{ relativePath: string; size: number }>
  requiredDirectories?: string[]
  inventoryComplete?: boolean
  createdAt: string
}

const MAX_TRACKED_INSTALL_FILES = 20000

function installManifestPath(downloadId: number): string {
  return path.join(app.getPath('userData'), 'install-manifests', `${downloadId}.json`)
}

function collectInstallInventory(root: string): { files: Array<{ relativePath: string; size: number }>; directories: string[]; complete: boolean } {
  const files: Array<{ relativePath: string; size: number }> = []
  const directories: string[] = []
  const pending: Array<{ absolutePath: string; relativePath: string }> = [{ absolutePath: root, relativePath: '' }]
  while (pending.length) {
    const current = pending.pop()!
    for (const entry of fs.readdirSync(current.absolutePath, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue
      const absolutePath = path.join(current.absolutePath, entry.name)
      const relativePath = current.relativePath ? path.join(current.relativePath, entry.name) : entry.name
      if (entry.isDirectory()) {
        directories.push(relativePath)
        pending.push({ absolutePath, relativePath })
      } else if (entry.isFile()) {
        const stat = fs.statSync(absolutePath)
        files.push({ relativePath, size: stat.size })
        if (files.length > MAX_TRACKED_INSTALL_FILES) {
          return { files: [], directories: [], complete: false }
        }
      }
    }
  }
  return { files, directories, complete: true }
}

function safeManifestRelativePath(root: string, relativePath: string): string | null {
  if (!relativePath || path.isAbsolute(relativePath)) return null
  const absolutePath = path.resolve(root, relativePath)
  const relative = path.relative(root, absolutePath)
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null
  return absolutePath
}

function writeInstallManifest(downloadId: number, destination: string, primaryFile: string): void {
  const root = path.resolve(destination)
  const relative = path.relative(root, path.resolve(primaryFile))
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('No se pudo validar la ruta del archivo principal de la instalación.')
  }
  const primaryStat = fs.statSync(primaryFile)
  if (!primaryStat.isFile() || primaryStat.size <= 0) {
    throw new Error('El archivo principal de la instalación no existe o está vacío.')
  }
  const entries = fs.readdirSync(destination, { withFileTypes: true })
    .filter((entry) => !entry.isSymbolicLink())
    .map((entry) => entry.name)
  const inventory = collectInstallInventory(root)
  const manifest: InstallManifest = {
    version: 2,
    downloadId,
    destination: root,
    primaryRelativePath: relative,
    primarySize: primaryStat.size,
    requiredTopLevelEntries: entries,
    requiredFiles: inventory.files,
    requiredDirectories: inventory.directories,
    inventoryComplete: inventory.complete,
    createdAt: new Date().toISOString()
  }
  const manifestPath = installManifestPath(downloadId)
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
  const temporaryManifest = `${manifestPath}.${randomUUID()}.tmp`
  fs.writeFileSync(temporaryManifest, JSON.stringify(manifest, null, 2), 'utf8')
  fs.renameSync(temporaryManifest, manifestPath)
}

export function isDownloadInstallationAvailable(downloadId: number, destination: string): boolean | null {
  const manifestPath = installManifestPath(downloadId)
  if (!fs.existsSync(manifestPath)) return null
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as InstallManifest
    const root = path.resolve(destination)
    const samePath = process.platform === 'win32'
      ? path.resolve(manifest.destination).toLowerCase() === root.toLowerCase()
      : path.resolve(manifest.destination) === root
    if (![1, 2].includes(manifest.version) || manifest.downloadId !== downloadId || !samePath) return false
    const rootStat = fs.statSync(root)
    if (!rootStat.isDirectory()) return false
    for (const entry of manifest.requiredTopLevelEntries ?? []) {
      if (!entry || path.basename(entry) !== entry) return false
      fs.accessSync(path.join(root, entry), fs.constants.F_OK)
    }
    if (manifest.version >= 2 && manifest.inventoryComplete) {
      for (const entry of manifest.requiredDirectories ?? []) {
        const directoryPath = safeManifestRelativePath(root, entry)
        if (!directoryPath || !fs.statSync(directoryPath).isDirectory()) return false
      }
      for (const entry of manifest.requiredFiles ?? []) {
        const filePath = safeManifestRelativePath(root, entry.relativePath)
        if (!filePath) return false
        const stat = fs.statSync(filePath)
        if (!stat.isFile() || stat.size !== entry.size) return false
      }
    }
    const primaryPath = safeManifestRelativePath(root, manifest.primaryRelativePath)
    if (!primaryPath) return false
    const primaryStat = fs.statSync(primaryPath)
    return primaryStat.isFile() && primaryStat.size > 0
  } catch {
    return false
  }
}

/**
 * Adds a manifest to Update 14–19 installations the first time they are checked.
 * That upgrades their detection from "folder contains any file" to checking the
 * actual extracted contents and the main file selected from the archive.
 */
export function checkDownloadInstallation(downloadId: number, destination: string): boolean {
  const existing = isDownloadInstallationAvailable(downloadId, destination)
  if (existing !== null) return existing
  try {
    const root = path.resolve(destination)
    const stat = fs.statSync(root)
    if (!stat.isDirectory()) return stat.isFile() && stat.size > 0
    const primary = findPrimaryExtractedFile(root)
    if (!primary) return false
    writeInstallManifest(downloadId, root, primary)
    return isDownloadInstallationAvailable(downloadId, root) === true
  } catch {
    return false
  }
}

function emit(window: BrowserWindow | null, payload: DownloadProgress): void {
  if (window && !window.isDestroyed()) window.webContents.send('download:progress', payload)
}

export function listDownloadHistory() {
  return listDownloads()
}

export async function startAssetDownload(assetId: number, window: BrowserWindow | null): Promise<number> {
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se encontró el asset.')
  return startDownloadForTarget({ assetId, baseId: null, name: asset.name, url: asset.downloadUrl ?? '', isDemo: asset.isDemo }, window)
}

export async function startBaseDownload(baseId: number, window: BrowserWindow | null): Promise<number> {
  const base = getBase(baseId)
  if (!base) throw new Error('No se encontró la base.')
  return startDownloadForTarget({ assetId: null, baseId, name: base.name, url: base.downloadUrl ?? '', isDemo: base.isDemo }, window)
}

async function startDownloadForTarget(target: DownloadTarget, window: BrowserWindow | null): Promise<number> {
  if (target.isDemo) throw new Error('Este registro es un ejemplo. Edita el elemento y configura un enlace directo real para descargar.')
  if (!target.url.trim()) throw new Error('Este elemento no tiene un enlace directo de descarga. Abre su página original o importa el archivo manualmente.')
  const downloadUrl = new URL(target.url)
  if (downloadUrl.protocol !== 'https:') throw new Error('Por seguridad, las descargas directas deben utilizar HTTPS.')
  const root = await ensureLibraryRootAvailable()
  const fileName = fileNameFromUrl(target.url, target.name)
  const incoming = path.join(root, '.incoming')
  fs.mkdirSync(incoming, { recursive: true })
  const temporaryPath = path.join(incoming, `${randomUUID()}.part`)
  const downloadId = createDownload({ assetId: target.assetId, baseId: target.baseId, assetName: target.name, fileName, destination: temporaryPath })
  const controller = new AbortController()
  activeDownloads.set(downloadId, controller)
  const googleDriveFileId = getGoogleDriveFileId(target.url)
  void runDownload({ downloadId, target, fileName, url: downloadUrl.toString(), googleDriveFileId, temporaryPath, controller, window })
  return downloadId
}

async function runDownload(input: {
  downloadId: number
  target: DownloadTarget
  fileName: string
  url: string
  googleDriveFileId: string | null
  temporaryPath: string
  controller: AbortController
  window: BrowserWindow | null
}): Promise<void> {
  const { downloadId, target, fileName, url, googleDriveFileId, temporaryPath, controller, window } = input
  const { assetId, baseId, name: assetName } = target
  let finalFileName = fileName
  let receivedBytes = 0
  let totalBytes: number | null = null
  let speedBytesPerSecond = 0
  let lastSpeedAt = Date.now()
  let lastSpeedBytes = 0
  let installFolder = ''
  let installPrimaryPath = ''
  let archivePath = temporaryPath
  try {
    updateDownload(downloadId, { status: 'downloading', progress: 0, receivedBytes: 0, error: null })
    const response = googleDriveFileId
      ? await fetchGoogleDriveDownload(googleDriveFileId, controller.signal)
      : await fetchHttpsDownload(url, controller.signal)
    if (!response.ok) throw new Error(`El servidor respondió HTTP ${response.status}.`)
    finalFileName = fileNameFromDisposition(response.headers.get('content-disposition')) ?? (googleDriveFileId ? `${safeName(assetName)}.download` : fileName)
    updateDownload(downloadId, { fileName: finalFileName })
    if (!response.body) throw new Error('El servidor no proporcionó un archivo descargable.')
    const totalBytesHeader = response.headers.get('content-length')
    totalBytes = totalBytesHeader ? Number(totalBytesHeader) : null
    if (totalBytes !== null && (!Number.isFinite(totalBytes) || totalBytes < 0)) throw new Error('El tamaño indicado por el servidor no es válido.')
    updateDownload(downloadId, { totalBytes })
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        receivedBytes += chunk.length
        const now = Date.now()
        if (now - lastSpeedAt >= 500) {
          speedBytesPerSecond = Math.max(0, ((receivedBytes - lastSpeedBytes) * 1000) / (now - lastSpeedAt))
          lastSpeedAt = now
          lastSpeedBytes = receivedBytes
        }
        const progress = totalBytes && totalBytes > 0 ? Math.max(1, Math.min(99, (receivedBytes / totalBytes) * 100)) : Math.min(95, Math.max(1, (receivedBytes / (receivedBytes + 16 * 1024 * 1024)) * 95))
        updateDownload(downloadId, { receivedBytes, progress })
        emit(window, { downloadId, assetId, baseId, assetName, fileName: finalFileName, receivedBytes, totalBytes, progress, speedBytesPerSecond, phase: 'downloading', status: 'downloading' })
        callback(null, chunk)
      }
    })
    await pipeline(Readable.fromWeb(response.body as never), meter, createWriteStream(temporaryPath, { flags: 'wx' }), { signal: controller.signal })
    if (controller.signal.aborted) throw new Error('Descarga cancelada.')
    speedBytesPerSecond = 0
    const downloadRoot = currentDownloadRoot()
    installFolder = uniqueInstallFolder(downloadRoot, assetName)
    const zipFile = await isZipFile(temporaryPath)
    let fileToRegister = ''
    let registeredFileName = ''
    if (zipFile) {
      // PowerShell Expand-Archive validates the filename extension, not only the ZIP signature.
      // Promote the completed .part download to a .zip file before extraction.
      archivePath = temporaryPath.replace(/\.part$/i, '.zip')
      await fs.promises.rename(temporaryPath, archivePath)
      updateDownload(downloadId, { status: 'extracting', progress: 100, receivedBytes, totalBytes: totalBytes ?? receivedBytes })
      emit(window, { downloadId, assetId, baseId, assetName, fileName: finalFileName, receivedBytes, totalBytes: totalBytes ?? receivedBytes, progress: 100, speedBytesPerSecond: 0, phase: 'extracting', status: 'extracting' })
      await extractZip(archivePath, installFolder)
      // Many asset archives contain one wrapper folder at their root. Promote
      // that folder to VRChatDownloads directly, rather than leaving an
      // unnecessary AssetName/FolderName nesting level.
      const extractedEntries = await fs.promises.readdir(installFolder, { withFileTypes: true })
      if (extractedEntries.length === 1 && extractedEntries[0].isDirectory() && !extractedEntries[0].isSymbolicLink()) {
        const wrapperFolder = path.join(installFolder, extractedEntries[0].name)
        const promotedFolder = uniqueInstallFolder(downloadRoot, extractedEntries[0].name)
        // uniqueInstallFolder creates an empty destination; remove it before
        // renaming the actual extracted directory into its final location.
        await fs.promises.rmdir(promotedFolder)
        await fs.promises.rename(wrapperFolder, promotedFolder)
        await fs.promises.rmdir(installFolder)
        installFolder = promotedFolder
      }
      const primary = findPrimaryExtractedFile(installFolder)
      if (!primary) throw new Error('El ZIP se extrajo, pero no contiene archivos. Se conservó el ZIP en la carpeta de instalación para que puedas revisarlo.')
      installPrimaryPath = primary
      // Keep the complete extracted directory untouched. The catalogue's stored
      // original is the downloaded archive, not one arbitrarily selected model file.
      fileToRegister = archivePath
      registeredFileName = finalFileName.toLowerCase().endsWith('.zip') ? finalFileName : `${safeName(assetName)}.zip`
    } else {
      const destinationFileName = safeName(finalFileName || `${safeName(assetName)}.download`)
      fileToRegister = path.join(installFolder, destinationFileName)
      await fs.promises.copyFile(temporaryPath, fileToRegister)
      installPrimaryPath = fileToRegister
      registeredFileName = path.basename(fileToRegister)
    }

    // Register a copy in the managed library while preserving the user's
    // installation folder (including every extracted file and subfolder).
    if (target.assetId !== null) {
      await storeLocalFile(target.assetId, fileToRegister, registeredFileName)
    } else {
      await storeLocalFileForBase(target.baseId, fileToRegister, registeredFileName)
    }
    // Keep a tiny manifest outside the user's download folder. It lets the app
    // distinguish a real installation from an archive that merely remains in
    // the managed library, and detect removal of the main model file/folder.
    writeInstallManifest(downloadId, installFolder, installPrimaryPath)
    fs.rmSync(temporaryPath, { force: true })
    if (archivePath !== temporaryPath) fs.rmSync(archivePath, { force: true })
    updateDownload(downloadId, { fileName: registeredFileName || path.basename(fileToRegister), status: 'completed', progress: 100, receivedBytes, totalBytes: totalBytes ?? receivedBytes, destination: installFolder, error: null })
    emit(window, { downloadId, assetId, baseId, assetName, fileName: registeredFileName || path.basename(fileToRegister), receivedBytes, totalBytes: totalBytes ?? receivedBytes, progress: 100, speedBytesPerSecond: 0, phase: 'completed', status: 'completed' })
  } catch (error) {
    const cancelled = controller.signal.aborted
    const message = cancelled ? 'Descarga cancelada.' : error instanceof Error ? error.message : 'Error desconocido durante la descarga.'
    // Keep a downloaded archive if extraction failed so the user does not lose it.
    const recoverableArchive = fs.existsSync(archivePath) ? archivePath : temporaryPath
    if (fs.existsSync(recoverableArchive)) {
      if (!cancelled && installFolder && fs.existsSync(installFolder)) {
        const suggestedName = finalFileName.toLowerCase().endsWith('.zip') ? finalFileName : `${safeName(finalFileName || assetName)}.zip`
        const rescuePath = path.join(installFolder, safeName(suggestedName))
        try { await fs.promises.rename(recoverableArchive, rescuePath) } catch { /* retain the temp file for diagnosis */ }
      } else {
        fs.rmSync(recoverableArchive, { force: true })
      }
    }
    updateDownload(downloadId, { status: cancelled ? 'cancelled' : 'error', error: message, ...(installFolder ? { destination: installFolder } : {}) })
    emit(window, { downloadId, assetId, baseId, assetName, fileName: finalFileName, receivedBytes, totalBytes, progress: totalBytes && totalBytes > 0 ? Math.min(99, (receivedBytes / totalBytes) * 100) : 0, speedBytesPerSecond: 0, phase: 'downloading', status: cancelled ? 'cancelled' : 'error', error: message })
  } finally {
    activeDownloads.delete(downloadId)
  }
}

export async function cancelAssetDownload(downloadId: number): Promise<void> {
  const controller = activeDownloads.get(downloadId)
  if (!controller) return
  controller.abort()
}
