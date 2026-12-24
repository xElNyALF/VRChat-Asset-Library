import { app, BrowserWindow, shell, protocol, net, screen } from 'electron'
import path from 'node:path'
import fs from 'node:fs/promises'
import { initializeDatabase, closeDatabase } from './database/database'
import { registerIpcHandlers } from './ipc/register'
import { getAssetPreview } from './database/database'
import { getStorageStatus } from './services/storage'
import { startAutoUpdates, stopAutoUpdates } from './services/auto-updates'

const currentDir = import.meta.dirname

protocol.registerSchemesAsPrivileged([{ scheme: 'asset-preview', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }, { scheme: 'theme-background', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }, { scheme: 'booth-image', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }])
let mainWindow: BrowserWindow | null = null
let storageMonitor: NodeJS.Timeout | null = null
let storagePollInProgress = false
let lastStorageSignature = ''

type CachedBoothImage = { bytes: Uint8Array; contentType: string; expiresAt: number }
const boothImageCache = new Map<string, CachedBoothImage>()
const boothImageRequests = new Map<string, Promise<CachedBoothImage>>()
const BOOTH_IMAGE_CACHE_TTL = 10 * 60_000
const BOOTH_IMAGE_MAX_BYTES = 8 * 1024 * 1024
const BOOTH_IMAGE_CACHE_MAX_BYTES = 64 * 1024 * 1024
const BOOTH_IMAGE_CONCURRENCY = 3
const BOOTH_IMAGE_START_INTERVAL_MS = 180
let boothImageCacheBytes = 0
let boothImageActive = 0
let boothImageNextStartAt = 0
const boothImageQueue: Array<() => void> = []

function removeCachedBoothImage(key: string): void {
  const entry = boothImageCache.get(key)
  if (!entry) return
  boothImageCacheBytes = Math.max(0, boothImageCacheBytes - entry.bytes.byteLength)
  boothImageCache.delete(key)
}

function validBoothImagePath(pathname: string): boolean {
  // BOOTH product images use /<shop-uuid>/i/<item-id>/<image-uuid>[_base_resized].jpg.
  // A resized/cropped variant may add /c/<preset>/ before the shop UUID.
  return /^\/(?:c\/[a-z0-9_-]+\/)?[a-f0-9-]{36}\/i\/\d+\/[a-f0-9-]{36}(?:_[a-z0-9_-]+)?\.(?:jpe?g|png|webp|avif)$/i.test(pathname)
}

function boothImageResponse(entry: CachedBoothImage): Response {
  const body = new Uint8Array(entry.bytes.byteLength)
  body.set(entry.bytes)
  return new Response(body, {
    headers: {
      'Content-Type': entry.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'private, max-age=600'
    }
  })
}

function runBoothImageTask<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      boothImageActive += 1
      void task().then(resolve, reject).finally(() => {
        boothImageActive = Math.max(0, boothImageActive - 1)
        const next = boothImageQueue.shift()
        if (next) next()
      })
    }
    if (boothImageActive < BOOTH_IMAGE_CONCURRENCY) start()
    else boothImageQueue.push(start)
  })
}

async function waitForBoothImageRequestSlot(): Promise<void> {
  const now = Date.now()
  const waitMs = Math.max(0, boothImageNextStartAt - now)
  boothImageNextStartAt = Math.max(now, boothImageNextStartAt) + BOOTH_IMAGE_START_INTERVAL_MS
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs))
}

function isAllowedBoothImageType(contentType: string): boolean {
  return ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'].includes(contentType)
}

