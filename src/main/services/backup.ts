import { app, dialog, ipcMain } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { getBackupPaths } from '../database/database'

const copyDir = (from: string, to: string): void => { if (from && fs.existsSync(from)) fs.cpSync(from, to, { recursive: true }) }
const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-')

export function registerBackupHandlers(assertCanRestore: () => void): void {
  ipcMain.handle('backup:export', async () => {
    const picked = await dialog.showOpenDialog({ title: 'Guardar respaldo en…', properties: ['openDirectory', 'createDirectory'] })
    if (picked.canceled) return null
    const { database, previews } = getBackupPaths()
    const target = path.join(picked.filePaths[0], `Respaldo-VRChat-${stamp()}`)
    fs.mkdirSync(target, { recursive: true })
    fs.copyFileSync(database, path.join(target, 'library.sqlite'))
    copyDir(previews, path.join(target, 'asset-previews'))
    copyDir(path.join(app.getPath('userData'), 'theme-backgrounds'), path.join(target, 'theme-backgrounds'))
    return target
  })

  ipcMain.handle('backup:restore', async () => {
    assertCanRestore()
    const picked = await dialog.showOpenDialog({ title: 'Elige la carpeta del respaldo', properties: ['openDirectory'] })
    if (picked.canceled) return null
    const source = picked.filePaths[0]
    const file = path.join(source, 'library.sqlite')
    if (!fs.existsSync(file) || fs.readFileSync(file).subarray(0, 15).toString() !== 'SQLite format 3') throw new Error('Esa carpeta no contiene un respaldo válido.')
    const answer = await dialog.showMessageBox({ type: 'warning', buttons: ['Cancelar', 'Restaurar y reiniciar'], defaultId: 0, cancelId: 0, message: 'Tu biblioteca actual se reemplazará por la del respaldo.', detail: 'Antes se guarda una copia de la actual.' })
    if (answer.response !== 1) return null
    const { database, previews } = getBackupPaths()
    fs.copyFileSync(database, `${database}.antes-de-restaurar-${stamp()}`)
    copyDir(path.join(source, 'asset-previews'), previews)
    copyDir(path.join(source, 'asset-previews'), path.join(app.getPath('userData'), 'asset-previews'))
    copyDir(path.join(source, 'theme-backgrounds'), path.join(app.getPath('userData'), 'theme-backgrounds'))
    fs.copyFileSync(file, database)
    app.relaunch()
    app.exit(0)
    return source
  })
}
