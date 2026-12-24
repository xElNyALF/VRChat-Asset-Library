import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import { app, nativeImage } from 'electron'
import type { Asset, AssetCategory, AssetInput, AvatarBase, DownloadRecord, StoredFile, DetectedRequirement, AssetRequirement, RequirementKind } from '../../shared/types'
import { normalizeGalleryKeys } from '../../shared/gallery-logic'

let SQL: SqlJsStatic | null = null
let database: Database | null = null
let databasePath = ''
let previewDirectory = ''
let persistenceTimer: ReturnType<typeof setTimeout> | null = null
let persistenceRevision = 0
let persistedRevision = 0
let requirementLookupCache: { candidates: Map<string, Array<{ id: number; name: string }>>; files: Map<number, Array<{ file_name: string; absolute_path: string }>> } = { candidates: new Map(), files: new Map() }

const CATEGORIES: AssetCategory[] = ['Ropa', 'Zapatos', 'Accesorios', 'Cabello', 'Texturas', 'Otros']


function getDb(): Database {
  if (!database) throw new Error('La base de datos todavía no se ha inicializado.')
  return database
}

/**
 * SQL.js keeps the whole catalogue in memory. Exporting and synchronously writing
 * that entire database for every tiny mutation made edits scale with the total
 * number/size of preview images. Coalesce nearby mutations into one atomic write.
 * The in-memory database is immediately current; closeDatabase() flushes pending
 * changes before the app exits.
 */
function persistNow(): void {
  const db = getDb()
  if (persistenceTimer) clearTimeout(persistenceTimer)
  persistenceTimer = null
  const targetRevision = persistenceRevision
  const bytes = db.export()
  const temporary = `${databasePath}.tmp`
  fs.writeFileSync(temporary, Buffer.from(bytes))
  fs.renameSync(temporary, databasePath)
  persistedRevision = targetRevision
}

function persist(): void {
  persistenceRevision += 1
  if (persistenceTimer) clearTimeout(persistenceTimer)
  persistenceTimer = setTimeout(() => {
    try { persistNow() }
    catch (error) { console.error('No se pudo guardar el catálogo en disco:', error) }
  }, 180)
  persistenceTimer.unref?.()
}

function flushPendingPersistence(): void {
  if (persistenceTimer) clearTimeout(persistenceTimer)
  persistenceTimer = null
  if (persistedRevision < persistenceRevision) persistNow()
}

function ensurePreviewDirectory(): void {
  if (!previewDirectory) previewDirectory = path.join(app.getPath('userData'), 'asset-previews')
  fs.mkdirSync(previewDirectory, { recursive: true })
}

function storePreviewBytes(data: Uint8Array, mimeType: string): string {
  ensurePreviewDirectory()
  const extension = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/jpeg' ? 'jpg' : 'png'
  const digest = createHash('sha256').update(Buffer.from(data)).digest('hex')
  const fileName = `${digest}.${extension}`
  const destination = path.join(previewDirectory, fileName)
  if (!fs.existsSync(destination)) {
    const temporary = `${destination}.${process.pid}.tmp`
    fs.writeFileSync(temporary, Buffer.from(data))
    try { fs.renameSync(temporary, destination) }
    catch (error) {
      fs.rmSync(temporary, { force: true })
      if (!fs.existsSync(destination)) throw error
    }
  }
  return fileName
}

function readPreviewBytes(fileName: string): Uint8Array | undefined {
  ensurePreviewDirectory()
  const safeName = path.basename(fileName)
  if (safeName !== fileName || !/^[a-f0-9]{64}\.(?:png|jpe?g|webp)$/i.test(safeName)) return undefined
  const target = path.join(previewDirectory, safeName)
  try { return new Uint8Array(fs.readFileSync(target)) } catch { return undefined }
}

function storePreviewRecord(previewKey: string, mimeType: string, data: Uint8Array): void {
  const fileName = storePreviewBytes(data, mimeType)
  run(`INSERT INTO asset_previews(preview_key, mime_type, data, file_path) VALUES (?, ?, zeroblob(0), ?)
       ON CONFLICT(preview_key) DO UPDATE SET mime_type=excluded.mime_type, data=zeroblob(0), file_path=excluded.file_path`,
  [previewKey, mimeType, fileName])
}

function queryAll<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
  const statement = getDb().prepare(sql)
  try {
    statement.bind(params as never[])
    const rows: T[] = []
    while (statement.step()) rows.push(statement.getAsObject() as T)
    return rows
  } finally {
    statement.free()
  }
}

function queryOne<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): T | undefined {
  return queryAll<T>(sql, params)[0]
}

function run(sql: string, params: unknown[] = []): void {
  getDb().run(sql, params as never[])
}

const imageFingerprintCache = new Map<string, string | null>()

function imagePerceptualHash(data: Uint8Array): string | null {
  try {
    const image = nativeImage.createFromBuffer(Buffer.from(data))
    if (image.isEmpty()) return null
    const bitmap = image.resize({ width: 17, height: 16, quality: 'good' }).toBitmap()
    if (bitmap.length < 17 * 16 * 4) return null
    let bits = ''
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const offsetA = (y * 17 + x) * 4
        const offsetB = (y * 17 + x + 1) * 4
        const luminanceA = bitmap[offsetA + 2] * 0.299 + bitmap[offsetA + 1] * 0.587 + bitmap[offsetA] * 0.114
        const luminanceB = bitmap[offsetB + 2] * 0.299 + bitmap[offsetB + 1] * 0.587 + bitmap[offsetB] * 0.114
        bits += luminanceA > luminanceB ? '1' : '0'
      }
    }
    return bits
  } catch {
    return null
  }
}

function nearDuplicateHash(left: string, right: string): boolean {
  let distance = 0
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    if (left[index] !== right[index]) distance += 1
    if (distance > 8) return false
  }
  return left.length === right.length && distance <= 8
}

function imagePerceptualHashForKey(key: string): string | null {
  if (imageFingerprintCache.has(key)) return imageFingerprintCache.get(key) ?? null
  const preview = getAssetPreview(key)
  const fingerprint = preview?.data ? imagePerceptualHash(preview.data) : null
  imageFingerprintCache.set(key, fingerprint)
  return fingerprint
}

function normalizeStoredGalleryKeys(imageKeys: string[], coverKey: string): string[] {
  const keys = normalizeGalleryKeys(imageKeys, coverKey)
  const fingerprints: string[] = []
  const coverHash = imagePerceptualHashForKey(coverKey)
  if (coverHash) fingerprints.push(coverHash)
  return keys.filter((key) => {
    const fingerprint = imagePerceptualHashForKey(key)
    if (!fingerprint) return true
    if (fingerprints.some((existing) => nearDuplicateHash(existing, fingerprint))) return false
    fingerprints.push(fingerprint)
    return true
  })
}

function getLastInsertId(): number {
  return Number(queryOne<{ id: number }>('SELECT last_insert_rowid() AS id')?.id ?? 0)
}