function boothImageReferer(pathname: string): string {
  const match = pathname.match(/\/i\/(\d+)\//i)
  return match ? `https://booth.pm/en/items/${match[1]}` : 'https://booth.pm/en/'
}

async function requestBoothImage(pathname: string): Promise<CachedBoothImage> {
  return runBoothImageTask(async () => {
    const originalUrl = new URL(pathname, 'https://booth.pximg.net')
    const itemId = originalUrl.pathname.match(/\/i\/(\d+)\//i)?.[1]
    if (!itemId) throw new Error('La URL de portada no contiene un identificador de publicación válido.')
    let lastError: Error | null = null

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await waitForBoothImageRequestSlot()
      try {
        let requestUrl = originalUrl
        let response: Response | null = null
        // Some CDN variants redirect to their canonical image URL. Follow only
        // HTTPS redirects that remain on BOOTH's image CDN and keep the same item ID.
        for (let redirect = 0; redirect <= 3; redirect += 1) {
          if (requestUrl.protocol !== 'https:' || requestUrl.hostname.toLowerCase() !== 'booth.pximg.net' || !validBoothImagePath(requestUrl.pathname)) {
            throw new Error('BOOTH intentó enviar la portada a una dirección no permitida.')
          }
          response = await net.fetch(requestUrl.toString(), {
            headers: {
              'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
            },
            referrer: boothImageReferer(originalUrl.pathname),
            referrerPolicy: 'unsafe-url',
            redirect: 'manual',
            signal: AbortSignal.timeout(18_000)
          })

          if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('location')
            if (!location || redirect === 3) throw new Error('BOOTH redirigió la portada demasiadas veces.')
            const nextUrl = new URL(location, requestUrl)
            const nextItemId = nextUrl.pathname.match(/\/i\/(\d+)\//i)?.[1]
            if (nextUrl.protocol !== 'https:' || nextUrl.hostname.toLowerCase() !== 'booth.pximg.net' || nextItemId !== itemId) {
              throw new Error('BOOTH redirigió la portada fuera de su CDN o a otro producto.')
            }
            requestUrl = nextUrl
            continue
          }
          break
        }

        if (!response) throw new Error('BOOTH no devolvió una respuesta para la portada.')
        if ([429, 500, 502, 503, 504].includes(response.status)) {
          throw new Error(`BOOTH limitó temporalmente la imagen (HTTP ${response.status}).`)
        }
        if (!response.ok) throw new Error(`BOOTH image server returned HTTP ${response.status}.`)

        const declaredType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
        const declaredLength = Number(response.headers.get('content-length') || 0)
        if (declaredLength > BOOTH_IMAGE_MAX_BYTES) throw new Error('La portada de BOOTH supera el límite de 8 MB.')
        const arrayBuffer = await response.arrayBuffer()
        if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > BOOTH_IMAGE_MAX_BYTES) throw new Error('La portada de BOOTH está vacía o supera el límite de 8 MB.')

        const bytes = new Uint8Array(arrayBuffer)
        const sniffedType = detectBoothImageType(bytes)
        const contentType = isAllowedBoothImageType(declaredType) ? declaredType : sniffedType
        if (!contentType || !isAllowedBoothImageType(contentType)) {
          throw new Error(`BOOTH devolvió un formato de imagen no compatible (${declaredType || 'desconocido'}).`)
        }

        const entry: CachedBoothImage = {
          bytes,
          contentType: contentType === 'image/jpg' || contentType === 'image/pjpeg' ? 'image/jpeg' : contentType,
          expiresAt: Date.now() + BOOTH_IMAGE_CACHE_TTL
        }
        boothImageCache.set(pathname, entry)
        boothImageCacheBytes += entry.bytes.byteLength
        while (boothImageCache.size > 100 || boothImageCacheBytes > BOOTH_IMAGE_CACHE_MAX_BYTES) {
          const oldestKey = boothImageCache.keys().next().value as string | undefined
          if (!oldestKey) break
          removeCachedBoothImage(oldestKey)
        }
        return entry
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))
        const retryable = /HTTP 429|HTTP 5\d\d|timed? ?out|net::ERR_|ERR_|network|failed to fetch/i.test(lastError.message)
        if (!retryable || attempt === 2) break
        await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 450 : 1_100))
      }
    }
    throw lastError ?? new Error('No se pudo descargar la portada de BOOTH.')
  })
}

function detectBoothImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp'
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp' && /avif|avis/.test(String.fromCharCode(...bytes.slice(8, 16)))) return 'image/avif'
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(String.fromCharCode(...bytes.slice(0, 6)))) return 'image/gif'
  return null
}
async function loadBoothImage(pathname: string): Promise<CachedBoothImage> {
  const cached = boothImageCache.get(pathname)
  if (cached && cached.expiresAt > Date.now()) return cached
  if (cached) removeCachedBoothImage(pathname)
  const existing = boothImageRequests.get(pathname)
  if (existing) return existing

  const pending = requestBoothImage(pathname)
  boothImageRequests.set(pathname, pending)
  try { return await pending } finally {
    if (boothImageRequests.get(pathname) === pending) boothImageRequests.delete(pathname)
  }
}


