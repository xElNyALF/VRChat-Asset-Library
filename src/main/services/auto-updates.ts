import { app, Notification } from 'electron'
import { createRequire } from 'node:module'

// electron-updater 6.x is CommonJS. Load it through Node's CJS bridge instead
// of a named ESM import, which can fail in packaged Electron main processes.
const require = createRequire(import.meta.url)
const updaterPackage = require('electron-updater') as typeof import('electron-updater')
const { autoUpdater } = updaterPackage

const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const INITIAL_UPDATE_CHECK_DELAY_MS = 15_000

let updateCheckTimer: NodeJS.Timeout | null = null
let initialUpdateCheckTimer: NodeJS.Timeout | null = null
let checking = false

/**
 * Configure automatic updates for the public GitHub Releases feed.
 * Only installed Windows builds (NSIS) are supported. The portable package
 * intentionally skips this service because electron-updater cannot safely
 * replace a portable executable in place.
 */
export function startAutoUpdates(): void {
  if (!app.isPackaged || process.platform !== 'win32' || process.env.PORTABLE_EXECUTABLE_DIR) return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false
  autoUpdater.allowDowngrade = false

  autoUpdater.on('checking-for-update', () => {
    console.info('[updates] Comprobando nuevas versiones…')
  })

  autoUpdater.on('update-available', (info) => {
    console.info(`[updates] Versión ${info.version} disponible. La descarga comenzará automáticamente.`)
  })

  autoUpdater.on('update-not-available', (info) => {
    console.info(`[updates] La aplicación está actualizada (${info.version}).`)
  })

  autoUpdater.on('download-progress', (progress) => {
    console.info(`[updates] Descarga: ${Math.round(progress.percent)}%`)
  })

  autoUpdater.on('update-downloaded', (info) => {
    console.info(`[updates] Versión ${info.version} descargada; se instalará al cerrar la aplicación.`)
    if (!Notification.isSupported()) return

    const notification = new Notification({
      title: 'VRChat Asset Library está actualizado',
      body: `La versión ${info.version} está lista. Se instalará al cerrar la aplicación.`,
      silent: false
    })
    notification.on('click', () => autoUpdater.quitAndInstall(false, true))
    notification.show()
  })

  autoUpdater.on('error', (error) => {
    // A failed update check must never prevent the library from opening.
    console.warn('[updates] No se pudo comprobar o descargar una actualización:', error.message)
  })

  const checkForUpdates = async (): Promise<void> => {
    if (checking || !app.isReady()) return
    checking = true
    try {
      await autoUpdater.checkForUpdates()
    } catch (error) {
      console.warn('[updates] La comprobación automática falló:', error instanceof Error ? error.message : error)
    } finally {
      checking = false
    }
  }

  initialUpdateCheckTimer = setTimeout(() => void checkForUpdates(), INITIAL_UPDATE_CHECK_DELAY_MS)
  initialUpdateCheckTimer.unref()

  updateCheckTimer = setInterval(() => void checkForUpdates(), UPDATE_CHECK_INTERVAL_MS)
  updateCheckTimer.unref()
}

export function stopAutoUpdates(): void {
  if (initialUpdateCheckTimer) clearTimeout(initialUpdateCheckTimer)
  if (updateCheckTimer) clearInterval(updateCheckTimer)
  initialUpdateCheckTimer = null
  updateCheckTimer = null
}