function initSchema(): void {
  // Old installations may still have unused cloud_key/cloud_status columns in SQLite.
  // They are intentionally left in place for non-destructive backwards compatibility.
  const db = getDb()
  db.run('PRAGMA foreign_keys = ON;')
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS avatar_bases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      source_title TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      short_name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#8b5cf6',
      is_demo INTEGER NOT NULL DEFAULT 0,
      creator TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      source_url TEXT,
      download_url TEXT,
      format TEXT NOT NULL DEFAULT 'Sin especificar',
      price_type TEXT NOT NULL DEFAULT 'Desconocido',
      price_label TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      preview_key TEXT NOT NULL DEFAULT 'placeholder',
      updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS creators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      profile_url TEXT
    );
    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      source_title TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      creator_id INTEGER REFERENCES creators(id) ON DELETE SET NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      description TEXT NOT NULL DEFAULT '',
      source_url TEXT,
      download_url TEXT,
      format TEXT NOT NULL DEFAULT 'Sin especificar',
      price_type TEXT NOT NULL DEFAULT 'Desconocido',
      price_label TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      preview_key TEXT NOT NULL DEFAULT 'placeholder',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS asset_bases (
      asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      base_id INTEGER NOT NULL REFERENCES avatar_bases(id) ON DELETE CASCADE,
      PRIMARY KEY (asset_id, base_id)
    );
    CREATE TABLE IF NOT EXISTS asset_previews (
      preview_key TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      file_path TEXT
    );
    CREATE TABLE IF NOT EXISTS stored_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_name TEXT NOT NULL,
      extension TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL UNIQUE,
      absolute_path TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS asset_files (
      asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      file_id INTEGER NOT NULL REFERENCES stored_files(id) ON DELETE CASCADE,
      PRIMARY KEY (asset_id, file_id)
    );
    CREATE TABLE IF NOT EXISTS base_files (
      base_id INTEGER NOT NULL REFERENCES avatar_bases(id) ON DELETE CASCADE,
      file_id INTEGER NOT NULL REFERENCES stored_files(id) ON DELETE CASCADE,
      PRIMARY KEY (base_id, file_id)
    );
    CREATE TABLE IF NOT EXISTS favorites (
      asset_id INTEGER PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
      base_id INTEGER REFERENCES avatar_bases(id) ON DELETE SET NULL,
      asset_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      status TEXT NOT NULL,
      progress REAL NOT NULL DEFAULT 0,
      received_bytes INTEGER NOT NULL DEFAULT 0,
      total_bytes INTEGER,
      destination TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_assets_name ON assets(name COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category_id);
    CREATE INDEX IF NOT EXISTS idx_downloads_created ON downloads(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_files_hash ON stored_files(sha256);
    CREATE TABLE IF NOT EXISTS asset_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      preview_key TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(asset_id, preview_key)
    );
    CREATE TABLE IF NOT EXISTS base_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      base_id INTEGER NOT NULL REFERENCES avatar_bases(id) ON DELETE CASCADE,
      preview_key TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(base_id, preview_key)
    );

    -- cover crop settings are stored on entity tables (migration v3 adds columns)
    CREATE INDEX IF NOT EXISTS idx_asset_images_asset ON asset_images(asset_id, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_base_images_base ON base_images(base_id, sort_order, id);
  `)
  // Retire old remote-catalog metadata without touching local assets or downloads.
  run("DELETE FROM settings WHERE key IN ('cloudApiUrl', 'cloudAutoBackup', 'sharedCloudInstallationId')")
  run('DROP TABLE IF EXISTS sync_jobs')
  const legacyFileColumns = new Set(queryAll<{ name: string }>('PRAGMA table_info(stored_files)').map((row) => String(row.name)))
  for (const legacyColumn of ['cloud_status', 'cloud_key']) {
    if (!legacyFileColumns.has(legacyColumn)) continue
    try { run(`ALTER TABLE stored_files DROP COLUMN ${legacyColumn}`) }
    catch { /* Older SQLite builds may keep these unused legacy columns; no code reads them. */ }
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 1')) {
    run('INSERT INTO schema_migrations(version) VALUES (1)')
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 2')) {
    const baseCols = new Set(queryAll<{ name: string }>('PRAGMA table_info(avatar_bases)').map((r) => String(r.name)))
    const addBaseCol = (name: string, ddl: string) => { if (!baseCols.has(name)) run(ddl) }
    addBaseCol('creator', "ALTER TABLE avatar_bases ADD COLUMN creator TEXT NOT NULL DEFAULT ''")
    addBaseCol('description', "ALTER TABLE avatar_bases ADD COLUMN description TEXT NOT NULL DEFAULT ''")
    addBaseCol('source_url', 'ALTER TABLE avatar_bases ADD COLUMN source_url TEXT')
    addBaseCol('download_url', 'ALTER TABLE avatar_bases ADD COLUMN download_url TEXT')
    addBaseCol('format', "ALTER TABLE avatar_bases ADD COLUMN format TEXT NOT NULL DEFAULT 'Sin especificar'")
    addBaseCol('price_type', "ALTER TABLE avatar_bases ADD COLUMN price_type TEXT NOT NULL DEFAULT 'Desconocido'")
    addBaseCol('price_label', "ALTER TABLE avatar_bases ADD COLUMN price_label TEXT NOT NULL DEFAULT ''")
    addBaseCol('notes', "ALTER TABLE avatar_bases ADD COLUMN notes TEXT NOT NULL DEFAULT ''")
    addBaseCol('preview_key', "ALTER TABLE avatar_bases ADD COLUMN preview_key TEXT NOT NULL DEFAULT 'placeholder'")
    addBaseCol('updated_at', "ALTER TABLE avatar_bases ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''")
    run("INSERT OR IGNORE INTO asset_images(asset_id, preview_key, sort_order) SELECT id, preview_key, 0 FROM assets WHERE preview_key IS NOT NULL AND preview_key <> ''")
    run("INSERT OR IGNORE INTO base_images(base_id, preview_key, sort_order) SELECT id, preview_key, 0 FROM avatar_bases WHERE preview_key IS NOT NULL AND preview_key <> ''")
    run('INSERT INTO schema_migrations(version) VALUES (2)')
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 3')) {
    const assetCols = new Set(queryAll<{ name: string }>('PRAGMA table_info(assets)').map((r) => String(r.name)))
    const baseCols = new Set(queryAll<{ name: string }>('PRAGMA table_info(avatar_bases)').map((r) => String(r.name)))
    if (!assetCols.has('cover_offset_x')) run("ALTER TABLE assets ADD COLUMN cover_offset_x REAL NOT NULL DEFAULT 0")
    if (!assetCols.has('cover_offset_y')) run("ALTER TABLE assets ADD COLUMN cover_offset_y REAL NOT NULL DEFAULT 0")
    if (!assetCols.has('cover_scale')) run("ALTER TABLE assets ADD COLUMN cover_scale REAL NOT NULL DEFAULT 1")
    if (!baseCols.has('cover_offset_x')) run("ALTER TABLE avatar_bases ADD COLUMN cover_offset_x REAL NOT NULL DEFAULT 0")
    if (!baseCols.has('cover_offset_y')) run("ALTER TABLE avatar_bases ADD COLUMN cover_offset_y REAL NOT NULL DEFAULT 0")
    if (!baseCols.has('cover_scale')) run("ALTER TABLE avatar_bases ADD COLUMN cover_scale REAL NOT NULL DEFAULT 1")
    run('INSERT INTO schema_migrations(version) VALUES (3)')
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 4')) {
    const downloadCols = new Set(queryAll<{ name: string }>('PRAGMA table_info(downloads)').map((r) => String(r.name)))
    if (!downloadCols.has('base_id')) run('ALTER TABLE downloads ADD COLUMN base_id INTEGER REFERENCES avatar_bases(id) ON DELETE SET NULL')
    run('CREATE INDEX IF NOT EXISTS idx_base_files_base ON base_files(base_id, file_id)')
    run('CREATE INDEX IF NOT EXISTS idx_downloads_base ON downloads(base_id, created_at DESC)')
    run('INSERT INTO schema_migrations(version) VALUES (4)')
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 5')) {
    run(`CREATE TABLE IF NOT EXISTS asset_requirements (
      asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      requirement_key TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      is_required INTEGER,
      version TEXT,
      evidence TEXT NOT NULL DEFAULT '',
      confidence TEXT NOT NULL DEFAULT 'medium',
      relation TEXT NOT NULL DEFAULT 'mentioned',
      PRIMARY KEY(asset_id, requirement_key)
    )`)
    run(`CREATE TABLE IF NOT EXISTS base_requirements (
      base_id INTEGER NOT NULL REFERENCES avatar_bases(id) ON DELETE CASCADE,
      requirement_key TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      is_required INTEGER,
      version TEXT,
      evidence TEXT NOT NULL DEFAULT '',
      confidence TEXT NOT NULL DEFAULT 'medium',
      relation TEXT NOT NULL DEFAULT 'mentioned',
      PRIMARY KEY(base_id, requirement_key)
    )`)
    run('CREATE INDEX IF NOT EXISTS idx_asset_requirements_asset ON asset_requirements(asset_id)')
    run('CREATE INDEX IF NOT EXISTS idx_base_requirements_base ON base_requirements(base_id)')
    run('INSERT INTO schema_migrations(version) VALUES (5)')
  }
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 6')) {
    const addColumns = (table: string, additions: Array<{ name: string; ddl: string }>) => {
      const columns = new Set(queryAll<{ name: string }>(`PRAGMA table_info(${table})`).map((row) => String(row.name)))
      for (const column of additions) if (!columns.has(column.name)) run(column.ddl)
    }
    addColumns('avatar_bases', [
      { name: 'source_title', ddl: "ALTER TABLE avatar_bases ADD COLUMN source_title TEXT NOT NULL DEFAULT ''" },
      { name: 'sort_order', ddl: 'ALTER TABLE avatar_bases ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0' }
    ])
    addColumns('assets', [
      { name: 'source_title', ddl: "ALTER TABLE assets ADD COLUMN source_title TEXT NOT NULL DEFAULT ''" },
      { name: 'sort_order', ddl: 'ALTER TABLE assets ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0' }
    ])
    addColumns('asset_requirements', [
      { name: 'relation', ddl: "ALTER TABLE asset_requirements ADD COLUMN relation TEXT NOT NULL DEFAULT 'mentioned'" }
    ])
    addColumns('base_requirements', [
      { name: 'relation', ddl: "ALTER TABLE base_requirements ADD COLUMN relation TEXT NOT NULL DEFAULT 'mentioned'" }
    ])
    // Preserve current ordering for existing libraries before enabling manual drag-and-drop.
    const orderedBases = queryAll<{ id: number }>('SELECT id FROM avatar_bases ORDER BY id')
    orderedBases.forEach((row, index) => run('UPDATE avatar_bases SET sort_order = ? WHERE id = ?', [index, row.id]))
    const orderedAssets = queryAll<{ id: number }>('SELECT id FROM assets ORDER BY created_at, id')
    orderedAssets.forEach((row, index) => run('UPDATE assets SET sort_order = ? WHERE id = ?', [index, row.id]))
    run('CREATE INDEX IF NOT EXISTS idx_assets_sort_order ON assets(sort_order, id)')
    run('CREATE INDEX IF NOT EXISTS idx_bases_sort_order ON avatar_bases(sort_order, id)')
    run('INSERT INTO schema_migrations(version) VALUES (6)')
  }

  // v7: move image bytes out of SQLite. Keeping large previews as BLOBs meant
  // every SQL.js export rewrote every image even when the user only renamed one item.
  const previewColumns = new Set(queryAll<{ name: string }>('PRAGMA table_info(asset_previews)').map((row) => String(row.name)))
  if (!previewColumns.has('file_path')) run('ALTER TABLE asset_previews ADD COLUMN file_path TEXT')
  if (!queryOne<{ version: number }>('SELECT version FROM schema_migrations WHERE version = 7')) {
    run('INSERT INTO schema_migrations(version) VALUES (7)')
  }
  migratePreviewBlobsToFiles()
}

function migratePreviewBlobsToFiles(): void {
  ensurePreviewDirectory()
  const rows = queryAll<{ preview_key: string; mime_type: string; data: Uint8Array; file_path: string | null }>(
    'SELECT preview_key, mime_type, data, file_path FROM asset_previews WHERE length(data) > 0'
  )
  let migrated = 0
  for (const row of rows) {
    if (!(row.data instanceof Uint8Array) || row.data.byteLength === 0) continue
    const fileName = storePreviewBytes(row.data, String(row.mime_type))
    run('UPDATE asset_previews SET data = zeroblob(0), file_path = ? WHERE preview_key = ?', [fileName, row.preview_key])
    migrated += 1
  }
  if (migrated) persist()
}

/** Copy preview/gallery files to the selected library root and then make that directory active.
 * The old folder is deliberately retained as a recoverable copy. Database rows keep relative file names.
 */
export function migratePreviewStorageDirectory(targetDirectory: string): { copied: number; missing: number; bytes: number } {
  const sourceDirectory = previewDirectory
  const target = path.resolve(targetDirectory)
  fs.mkdirSync(target, { recursive: true })
  if (path.resolve(sourceDirectory).toLowerCase() === target.toLowerCase()) {
    return getPreviewStorageSummary()
  }
  const rows = queryAll<{ preview_key: string; file_path: string | null; data: Uint8Array }>(
    'SELECT preview_key, file_path, data FROM asset_previews'
  )
  let copied = 0
  let missing = 0
  let bytes = 0
  for (const row of rows) {
    let fileName = row.file_path ? path.basename(String(row.file_path)) : ''
    if (!fileName && row.data instanceof Uint8Array && row.data.byteLength > 0) {
      // Legacy BLOBs should normally have been migrated already; retain a safe fallback.
      const record = queryOne<{ mime_type: string }>('SELECT mime_type FROM asset_previews WHERE preview_key = ?', [row.preview_key])
      fileName = storePreviewBytes(row.data, String(record?.mime_type ?? 'image/png'))
      run('UPDATE asset_previews SET data = zeroblob(0), file_path = ? WHERE preview_key = ?', [fileName, row.preview_key])
    }
    if (!fileName || path.basename(fileName) !== fileName || !/^[a-f0-9]{64}\.(?:png|jpe?g|webp)$/i.test(fileName)) continue
    const sourcePath = path.join(sourceDirectory, fileName)
    const targetPath = path.join(target, fileName)
    if (!fs.existsSync(sourcePath)) {
      if (fs.existsSync(targetPath)) {
        const existingHash = createHash('sha256').update(fs.readFileSync(targetPath)).digest('hex')
        const expectedHash = fileName.slice(0, 64)
        if (existingHash !== expectedHash) throw new Error(`La imagen de destino no coincide con su SHA-256: ${fileName}`)
        continue
      }
      missing += 1
      continue
    }
    const sourceStat = fs.statSync(sourcePath)
    if (fs.existsSync(targetPath)) {
      const existingHash = createHash('sha256').update(fs.readFileSync(targetPath)).digest('hex')
      const expectedHash = fileName.slice(0, 64)
      if (existingHash !== expectedHash) throw new Error(`Ya existe una imagen diferente en la nueva carpeta: ${fileName}`)
      continue
    }
    const temporary = `${targetPath}.${process.pid}.migration.tmp`
    fs.copyFileSync(sourcePath, temporary)
    const copiedHash = createHash('sha256').update(fs.readFileSync(temporary)).digest('hex')
    if (copiedHash !== fileName.slice(0, 64)) {
      fs.rmSync(temporary, { force: true })
      throw new Error(`No se pudo verificar la imagen copiada: ${fileName}`)
    }
    fs.renameSync(temporary, targetPath)
    copied += 1
    bytes += sourceStat.size
  }
  previewDirectory = target
  return { copied, missing, bytes }
}

export function setPreviewStorageDirectory(directory: string): void {
  previewDirectory = path.resolve(directory)
  fs.mkdirSync(previewDirectory, { recursive: true })
}

export function getPreviewStorageDirectory(): string {
  return previewDirectory
}

export function getPreviewStorageSummary(): { copied: number; missing: number; bytes: number } {
  if (!database) return { copied: 0, missing: 0, bytes: 0 }
  const rows = queryAll<{ file_path: string | null; data: Uint8Array }>('SELECT file_path, data FROM asset_previews')
  let count = 0
  let missing = 0
  let bytes = 0
  for (const row of rows) {
    if (!row.file_path) continue
    const fileName = path.basename(String(row.file_path))
    const filePath = path.join(previewDirectory, fileName)
    if (fs.existsSync(filePath)) { count += 1; bytes += fs.statSync(filePath).size }
    else missing += 1
  }
  return { copied: count, missing, bytes }
}

function seedInitialData(): void {
  // Remove only records explicitly marked as demo. Real user-created data is preserved.
  run('BEGIN TRANSACTION')
  try {
    run('DELETE FROM assets WHERE is_demo = 1')
    run('DELETE FROM avatar_bases WHERE is_demo = 1')
    run(`DELETE FROM creators
      WHERE name = 'Ejemplo de creador'
        AND id NOT IN (SELECT DISTINCT creator_id FROM assets WHERE creator_id IS NOT NULL)`)
    for (const category of CATEGORIES) run('INSERT OR IGNORE INTO categories(name) VALUES (?)', [category])
    run('COMMIT')
  } catch (error) {
    try { run('ROLLBACK') } catch { /* Preserve the original error. */ }
    throw error
  }
  persist()
}

export async function initializeDatabase(): Promise<void> {
  if (database) return
  const userData = app.getPath('userData')
  fs.mkdirSync(userData, { recursive: true })
  // Remove encrypted credentials left by the retired Shared Cloud and R2/B2 clients.
  for (const retiredCredentialFile of ['supabase-shared-session.bin', 'cloud-credentials.bin']) {
    try { fs.rmSync(path.join(userData, retiredCredentialFile), { force: true }) }
    catch (error) { console.warn(`No se pudo eliminar el archivo de credenciales retirado ${retiredCredentialFile}:`, error) }
  }
  databasePath = path.join(userData, 'library.sqlite')
  // First load legacy previews from the per-user profile, then migrate their active
  // location into the selected library folder once the settings table is available.
  previewDirectory = path.join(userData, 'asset-previews')
  ensurePreviewDirectory()
  persistenceRevision = 0
  persistedRevision = 0
  SQL = await initSqlJs({ locateFile: (file) => path.join(app.getAppPath(), 'node_modules', 'sql.js', 'dist', file) })
  const initialBytes = fs.existsSync(databasePath) ? fs.readFileSync(databasePath) : undefined
  database = initialBytes ? new SQL.Database(new Uint8Array(initialBytes)) : new SQL.Database()
  initSchema()
  seedInitialData()
  const configuredRoot = getSetting('libraryRoot', '') || path.join(app.getPath('documents'), 'VRChatAssets')
  if (!getSetting('libraryRoot', '')) setSetting('libraryRoot', configuredRoot)
  try {
    const targetPreviews = path.join(configuredRoot, 'previews')
    fs.mkdirSync(configuredRoot, { recursive: true })
    migratePreviewStorageDirectory(targetPreviews)
  } catch (error) {
    // Keep legacy previews available if a configured removable drive is offline.
    console.warn('No se pudo activar la carpeta de imágenes de la biblioteca; se conserva la ubicación anterior:', error)
  }
}


const REQUIREMENT_ALIASES: Record<string, string[]> = {
  liltoon: ['liltoon', 'lil toon'],
  poiyomi: ['poiyomi', 'poi shader'],
  'modular-avatar': ['modular avatar', 'modularavatar', 'nadena.dev.modular-avatar'],
  vrcfury: ['vrcfury', 'vrc fury'],
  ndmf: ['ndmf', 'non-destructive modular framework'],
  'vrchat-sdk-avatars': ['vrchat sdk', 'vrcsdk3', 'sdk3 avatars'],
  vrcquesttools: ['vrcquesttools', 'vrc quest tools'],
  audiolink: ['audiolink', 'audio link'],
  'gesture-manager': ['gesture manager'],
  'vrc-physbones': ['vrc physbone', 'physbone'],
  'dynamic-bone': ['dynamic bone'],
  'final-ik': ['final ik'],
  'vrm-converter-vrc': ['vrm converter for vrchat', 'vrm converter']
}

function resolveRequirementAvailability(requirement: DetectedRequirement, excludedAssetId: number | null): Pick<AssetRequirement, 'availability' | 'matchedAssetId' | 'matchedAssetName' | 'matchedFileName'> {
  if (requirement.kind === 'feature' || requirement.relation === 'feature' || requirement.relation === 'tested-on') return { availability: 'external', matchedAssetId: null, matchedAssetName: null, matchedFileName: null }
  const aliases = REQUIREMENT_ALIASES[requirement.key] ?? [requirement.name]
  let candidates = requirementLookupCache.candidates.get(requirement.key)
  if (!candidates) {
    candidates = []
    for (const alias of aliases) {
      const pattern = `%${alias.toLowerCase()}%`
      const rows = queryAll<{ id: number; name: string }>(
        `SELECT id, name FROM assets WHERE lower(name) LIKE ? ORDER BY updated_at DESC, id DESC LIMIT 8`, [pattern]
      )
      for (const row of rows) if (!candidates.some((item) => item.id === Number(row.id))) candidates.push({ id: Number(row.id), name: String(row.name) })
      const fileRows = queryAll<{ id: number; name: string }>(
        `SELECT a.id, a.name FROM assets a JOIN asset_files af ON af.asset_id = a.id JOIN stored_files sf ON sf.id = af.file_id
         WHERE lower(sf.file_name) LIKE ? ORDER BY sf.created_at DESC LIMIT 8`, [pattern]
      )
      for (const row of fileRows) if (!candidates.some((item) => item.id === Number(row.id))) candidates.push({ id: Number(row.id), name: String(row.name) })
    }
    requirementLookupCache.candidates.set(requirement.key, candidates)
  }
  const candidate = candidates.find((item) => item.id !== excludedAssetId)
  if (!candidate) {
    const availability = requirement.kind === 'unity' || requirement.kind === 'sdk' ? 'external' : 'missing'
    return { availability, matchedAssetId: null, matchedAssetName: null, matchedFileName: null }
  }

  let files = requirementLookupCache.files.get(candidate.id)
  if (!files) {
    files = queryAll<{ file_name: string; absolute_path: string }>(
      `SELECT sf.file_name, sf.absolute_path
       FROM stored_files sf JOIN asset_files af ON af.file_id = sf.id
       WHERE af.asset_id = ? ORDER BY sf.created_at DESC`, [candidate.id]
    )
    requirementLookupCache.files.set(candidate.id, files)
  }
  const localFile = files.find((file) => {
    try { return fs.existsSync(String(file.absolute_path)) } catch { return false }
  })
  if (localFile) return { availability: 'available-local', matchedAssetId: candidate.id, matchedAssetName: candidate.name, matchedFileName: localFile.file_name }
  return { availability: 'in-library', matchedAssetId: candidate.id, matchedAssetName: candidate.name, matchedFileName: files[0]?.file_name ?? null }
}

function mapRequirements(kind: 'asset' | 'base', entityId: number): AssetRequirement[] {
  const table = kind === 'asset' ? 'asset_requirements' : 'base_requirements'
  const owner = kind === 'asset' ? 'asset_id' : 'base_id'
  const rows = queryAll<Record<string, unknown>>(
    `SELECT requirement_key, name, kind, is_required, version, evidence, confidence, relation FROM ${table} WHERE ${owner} = ? ORDER BY CASE WHEN is_required = 1 THEN 0 WHEN is_required IS NULL THEN 1 ELSE 2 END, name COLLATE NOCASE`,
    [entityId]
  )
  return rows.map((row) => {
    const item: DetectedRequirement = {
      key: String(row.requirement_key),
      name: String(row.name),
      kind: String(row.kind) as RequirementKind,
      required: row.is_required == null ? null : Number(row.is_required) === 1,
      version: row.version ? String(row.version) : null,
      evidence: String(row.evidence ?? ''),
      confidence: String(row.confidence ?? 'medium') as DetectedRequirement['confidence'],
      relation: String(row.relation ?? (row.is_required === 1 ? 'required' : row.is_required === 0 ? 'recommended' : 'mentioned')) as DetectedRequirement['relation']
    }
    return { ...item, ...resolveRequirementAvailability(item, kind === 'asset' ? entityId : null) }
  })
}

export function replaceEntityRequirements(kind: 'asset' | 'base', entityId: number, requirements: DetectedRequirement[]): AssetRequirement[] {
  requirementLookupCache = { candidates: new Map(), files: new Map() }
  if (kind !== 'asset' && kind !== 'base') throw new Error('Tipo de elemento no válido.')
  if (!Number.isSafeInteger(entityId) || entityId <= 0) throw new Error('Identificador de elemento no válido.')
  const exists = kind === 'asset'
    ? queryOne('SELECT id FROM assets WHERE id = ?', [entityId])
    : queryOne('SELECT id FROM avatar_bases WHERE id = ?', [entityId])
  if (!exists) throw new Error('No se encontró el elemento al que se asociarán los requisitos.')
  const table = kind === 'asset' ? 'asset_requirements' : 'base_requirements'
  const owner = kind === 'asset' ? 'asset_id' : 'base_id'
  const clean = Array.isArray(requirements) ? requirements.slice(0, 40) : []
  const allowedKinds = new Set(['shader', 'avatar-tool', 'sdk', 'framework', 'unity', 'plugin', 'feature', 'other'])
  const allowedRelations = new Set(['required', 'recommended', 'tested-on', 'feature', 'mentioned'])
  const seen = new Set<string>()
  const seenNames = new Set<string>()
  run('BEGIN TRANSACTION')
  try {
    run(`DELETE FROM ${table} WHERE ${owner} = ?`, [entityId])
    for (const raw of clean) {
      if (!raw || typeof raw !== 'object') continue
      const key = String(raw.key ?? '').trim().toLowerCase().slice(0, 80)
      const name = String(raw.name ?? '').trim().slice(0, 120)
      if (!key || !name || !/^[a-z0-9][a-z0-9._-]*$/.test(key) || seen.has(key)) continue
      const itemKind = allowedKinds.has(raw.kind) ? raw.kind : 'other'
      const normalizedName = name.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
      const categoryNameKey = `${itemKind}:${normalizedName}`
      if (seenNames.has(categoryNameKey)) continue
      const required = raw.required === true ? 1 : raw.required === false ? 0 : null
      const version = raw.version ? String(raw.version).trim().slice(0, 80) : null
      const evidence = String(raw.evidence ?? '').trim().slice(0, 500)
      const confidence = raw.confidence === 'high' || raw.confidence === 'manual' ? raw.confidence : 'medium'
      const relation = allowedRelations.has(raw.relation ?? '') ? raw.relation : (required === 1 ? 'required' : required === 0 ? 'recommended' : 'mentioned')
      run(`INSERT INTO ${table}(${owner}, requirement_key, name, kind, is_required, version, evidence, confidence, relation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [entityId, key, name, itemKind, required, version, evidence, confidence, relation])
      seen.add(key)
      seenNames.add(categoryNameKey)
    }
    run('COMMIT')
    persist()
  } catch (error) {
    try { run('ROLLBACK') } catch { /* Preserve the original database error. */ }
    throw error
  }
  return mapRequirements(kind, entityId)
}