function startStorageMonitor(): void {
  if (storageMonitor) return
  storageMonitor = setInterval(async () => {
    if (storagePollInProgress) return
    storagePollInProgress = true
    try {
      const status = await getStorageStatus()
      const signature = JSON.stringify(status)
      if (signature !== lastStorageSignature) {
        lastStorageSignature = signature
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('storage:changed', status)
      }
    } catch (error) {
      console.warn('No se pudo actualizar el estado de almacenamiento:', error)
    } finally {
      storagePollInProgress = false
    }
  }, 60_000)
  storageMonitor.unref()
}

function createWindow(): void {
  // Size the first window against the usable display area instead of assuming
  // every user has the same monitor resolution or taskbar placement.
  const workArea = screen.getPrimaryDisplay().workAreaSize
  const initialWidth = Math.min(workArea.width, Math.min(1440, Math.max(800, Math.round(workArea.width * 0.9))))
  const initialHeight = Math.min(workArea.height, Math.min(1100, Math.max(560, Math.round(workArea.height * 0.88))))

  mainWindow = new BrowserWindow({
    width: initialWidth,
    height: initialHeight,
    minWidth: Math.min(800, initialWidth),
    minHeight: Math.min(540, initialHeight),
    show: false,
    frame: false,
    backgroundColor: '#090a0c',
    title: 'VRChat Asset Library',
    autoHideMenuBar: true,
    center: true,
    webPreferences: {
      preload: path.join(currentDir, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url)
      if (['https:', 'http:'].includes(parsed.protocol)) void shell.openExternal(parsed.toString())
    } catch { /* navegación externa bloqueada */ }
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = process.env.ELECTRON_RENDERER_URL
    if (currentUrl && url.startsWith(currentUrl)) return
    event.preventDefault()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(path.join(currentDir, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })
}

app.setAppUserModelId('com.vrchatassetlibrary.desktop')

// electron-builder's portable launcher supplies this directory. Keeping userData
// beside the portable executable makes the catalog move with that copy of the app.
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  app.setPath('userData', path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'VRChat Asset Library Data'))
}

app.whenReady().then(async () => {
  protocol.handle('booth-image', async (request) => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'cdn' || !validBoothImagePath(url.pathname)) return new Response('Not found', { status: 404 })
      const image = await loadBoothImage(url.pathname)
      return boothImageResponse(image)
    } catch (error) {
      console.warn('No se pudo cargar una portada de BOOTH:', error instanceof Error ? error.message : error)
      return new Response('Image unavailable', { status: 502, headers: { 'Cache-Control': 'no-store' } })
    }
  })
  protocol.handle('asset-preview', async (request) => {
    try {
      const url = new URL(request.url)
      const fileName = path.basename(decodeURIComponent(url.pathname))
      if (!/^[a-f0-9-]{36}\.(png|jpe?g|webp)$/i.test(fileName)) return new Response('Not found', { status: 404 })
      const preview = getAssetPreview(`custom/${fileName}`)
      if (!preview) return new Response('Not found', { status: 404 })
      const imageBuffer = new ArrayBuffer(preview.data.byteLength)
      new Uint8Array(imageBuffer).set(preview.data)
      return new Response(imageBuffer, { headers: { 'Content-Type': preview.mimeType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
  protocol.handle('theme-background', async (request) => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'image') return new Response('Not found', { status: 404 })
      const fileName = path.basename(decodeURIComponent(url.pathname))
      if (!/^[a-f0-9-]{36}\.jpg$/i.test(fileName)) return new Response('Not found', { status: 404 })
      const filePath = path.join(app.getPath('userData'), 'theme-backgrounds', fileName)
      const data = await fs.readFile(filePath)
      const imageBuffer = new ArrayBuffer(data.byteLength)
      new Uint8Array(imageBuffer).set(data)
      return new Response(imageBuffer, { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
  await initializeDatabase()
  registerIpcHandlers(() => mainWindow)
  createWindow()
  startStorageMonitor()
  startAutoUpdates()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error: unknown) => {
  console.error('No se pudo iniciar VRChat Asset Library:', error)
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  stopAutoUpdates()
  if (storageMonitor) clearInterval(storageMonitor)
  storageMonitor = null
  closeDatabase()
})