function mapBase(row: Record<string, unknown>): AvatarBase {
  const id = Number(row.id)
  const images = queryAll<{ preview_key: string }>('SELECT preview_key FROM base_images WHERE base_id = ? ORDER BY sort_order, id', [id]).map((r) => String(r.preview_key))
  const previewKey = String(row.preview_key ?? 'placeholder')
  const galleryKeys = normalizeStoredGalleryKeys(images, previewKey)
  const files = queryAll<Record<string, unknown>>(
    'SELECT sf.* FROM stored_files sf JOIN base_files bf ON bf.file_id = sf.id WHERE bf.base_id = ? ORDER BY sf.created_at DESC', [id]
  ).map((file) => mapFile(file, null, id))
  return {
    id,
    name: String(row.name),
    originalTitle: row.source_title ? String(row.source_title) : null,
    sortOrder: Number(row.sort_order ?? id),
    shortName: String(row.short_name),
    color: String(row.color),
    isDemo: Boolean(Number(row.is_demo)),
    creator: String(row.creator ?? ''),
    description: String(row.description ?? ''),
    sourceUrl: row.source_url ? String(row.source_url) : null,
    downloadUrl: row.download_url ? String(row.download_url) : null,
    format: String(row.format ?? 'Sin especificar'),
    priceType: String(row.price_type ?? 'Desconocido') as AvatarBase['priceType'],
    priceLabel: String(row.price_label ?? ''),
    notes: String(row.notes ?? ''),
    previewKey,
    galleryKeys,
    files,
    requirements: mapRequirements('base', id),
    coverOffsetX: Number(row.cover_offset_x ?? 0),
    coverOffsetY: Number(row.cover_offset_y ?? 0),
    coverScale: Number(row.cover_scale ?? 1)
  }
}

function mapFile(row: Record<string, unknown>, assetId: number | null, baseId: number | null = null): StoredFile {
  return {
    id: Number(row.id), assetId, baseId,
    fileName: String(row.file_name),
    extension: String(row.extension),
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    absolutePath: String(row.absolute_path),
    status: 'available',
    createdAt: String(row.created_at)
  }
}

export function listBases(): AvatarBase[] {
  requirementLookupCache = { candidates: new Map(), files: new Map() }
  return queryAll('SELECT * FROM avatar_bases ORDER BY sort_order, id').map(mapBase)
}


export function createBase(name: string): AvatarBase {
  const clean = name.trim()
  if (clean.length < 2 || clean.length > 48) throw new Error('El nombre de la base debe tener entre 2 y 48 caracteres.')
  if (queryOne('SELECT id FROM avatar_bases WHERE name = ? COLLATE NOCASE', [clean])) throw new Error('Ya existe una base con ese nombre.')
  const shortName = clean.split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2)
  const nextOrder = Number(queryOne<{ m: number }>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM avatar_bases')?.m ?? -1) + 1
  run('INSERT INTO avatar_bases(name, short_name, color, is_demo, sort_order) VALUES (?, ?, ?, 0, ?)', [clean, shortName || clean.slice(0, 1).toUpperCase(), '#9b72ff', nextOrder])
  persist()
  const row = queryOne<Record<string, unknown>>('SELECT * FROM avatar_bases WHERE id = ?', [getLastInsertId()])
  if (!row) throw new Error('No se pudo crear la base.')
  return mapBase(row)
}

export function listCategories(): AssetCategory[] {
  return queryAll<{ name: string }>('SELECT name FROM categories ORDER BY id').map((row) => row.name as AssetCategory)
}

export function listAssets(filters: { id?: number; baseId?: number | null; category?: AssetCategory | null; query?: string; favoritesOnly?: boolean } = {}): Asset[] {
  requirementLookupCache = { candidates: new Map(), files: new Map() }
  const conditions: string[] = []
  const params: unknown[] = []
  if (filters.id !== undefined) { conditions.push('a.id = ?'); params.push(filters.id) }
  if (filters.baseId) {
    conditions.push('EXISTS (SELECT 1 FROM asset_bases ab WHERE ab.asset_id = a.id AND ab.base_id = ?)')
    params.push(filters.baseId)
  }
  if (filters.category) {
    conditions.push('c.name = ?')
    params.push(filters.category)
  }
  if (filters.query?.trim()) {
    conditions.push('(a.name LIKE ? COLLATE NOCASE OR cr.name LIKE ? COLLATE NOCASE OR a.description LIKE ? COLLATE NOCASE)')
    const term = `%${filters.query.trim()}%`
    params.push(term, term, term)
  }
  if (filters.favoritesOnly) conditions.push('EXISTS (SELECT 1 FROM favorites f WHERE f.asset_id = a.id)')
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const rows = queryAll<Record<string, unknown>>(`
    SELECT a.*, c.name AS category_name, cr.name AS creator_name,
      EXISTS(SELECT 1 FROM favorites f WHERE f.asset_id = a.id) AS is_favorite
    FROM assets a
    JOIN categories c ON c.id = a.category_id
    LEFT JOIN creators cr ON cr.id = a.creator_id
    ${where}
    ORDER BY a.sort_order ASC, a.id DESC
  `, params)

  return rows.map((row) => {
    const id = Number(row.id)
    const bases = queryAll<Record<string, unknown>>(
      'SELECT b.* FROM avatar_bases b JOIN asset_bases ab ON ab.base_id = b.id WHERE ab.asset_id = ? ORDER BY b.id', [id]
    ).map(mapBase)
    const files = queryAll<Record<string, unknown>>(
      'SELECT sf.* FROM stored_files sf JOIN asset_files af ON af.file_id = sf.id WHERE af.asset_id = ? ORDER BY sf.created_at DESC', [id]
    ).map((file) => mapFile(file, id))
    const images = queryAll<{ preview_key: string }>('SELECT preview_key FROM asset_images WHERE asset_id = ? ORDER BY sort_order, id', [id]).map((r) => String(r.preview_key))
    const previewKey = String(row.preview_key ?? 'placeholder')
    const galleryKeys = normalizeStoredGalleryKeys(images, previewKey)
    return {
      id,
      name: String(row.name),
      originalTitle: row.source_title ? String(row.source_title) : null,
      sortOrder: Number(row.sort_order ?? id),
      creator: String(row.creator_name ?? 'Sin creador'),
      category: String(row.category_name) as AssetCategory,
      description: String(row.description ?? ''),
      sourceUrl: row.source_url ? String(row.source_url) : null,
      downloadUrl: row.download_url ? String(row.download_url) : null,
      format: String(row.format ?? 'Sin especificar'),
      priceType: String(row.price_type) as Asset['priceType'],
      priceLabel: String(row.price_label ?? ''),
      notes: String(row.notes ?? ''),
      previewKey,
      galleryKeys,
      coverOffsetX: Number(row.cover_offset_x ?? 0),
      coverOffsetY: Number(row.cover_offset_y ?? 0),
      coverScale: Number(row.cover_scale ?? 1),
      bases,
      files,
      requirements: mapRequirements('asset', id),
      isFavorite: Boolean(Number(row.is_favorite)),
      isDemo: Boolean(Number(row.is_demo)),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at)
    }
  })
}

export function getAsset(assetId: number): Asset | undefined {
  // Read only the changed entity. Hydrating the entire catalog here made simple edits
  // progressively slower as the library grew.
  return listAssets({ id: assetId })[0]
}

export function getBase(baseId: number): AvatarBase | undefined {
  requirementLookupCache = { candidates: new Map(), files: new Map() }
  const row = queryOne<Record<string, unknown>>('SELECT * FROM avatar_bases WHERE id = ?', [baseId])
  return row ? mapBase(row) : undefined
}

export function saveBase(input: import('../../shared/types').BaseInput): AvatarBase {
  const clean = input.name.trim()
  if (clean.length < 2 || clean.length > 48) throw new Error('El nombre de la base debe tener entre 2 y 48 caracteres.')
  const existing = queryOne<{ id: number }>('SELECT id FROM avatar_bases WHERE name = ? COLLATE NOCASE AND id != ?', [clean, input.id ?? -1])
  if (existing) throw new Error('Ya existe una base con ese nombre.')
  const safeUrl = (value?: string) => {
    if (!value?.trim()) return null
    const url = new URL(value.trim())
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Solo se permiten enlaces HTTP o HTTPS.')
    return url.toString()
  }
  const sourceUrl = safeUrl(input.sourceUrl)
  const downloadUrl = safeUrl(input.downloadUrl)
  const shortName = clean.split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2) || clean.slice(0, 1).toUpperCase()
  if (input.id) {
    run(`UPDATE avatar_bases SET name=?, source_title=CASE WHEN ? IS NULL THEN source_title ELSE ? END, short_name=?, creator=?, description=?, source_url=?, download_url=?, format=?, price_type=?, price_label=?, notes=?, updated_at=CURRENT_TIMESTAMP, is_demo=0 WHERE id=?`,
      [clean, input.originalTitle ?? null, input.originalTitle ?? null, shortName, input.creator?.trim() ?? '', input.description ?? '', sourceUrl, downloadUrl, input.format ?? 'Sin especificar', input.priceType ?? 'Desconocido', input.priceLabel ?? '', input.notes ?? '', input.id])
    if (!queryOne('SELECT id FROM avatar_bases WHERE id=?', [input.id])) throw new Error('No se encontró la base.')
  } else {
    const nextBaseOrder = Number(queryOne<{ m: number }>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM avatar_bases')?.m ?? -1) + 1
    run(`INSERT INTO avatar_bases(name, source_title, sort_order, short_name, color, is_demo, creator, description, source_url, download_url, format, price_type, price_label, notes)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [clean, input.originalTitle ?? '', nextBaseOrder, shortName, '#9b72ff', input.creator?.trim() ?? '', input.description ?? '', sourceUrl, downloadUrl, input.format ?? 'Sin especificar', input.priceType ?? 'Desconocido', input.priceLabel ?? '', input.notes ?? ''])
  }
  persist()
  const id = input.id ?? getLastInsertId()
  const base = getBase(id)
  if (!base) throw new Error('No se pudo guardar la base.')
  return base
}

export function saveAsset(input: AssetInput): Asset {
  if (!input.name.trim()) throw new Error('El nombre del asset es obligatorio.')
  if (!input.baseIds.length) throw new Error('Selecciona al menos una base compatible.')
  const allowedCategories = new Set(CATEGORIES)
  if (!allowedCategories.has(input.category)) throw new Error('La categoría seleccionada no es válida.')
  const safeUrl = (value?: string) => {
    if (!value?.trim()) return null
    const url = new URL(value.trim())
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Solo se permiten enlaces HTTP o HTTPS.')
    return url.toString()
  }
  const sourceUrl = safeUrl(input.sourceUrl)
  const downloadUrl = safeUrl(input.downloadUrl)
  const baseIds = [...new Set(input.baseIds.map(Number))]
  const existingBases = queryAll<{ id: number }>(`SELECT id FROM avatar_bases WHERE id IN (${baseIds.map(() => '?').join(',')})`, baseIds)
  if (existingBases.length !== baseIds.length) throw new Error('Una de las bases seleccionadas ya no existe.')

  run('INSERT OR IGNORE INTO creators(name) VALUES (?)', [input.creator.trim() || 'Sin especificar'])
  const creatorId = Number(queryOne<{ id: number }>('SELECT id FROM creators WHERE name = ?', [input.creator.trim() || 'Sin especificar'])?.id)
  const categoryId = Number(queryOne<{ id: number }>('SELECT id FROM categories WHERE name = ?', [input.category])?.id)
  let assetId = input.id
  if (assetId) {
    run(`UPDATE assets SET name=?, source_title=CASE WHEN ? IS NULL THEN source_title ELSE ? END, creator_id=?, category_id=?, description=?, source_url=?, download_url=?, format=?, price_type=?, price_label=?, notes=?, updated_at=CURRENT_TIMESTAMP, is_demo=0 WHERE id=?`,
      [input.name.trim(), input.originalTitle ?? null, input.originalTitle ?? null, creatorId, categoryId, input.description ?? '', sourceUrl, downloadUrl, input.format ?? 'Sin especificar', input.priceType ?? 'Desconocido', input.priceLabel ?? '', input.notes ?? '', assetId])
    if (queryOne('SELECT id FROM assets WHERE id = ?', [assetId]) === undefined) throw new Error('No se encontró el asset que intentas editar.')
    run('DELETE FROM asset_bases WHERE asset_id = ?', [assetId])
  } else {
    const nextAssetOrder = Number(queryOne<{ m: number }>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM assets')?.m ?? -1) + 1
    run(`INSERT INTO assets(name, source_title, sort_order, creator_id, category_id, description, source_url, download_url, format, price_type, price_label, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [input.name.trim(), input.originalTitle ?? '', nextAssetOrder, creatorId, categoryId, input.description ?? '', sourceUrl, downloadUrl, input.format ?? 'Sin especificar', input.priceType ?? 'Desconocido', input.priceLabel ?? '', input.notes ?? ''])
    assetId = getLastInsertId()
  }
  for (const baseId of baseIds) run('INSERT OR IGNORE INTO asset_bases(asset_id, base_id) VALUES (?, ?)', [assetId, baseId])
  persist()
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se pudo recuperar el asset guardado.')
  return asset
}

function addImageRef(table: 'asset_images' | 'base_images', ownerColumn: 'asset_id' | 'base_id', ownerId: number, previewKey: string): void {
  const max = Number(queryOne<{ m: number }>(`SELECT COALESCE(MAX(sort_order), -1) AS m FROM ${table} WHERE ${ownerColumn} = ?`, [ownerId])?.m ?? -1)
  run(`INSERT OR IGNORE INTO ${table}(${ownerColumn}, preview_key, sort_order) VALUES (?,?,?)`, [ownerId, previewKey, max + 1])
}

function isDuplicateGalleryImage(kind: 'asset' | 'base', ownerId: number, candidateData: Uint8Array): boolean {
  const candidateHash = imagePerceptualHash(candidateData)
  if (!candidateHash) return false
  const table = kind === 'asset' ? 'asset_images' : 'base_images'
  const ownerColumn = kind === 'asset' ? 'asset_id' : 'base_id'
  const ownerTable = kind === 'asset' ? 'assets' : 'avatar_bases'
  const cover = queryOne<{ preview_key: string }>(`SELECT preview_key FROM ${ownerTable} WHERE id = ?`, [ownerId])
  if (!cover) throw new Error(kind === 'asset' ? 'No se encontró el asset.' : 'No se encontró la base.')
  const existingKeys = [String(cover.preview_key ?? ''), ...queryAll<{ preview_key: string }>(`SELECT preview_key FROM ${table} WHERE ${ownerColumn} = ? ORDER BY sort_order, id`, [ownerId]).map((row) => String(row.preview_key))]
  for (const key of new Set(existingKeys.filter(Boolean))) {
    const existingHash = imagePerceptualHashForKey(key)
    if (existingHash && nearDuplicateHash(existingHash, candidateHash)) return true
  }
  return false
}

export function setAssetCover(assetId: number, cover: { offsetX: number; offsetY: number; scale: number }): Asset {
  if (!queryOne('SELECT id FROM assets WHERE id = ?', [assetId])) throw new Error('No se encontró el asset.')
  const clamp = (v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
  run('UPDATE assets SET cover_offset_x=?, cover_offset_y=?, cover_scale=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [clamp(cover.offsetX,-100,100), clamp(cover.offsetY,-100,100), clamp(cover.scale,1,3), assetId])
  persist()
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se pudo guardar la portada.')
  return asset
}
export function setBaseCover(baseId: number, cover: { offsetX: number; offsetY: number; scale: number }): AvatarBase {
  if (!queryOne('SELECT id FROM avatar_bases WHERE id = ?', [baseId])) throw new Error('No se encontró la base.')
  const clamp = (v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
  run('UPDATE avatar_bases SET cover_offset_x=?, cover_offset_y=?, cover_scale=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [clamp(cover.offsetX,-100,100), clamp(cover.offsetY,-100,100), clamp(cover.scale,1,3), baseId])
  persist()
  const base = getBase(baseId)
  if (!base) throw new Error('No se pudo guardar la portada.')
  return base
}

export function setAssetPreview(assetId: number, previewKey: string, mimeType: string, data: Uint8Array): Asset {
  const previous = queryOne<{ preview_key: string }>('SELECT preview_key FROM assets WHERE id = ?', [assetId])
  if (!previous) throw new Error('No se encontró el asset para cambiar su portada.')
  imageFingerprintCache.delete(previewKey)
  storePreviewRecord(previewKey, mimeType, data)
  run('UPDATE assets SET preview_key = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [previewKey, assetId])
  persist()
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se pudo actualizar la imagen del asset.')
  return asset
}

export function setBasePreview(baseId: number, previewKey: string, mimeType: string, data: Uint8Array): AvatarBase {
  const previous = queryOne<{ preview_key: string }>('SELECT preview_key FROM avatar_bases WHERE id = ?', [baseId])
  if (!previous) throw new Error('No se encontró la base.')
  imageFingerprintCache.delete(previewKey)
  storePreviewRecord(previewKey, mimeType, data)
  run('UPDATE avatar_bases SET preview_key = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [previewKey, baseId])
  persist()
  const base = getBase(baseId)
  if (!base) throw new Error('No se pudo actualizar la imagen de la base.')
  return base
}

export function addAssetGalleryImage(assetId: number, previewKey: string, mimeType: string, data: Uint8Array): Asset {
  if (!queryOne('SELECT id FROM assets WHERE id = ?', [assetId])) throw new Error('No se encontró el asset.')
  if (isDuplicateGalleryImage('asset', assetId, data)) {
    const existing = getAsset(assetId)
    if (!existing) throw new Error('No se pudo recuperar el asset.')
    return existing
  }
  imageFingerprintCache.delete(previewKey)
  storePreviewRecord(previewKey, mimeType, data)
  addImageRef('asset_images', 'asset_id', assetId, previewKey)
  persist()
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se pudo agregar la imagen a la galería del asset.')
  return asset
}

export function addBaseGalleryImage(baseId: number, previewKey: string, mimeType: string, data: Uint8Array): AvatarBase {
  if (!queryOne('SELECT id FROM avatar_bases WHERE id = ?', [baseId])) throw new Error('No se encontró la base.')
  if (isDuplicateGalleryImage('base', baseId, data)) {
    const existing = getBase(baseId)
    if (!existing) throw new Error('No se pudo recuperar la base.')
    return existing
  }
  imageFingerprintCache.delete(previewKey)
  storePreviewRecord(previewKey, mimeType, data)
  addImageRef('base_images', 'base_id', baseId, previewKey)
  persist()
  const base = getBase(baseId)
  if (!base) throw new Error('No se pudo agregar la imagen a la galería de la base.')
  return base
}

export function removeAssetGalleryImage(assetId: number, previewKey: string): Asset {
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se encontró el asset.')
  if (!previewKey || previewKey.length > 240 || !previewKey.startsWith('custom/')) throw new Error('La imagen seleccionada no es válida.')
  run('DELETE FROM asset_images WHERE asset_id = ? AND preview_key = ?', [assetId, previewKey])
  if (asset.previewKey === previewKey) run("UPDATE assets SET preview_key = 'placeholder', cover_offset_x = 0, cover_offset_y = 0, cover_scale = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [assetId])
  persist()
  const updated = getAsset(assetId)
  if (!updated) throw new Error('No se pudo actualizar la galería del asset.')
  return updated
}

export function removeBaseGalleryImage(baseId: number, previewKey: string): AvatarBase {
  const base = getBase(baseId)
  if (!base) throw new Error('No se encontró la base.')
  if (!previewKey || previewKey.length > 240 || !previewKey.startsWith('custom/')) throw new Error('La imagen seleccionada no es válida.')
  run('DELETE FROM base_images WHERE base_id = ? AND preview_key = ?', [baseId, previewKey])
  if (base.previewKey === previewKey) run("UPDATE avatar_bases SET preview_key = 'placeholder', cover_offset_x = 0, cover_offset_y = 0, cover_scale = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [baseId])
  persist()
  const updated = getBase(baseId)
  if (!updated) throw new Error('No se pudo actualizar la galería de la base.')
  return updated
}

export function getAssetPreview(previewKey: string): { mimeType: string; data: Uint8Array } | undefined {
  const row = queryOne<{ mime_type: string; data: Uint8Array; file_path: string | null }>(
    'SELECT mime_type, data, file_path FROM asset_previews WHERE preview_key = ?', [previewKey]
  )
  if (!row) return undefined
  if (row.file_path) {
    const data = readPreviewBytes(String(row.file_path))
    return data ? { mimeType: String(row.mime_type), data } : undefined
  }
  if (!(row.data instanceof Uint8Array) || row.data.byteLength === 0) return undefined
  return { mimeType: String(row.mime_type), data: row.data }
}

export function deleteAsset(assetId: number): void {
  run('DELETE FROM assets WHERE id = ?', [assetId])
  persist()
}

export function deleteBase(baseId: number): void {
  if (!queryOne('SELECT id FROM avatar_bases WHERE id = ?', [baseId])) throw new Error('No se encontró la base.')
  // Relations and base-linked metadata cascade; the physical files are deliberately preserved on disk.
  run('DELETE FROM avatar_bases WHERE id = ?', [baseId])
  persist()
}

function normalizeReorderIds(ids: number[], table: 'assets' | 'avatar_bases'): number[] {
  if (!Array.isArray(ids) || ids.length > 20000) throw new Error('La lista de orden no es válida.')
  const clean = ids.map(Number)
  if (clean.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(clean).size !== clean.length) throw new Error('La lista contiene identificadores inválidos o duplicados.')
  const current = queryAll<{ id: number }>(`SELECT id FROM ${table}`).map((row) => Number(row.id))
  if (current.length !== clean.length || current.some((id) => !clean.includes(id))) throw new Error('La biblioteca cambió mientras se ordenaban los elementos. Actualiza y vuelve a intentarlo.')
  return clean
}

export function reorderAssets(assetIds: number[]): void {
  const ids = normalizeReorderIds(assetIds, 'assets')
  run('BEGIN TRANSACTION')
  try { ids.forEach((id, index) => run('UPDATE assets SET sort_order = ? WHERE id = ?', [index, id])); run('COMMIT'); persist() }
  catch (error) { try { run('ROLLBACK') } catch {} throw error }
}

export function reorderBases(baseIds: number[]): void {
  const ids = normalizeReorderIds(baseIds, 'avatar_bases')
  run('BEGIN TRANSACTION')
  try { ids.forEach((id, index) => run('UPDATE avatar_bases SET sort_order = ? WHERE id = ?', [index, id])); run('COMMIT'); persist() }
  catch (error) { try { run('ROLLBACK') } catch {} throw error }
}

export function toggleFavorite(assetId: number): Asset {
  const exists = queryOne('SELECT asset_id FROM favorites WHERE asset_id = ?', [assetId])
  if (exists) run('DELETE FROM favorites WHERE asset_id = ?', [assetId])
  else run('INSERT OR IGNORE INTO favorites(asset_id) VALUES (?)', [assetId])
  persist()
  const asset = getAsset(assetId)
  if (!asset) throw new Error('No se encontró el asset.')
  return asset
}

export function getSetting(key: string, fallback = ''): string {
  const row = queryOne<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])
  return row?.value ?? fallback
}

export function setSetting(key: string, value: string): void {
  run('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value])
  persist()
}

export function createStoredFile(input: { assetId?: number | null; baseId?: number | null; fileName: string; extension: string; sizeBytes: number; sha256: string; absolutePath: string }): StoredFile {
  if ((input.assetId == null) === (input.baseId == null)) {
    throw new Error('El archivo debe asociarse exactamente a un asset o a una base.')
  }
  if (input.assetId != null && !queryOne('SELECT id FROM assets WHERE id = ?', [input.assetId])) throw new Error('No se encontró el asset al que se asociará el archivo.')
  if (input.baseId != null && !queryOne('SELECT id FROM avatar_bases WHERE id = ?', [input.baseId])) throw new Error('No se encontró la base a la que se asociará el archivo.')

  const existing = queryOne<Record<string, unknown>>('SELECT * FROM stored_files WHERE sha256 = ?', [input.sha256])
  let fileId: number
  if (existing) {
    fileId = Number(existing.id)
    // The source bytes have just been SHA-256 verified. Refresh the path because
    // the previous disk may have been disconnected or the old copy was damaged.
    run('UPDATE stored_files SET absolute_path=?, size_bytes=? WHERE id=?', [input.absolutePath, input.sizeBytes, fileId])
  } else {
    run(`INSERT INTO stored_files(file_name, extension, size_bytes, sha256, absolute_path)
      VALUES (?, ?, ?, ?, ?)`, [input.fileName, input.extension, input.sizeBytes, input.sha256, input.absolutePath])
    fileId = getLastInsertId()
  }

  if (input.assetId != null) run('INSERT OR IGNORE INTO asset_files(asset_id,file_id) VALUES (?,?)', [input.assetId, fileId])
  if (input.baseId != null) run('INSERT OR IGNORE INTO base_files(base_id,file_id) VALUES (?,?)', [input.baseId, fileId])
  persist()
  const row = queryOne<Record<string, unknown>>('SELECT * FROM stored_files WHERE id = ?', [fileId])
  if (!row) throw new Error('No se pudo guardar el registro del archivo.')
  return mapFile(row, input.assetId ?? null, input.baseId ?? null)
}

export function getStoredFileByHash(sha256: string): StoredFile | undefined {
  const row = queryOne<Record<string, unknown>>('SELECT * FROM stored_files WHERE sha256 = ?', [sha256])
  return row ? mapFile(row, null, null) : undefined
}

export function getStoredFile(fileId: number): StoredFile | undefined {
  const row = queryOne<Record<string, unknown>>(`SELECT sf.*,
    (SELECT af.asset_id FROM asset_files af WHERE af.file_id = sf.id ORDER BY af.asset_id LIMIT 1) AS linked_asset_id,
    (SELECT bf.base_id FROM base_files bf WHERE bf.file_id = sf.id ORDER BY bf.base_id LIMIT 1) AS linked_base_id
    FROM stored_files sf WHERE sf.id = ? LIMIT 1`, [fileId])
  if (!row) return undefined
  const assetId = row.linked_asset_id == null ? null : Number(row.linked_asset_id)
  const baseId = row.linked_base_id == null ? null : Number(row.linked_base_id)
  return mapFile(row, assetId, baseId)
}


export function relocateStoredFilePaths(oldPrefix: string, newPrefix: string): number {
  const oldResolved = path.resolve(oldPrefix)
  const newResolved = path.resolve(newPrefix)
  if (oldResolved.toLowerCase() === newResolved.toLowerCase()) return 0
  const rows = queryAll<{ id: number; absolute_path: string }>('SELECT id, absolute_path FROM stored_files')
  let changed = 0
  run('BEGIN TRANSACTION')
  try {
    for (const row of rows) {
      const current = path.resolve(String(row.absolute_path))
      const matches = process.platform === 'win32'
        ? current.toLowerCase() === oldResolved.toLowerCase() || current.toLowerCase().startsWith(`${oldResolved.toLowerCase()}${path.sep.toLowerCase()}`)
        : current === oldResolved || current.startsWith(`${oldResolved}${path.sep}`)
      if (!matches) continue
      const relative = path.relative(oldResolved, current)
      run('UPDATE stored_files SET absolute_path = ? WHERE id = ?', [path.join(newResolved, relative), row.id])
      changed += 1
    }
    const relocatedDownloads = relocateDownloadHistoryPaths(oldResolved, newResolved)
    run('COMMIT')
    if (changed || relocatedDownloads) persist()
    return changed
  } catch (error) {
    try { run('ROLLBACK') } catch { /* Preserve the original error. */ }
    throw error
  }
}

export function updateStoredFileLocation(fileId: number, absolutePath: string): void {
  run('UPDATE stored_files SET absolute_path=? WHERE id=?', [absolutePath, fileId])
  persist()
}

function relocateDownloadHistoryPaths(previousRootPath: string, nextRootPath: string): number {
  const previousRoot = path.resolve(previousRootPath)
  const downloads = queryAll<{ id: number; destination: string }>('SELECT id, destination FROM downloads')
  let changed = 0
  for (const download of downloads) {
    if (!download.destination || !path.isAbsolute(download.destination)) continue
    const currentDestination = path.resolve(download.destination)
    const relativeDestination = path.relative(previousRoot, currentDestination)
    const outsideRoot = relativeDestination === '..' || relativeDestination.startsWith(`..${path.sep}`) || path.isAbsolute(relativeDestination)
    if (!outsideRoot) {
      const relocatedDestination = path.join(nextRootPath, relativeDestination)
      run('UPDATE downloads SET destination = ? WHERE id = ?', [relocatedDestination, download.id])
      changed += 1
    }
  }
  return changed
}

export function relocateStoredFileLocations(updates: Array<{ id: number; absolutePath: string }>, previousRootPath?: string, nextRootPath?: string): void {
  if (!updates.length && (!previousRootPath || !nextRootPath)) return
  run('BEGIN TRANSACTION')
  try {
    for (const item of updates) run('UPDATE stored_files SET absolute_path = ? WHERE id = ?', [item.absolutePath, item.id])
    if (previousRootPath && nextRootPath) relocateDownloadHistoryPaths(previousRootPath, nextRootPath)
    run('COMMIT')
    persist()
  } catch (error) {
    try { run('ROLLBACK') } catch { /* Preserve original error. */ }
    throw error
  }
}

export function commitLibraryRelocation(updates: Array<{ id: number; absolutePath: string }>, settings: { rootPath: string; previousRootPath: string; driveId: string; driveLabel: string; driveRelativePath: string }): void {
  run('BEGIN TRANSACTION')
  try {
    for (const item of updates) run('UPDATE stored_files SET absolute_path = ? WHERE id = ?', [item.absolutePath, item.id])
    relocateDownloadHistoryPaths(settings.previousRootPath, settings.rootPath)
    run('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['libraryRoot', settings.rootPath])
    run('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['libraryDriveId', settings.driveId])
    run('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['libraryDriveLabel', settings.driveLabel])
    run('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['libraryDriveRelativePath', settings.driveRelativePath])
    run('COMMIT')
    persist()
  } catch (error) {
    try { run('ROLLBACK') } catch { /* Preserve original error. */ }
    throw error
  }
}


export function createDownload(input: { assetId?: number | null; baseId?: number | null; assetName: string; fileName: string; destination: string }): number {
  if ((input.assetId == null) === (input.baseId == null)) throw new Error('La descarga debe pertenecer a un asset o a una base.')
  run(`INSERT INTO downloads(asset_id,base_id,asset_name,file_name,status,destination) VALUES (?,?,?,?,'queued',?)`,
    [input.assetId ?? null, input.baseId ?? null, input.assetName, input.fileName, input.destination])
  persist()
  return getLastInsertId()
}

export function updateDownload(downloadId: number, input: Partial<Pick<DownloadRecord, 'fileName' | 'status' | 'progress' | 'receivedBytes' | 'totalBytes' | 'error' | 'destination'>>): void {
  const fields: string[] = []
  const values: unknown[] = []
  for (const [key, value] of Object.entries(input)) {
    const column = ({ fileName: 'file_name', receivedBytes: 'received_bytes', totalBytes: 'total_bytes' } as Record<string, string>)[key] ?? key
    fields.push(`${column} = ?`)
    values.push(value)
  }
  if (!fields.length) return
  fields.push('updated_at = CURRENT_TIMESTAMP')
  values.push(downloadId)
  run(`UPDATE downloads SET ${fields.join(', ')} WHERE id = ?`, values)
  persist()
}

export function clearDownloadHistory(): number {
  // The newest successful installation per asset/base is operational state,
  // not disposable history. Keep it so removed folders remain detectable and
  // can be offered for re-download after the visible history is cleaned.
  const keepLatestInstallations = `id NOT IN (
    SELECT MAX(id) FROM downloads WHERE status = 'completed' AND asset_id IS NOT NULL GROUP BY asset_id
    UNION
    SELECT MAX(id) FROM downloads WHERE status = 'completed' AND base_id IS NOT NULL GROUP BY base_id
  )`
  const removable = `status NOT IN ('queued','downloading','extracting') AND ${keepLatestInstallations}`
  const count = Number(queryOne<{ count: number }>(`SELECT COUNT(*) AS count FROM downloads WHERE ${removable}`)?.count ?? 0)
  run(`DELETE FROM downloads WHERE ${removable}`)
  persist()
  return count
}

export function listDownloads(): DownloadRecord[] {
  return queryAll<Record<string, unknown>>('SELECT * FROM downloads ORDER BY created_at DESC, id DESC LIMIT 1000').map((row) => ({
    id: Number(row.id), assetId: row.asset_id === null ? null : Number(row.asset_id), baseId: row.base_id === null || row.base_id === undefined ? null : Number(row.base_id), assetName: String(row.asset_name),
    fileName: String(row.file_name), status: String(row.status) as DownloadRecord['status'], progress: Number(row.progress),
    receivedBytes: Number(row.received_bytes), totalBytes: row.total_bytes === null ? null : Number(row.total_bytes),
    destination: String(row.destination), error: row.error ? String(row.error) : null,
    createdAt: String(row.created_at), updatedAt: String(row.updated_at)
  }))
}

export function listStoredFiles(): StoredFile[] {
  return queryAll<Record<string, unknown>>('SELECT * FROM stored_files ORDER BY created_at DESC').map((row) => mapFile(row, null, null))
}

export function countStoredFiles(): number {
  return Number(queryOne<{ count: number }>('SELECT COUNT(*) AS count FROM stored_files')?.count ?? 0)
}

/**
 * Catalog backups remain portable: re-embed image files into a temporary SQLite
 * snapshot. The live database stays lightweight and file-backed.
 */
export function exportDatabaseSnapshot(): Uint8Array {
  if (!SQL) throw new Error('La base de datos todavía no está inicializada.')
  const snapshot = new SQL.Database(getDb().export())
  try {
    const statement = snapshot.prepare('SELECT preview_key, file_path FROM asset_previews WHERE file_path IS NOT NULL')
    const rows: Array<{ key: string; filePath: string }> = []
    try {
      while (statement.step()) {
        const row = statement.getAsObject() as { preview_key?: unknown; file_path?: unknown }
        if (row.preview_key && row.file_path) rows.push({ key: String(row.preview_key), filePath: String(row.file_path) })
      }
    } finally { statement.free() }
    for (const row of rows) {
      const data = readPreviewBytes(row.filePath)
      if (!data) throw new Error(`No se encontró la imagen ${row.key} al preparar el respaldo del catálogo.`)
      snapshot.run('UPDATE asset_previews SET data = ?, file_path = NULL WHERE preview_key = ?', [data, row.key])
    }
    return snapshot.export()
  } finally {
    snapshot.close()
  }
}

export function restoreDatabaseSnapshot(snapshot: Uint8Array): string {
  if (!SQL || !databasePath) throw new Error('La base de datos todavía no está inicializada.')
  flushPendingPersistence()
  if (!(snapshot instanceof Uint8Array) || snapshot.byteLength < 100 || snapshot.byteLength > 512 * 1024 * 1024) {
    throw new Error('La copia del catálogo tiene un tamaño inválido.')
  }

  let candidate: Database | null = null
  try {
    candidate = new SQL.Database(snapshot)
    const integrity = candidate.exec('PRAGMA integrity_check')
    const integrityValue = String(integrity[0]?.values?.[0]?.[0] ?? '')
    if (integrityValue.toLowerCase() !== 'ok') throw new Error('La copia de catálogo no superó la comprobación de integridad SQLite.')
    const required = ['assets', 'avatar_bases', 'asset_bases', 'stored_files', 'asset_files', 'settings', 'schema_migrations']
    const placeholders = required.map(() => '?').join(',')
    const statement = candidate.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN (${placeholders})`)
    let present: string[] = []
    try {
      statement.bind(required)
      while (statement.step()) present.push(String((statement.getAsObject() as { name?: unknown }).name ?? ''))
    } finally { statement.free() }
    const missing = required.filter((name) => !present.includes(name))
    if (missing.length) throw new Error(`La copia no pertenece a VRChat Asset Library. Faltan tablas: ${missing.join(', ')}.`)
    candidate.run('PRAGMA foreign_keys = ON;')

    // Keep the current machine's chosen disk and directory; these are not portable catalog metadata.
    const localSettingKeys = ['libraryRoot', 'libraryDriveId', 'libraryDriveLabel', 'libraryDriveRelativePath']
    const localSettings = queryAll<{ key: string; value: string }>(
      `SELECT key, value FROM settings WHERE key IN (${localSettingKeys.map(() => '?').join(',')})`, localSettingKeys
    )
    for (const key of localSettingKeys) candidate.run('DELETE FROM settings WHERE key = ?', [key])
    for (const setting of localSettings) candidate.run(
      'INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      [setting.key, setting.value]
    )

    const backupPath = `${databasePath}.pre-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.bak`
    const temporaryPath = `${databasePath}.restore.tmp`
    if (fs.existsSync(databasePath)) fs.copyFileSync(databasePath, backupPath)
    fs.writeFileSync(temporaryPath, Buffer.from(candidate.export()))
    try {
      fs.renameSync(temporaryPath, databasePath)
    } catch (error) {
      // Windows may not replace a destination file in some filesystem contexts.
      fs.rmSync(databasePath, { force: true })
      fs.renameSync(temporaryPath, databasePath)
    }
    database?.close()
    database = candidate
    candidate = null
    initSchema()
    migratePreviewBlobsToFiles()
    persist()
    return backupPath
  } catch (error) {
    candidate?.close()
    throw error
  }
}

export function closeDatabase(): void {
  if (!database) return
  flushPendingPersistence()
  database.close()
  database = null
}

export function getBackupPaths(): { database: string; previews: string } {
  return { database: databasePath, previews: previewDirectory }
}
