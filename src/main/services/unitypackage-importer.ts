import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import type { AssetCategory, DetectedRequirement, UnityPackageCandidate, UnityPackagePreview } from '../../shared/types'

const MAX_COMPRESSED_BYTES = 300 * 1024 * 1024
const MAX_UNCOMPRESSED_BYTES = 900 * 1024 * 1024
const MAX_TAR_ENTRIES = 40_000
const MAX_PATHS_FOR_ANALYSIS = 1_600
const MAX_TEXT_EVIDENCE = 36_000
const PENDING_TTL_MS = 30 * 60 * 1000

interface TarMember {
  name: string
  data: Buffer
  size: number
}
interface PackagePathRecord {
  path: string
  size: number
  metaText: string
  assetText: string
  previewBytes: number
}
interface PendingPackage {
  filePath: string
  createdAt: number
  preview: UnityPackagePreview
  evidenceText: string
}

const pendingPackages = new Map<string, PendingPackage>()

function readTarNumber(field: Buffer): number {
  const raw = field.toString('ascii').replace(/\0.*$/s, '').trim()
  if (!raw) return 0
  if (field[0] & 0x80) {
    let value = BigInt(field[0] & 0x7f)
    for (let index = 1; index < field.length; index += 1) value = (value << 8n) | BigInt(field[index])
    return Number(value)
  }
  const parsed = Number.parseInt(raw.replace(/[^0-7]/g, ''), 8)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function parsePax(data: Buffer): Record<string, string> {
  const output: Record<string, string> = {}
  let offset = 0
  const text = data.toString('utf8')
  while (offset < text.length) {
    const space = text.indexOf(' ', offset)
    if (space < 0) break
    const length = Number.parseInt(text.slice(offset, space), 10)
    if (!Number.isFinite(length) || length <= 0 || offset + length > text.length) break
    const record = text.slice(space + 1, offset + length).replace(/\n$/, '')
    const equals = record.indexOf('=')
    if (equals > 0) output[record.slice(0, equals)] = record.slice(equals + 1)
    offset += length
  }
  return output
}

function parseTar(buffer: Buffer): TarMember[] {
  const members: TarMember[] = []
  let offset = 0
  let longName = ''
  let paxPath = ''
  let globalPaxPath = ''

  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '')
    const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/s, '')
    const rawName = prefix ? `${prefix}/${name}` : name
    const size = readTarNumber(header.subarray(124, 136))
    const type = String.fromCharCode(header[156] || 48)
    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (!Number.isSafeInteger(size) || size < 0 || dataEnd > buffer.length) throw new Error('El archivo UnityPackage está incompleto o contiene una entrada TAR inválida.')
    const data = buffer.subarray(dataStart, dataEnd)

    if (type === 'L') longName = data.toString('utf8').replace(/\0.*$/s, '').trim()
    else if (type === 'x') {
      const pax = parsePax(data)
      paxPath = pax.path ?? paxPath
    } else if (type === 'g') {
      const pax = parsePax(data)
      globalPaxPath = pax.path ?? globalPaxPath
    } else if (type !== '5' && type !== '2') {
      const memberName = (paxPath || longName || globalPaxPath || rawName).replace(/\\/g, '/').replace(/^\.\//, '')
      members.push({ name: memberName, data, size })
      if (members.length > MAX_TAR_ENTRIES) throw new Error('El paquete contiene demasiadas entradas para analizarlo de forma segura.')
      paxPath = ''
      longName = ''
    }
    offset = dataStart + Math.ceil(size / 512) * 512
  }
  return members
}

function safePackagePath(value: string): string {
  return value.slice(0, 2048).replace(/\\/g, '/').replace(/^\/+/, '').replace(/\0/g, '').split('/').filter((part) => part && part !== '.' && part !== '..').join('/').slice(0, 600)
}

function guessCategory(paths: string[]): AssetCategory {
  const text = paths.join(' ').toLocaleLowerCase('en')
  if (/shoe|shoes|boot|boots|heel|sneaker|sandal|靴/.test(text)) return 'Zapatos'
  if (/hair|hairstyle|bangs|ponytail|髪/.test(text)) return 'Cabello'
  if (/accessor|earring|necklace|glasses|ribbon|bag|hat|bow|jewel/.test(text)) return 'Accesorios'
  if (/cloth|clothes|clothing|dress|outfit|shirt|skirt|pants|jacket|sleeve|uniform|衣装|服/.test(text)) return 'Ropa'
  // Texture folders are common inside almost every package; check them after
  // product-category paths so they do not override an outfit/accessory guess.
  if (/texture|textures|material|normalmap|albedo|roughness|mask|matcap/.test(text)) return 'Texturas'
  return 'Otros'
}

function cleanPackageName(value: string): string {
  return path.basename(value, path.extname(value)).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Nuevo recurso Unity'
}

function looksLikeText(data: Buffer): boolean {
  if (!data.length) return false
  const sample = data.subarray(0, Math.min(data.length, 4096))
  let printable = 0
  for (const byte of sample) if (byte === 9 || byte === 10 || byte === 13 || (byte >= 32 && byte < 127) || byte >= 194) printable += 1
  return printable / sample.length > 0.82
}

function fileExtension(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase()
  return extension || '(sin extensión)'
}

export function inspectUnityPackage(filePathValue: string): { preview: UnityPackagePreview; evidenceText: string } {
  const filePath = path.resolve(filePathValue)
  if (!fs.existsSync(filePath)) throw new Error('No se encontró el archivo seleccionado.')
  const stat = fs.statSync(filePath)
  if (!stat.isFile() || stat.size < 32) throw new Error('El archivo seleccionado está vacío o no se pudo abrir como un UnityPackage válido.')
  if (stat.size > MAX_COMPRESSED_BYTES) throw new Error('El UnityPackage supera el límite de 300 MB para el análisis inicial.')
  if (path.extname(filePath).toLowerCase() !== '.unitypackage') throw new Error('Selecciona un archivo con extensión .unitypackage.')

  const compressed = fs.readFileSync(filePath)
  let tarBuffer: Buffer
  try {
    tarBuffer = compressed[0] === 0x1f && compressed[1] === 0x8b
      ? gunzipSync(compressed, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })
      : compressed
  } catch (error) {
    if (error instanceof Error && /maxOutputLength|larger than/i.test(error.message)) throw new Error('El contenido descomprimido supera el límite seguro de 900 MB.')
    throw new Error('No se pudo abrir el UnityPackage. Comprueba que no esté dañado y que sea un paquete Unity válido.')
  }
  if (tarBuffer.length > MAX_UNCOMPRESSED_BYTES) throw new Error('El contenido descomprimido supera el límite seguro de 900 MB.')
  const members = parseTar(tarBuffer)
  const records = new Map<string, { pathname: string; metaText: string; assetText: string; companionFiles: string[]; previewBytes: number }>()
  for (const member of members) {
    const parts = member.name.split('/').filter(Boolean)
    if (parts.length < 2) continue
    const guid = parts[0]
    const leaf = parts.slice(1).join('/').toLowerCase()
    if (!/^[a-f0-9-]{16,64}$/i.test(guid)) continue
    const current = records.get(guid) ?? { pathname: '', metaText: '', assetText: '', companionFiles: [], previewBytes: 0 }
    if (leaf === 'pathname') current.pathname = safePackagePath(member.data.toString('utf8').trim())
    else if (leaf === 'asset.meta' && member.size <= 24_000 && looksLikeText(member.data)) current.metaText = member.data.toString('utf8').slice(0, 12_000)
    else if (leaf === 'preview.png') current.previewBytes = member.size
    else if (leaf === 'asset') {
      current.companionFiles.push('asset')
      // Unity often serializes .prefab/.mat/.asset content as readable YAML.
      // Inspect only small text payloads; never execute or upload binary asset data.
      if (member.size > 0 && member.size <= 96_000 && looksLikeText(member.data)) current.assetText = member.data.toString('utf8').slice(0, 48_000)
    }
    records.set(guid, current)
  }

  const packageRecords: PackagePathRecord[] = [...records.values()]
    .filter((record) => record.pathname)
    .map((record) => ({ path: record.pathname, size: 0, metaText: record.metaText, assetText: record.assetText, previewBytes: record.previewBytes }))
  if (!packageRecords.length) throw new Error('No se encontraron entradas «pathname» dentro del paquete. Puede que no sea un UnityPackage estándar o que esté dañado.')

  const paths = packageRecords.map((record) => record.path)
  const uniquePaths = [...new Set(paths)].sort((a, b) => a.localeCompare(b, 'en'))
  const extensionCounts = new Map<string, number>()
  const folderCounts = new Map<string, number>()
  for (const itemPath of uniquePaths) {
    const extension = fileExtension(itemPath)
    extensionCounts.set(extension, (extensionCounts.get(extension) ?? 0) + 1)
    const parts = itemPath.split('/')
    const assetIndex = parts.findIndex((part) => part.toLowerCase() === 'assets')
    const start = assetIndex >= 0 ? assetIndex + 1 : Math.max(0, parts.length - 2)
    if (parts.length > start + 1) {
      const root = parts.slice(0, Math.min(start + 2, parts.length - 1)).join('/')
      if (root) folderCounts.set(root, (folderCounts.get(root) ?? 0) + 1)
    }
  }

  const roots = [...folderCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, count]) => ({ name, count }))
  const extensionSummary = [...extensionCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([extension, count]) => ({ extension, count }))
  const textEvidence: string[] = []
  let evidenceCharacters = 0
  const appendEvidence = (value: string) => {
    const remaining = MAX_TEXT_EVIDENCE - evidenceCharacters
    if (remaining <= 0) return
    const clipped = value.slice(0, remaining)
    if (!clipped) return
    textEvidence.push(clipped)
    evidenceCharacters += clipped.length
  }
  for (const record of packageRecords) {
    if (evidenceCharacters >= MAX_TEXT_EVIDENCE) break
    if (record.metaText) {
      const lines = record.metaText.split(/\r?\n/).filter((line) => /shader|guid:|assembly|script|package|version|label|texture|material|bundle|author|creator/i.test(line)).slice(0, 12)
      if (lines.length) appendEvidence(`Entrada asset.meta de ${record.path}\n${lines.join('\n')}`)
    }
    if (record.assetText && evidenceCharacters < MAX_TEXT_EVIDENCE) {
      const lines = record.assetText.split(/\r?\n/).filter((line) => /shader|poiyomi|lil.?toon|modular.?avatar|vrcfury|vrc.?sdk|vrchat|ndmf|m_Name:|m_Shader|m_Script|guid:|package|version/i.test(line)).slice(0, 14)
      if (lines.length) appendEvidence(`${record.path} (texto del asset)\n${lines.join('\n')}`)
    }
  }
  // Also summarize small documentation/configuration payloads without executing or extracting them.
  const docs = members.filter((member) => /(?:readme|license|manifest|package\.json|\.asmdef$|\.txt$|\.md$)/i.test(member.name) && member.size > 0 && member.size <= 16_000 && looksLikeText(member.data)).slice(0, 16)
  for (const doc of docs) {
    if (evidenceCharacters >= MAX_TEXT_EVIDENCE) break
    appendEvidence(`${doc.name}\n${doc.data.toString('utf8').slice(0, 3000)}`)
  }

  const categorySuggestion = guessCategory(uniquePaths)
  const previewBase = {
    token: randomUUID(),
    fileName: path.basename(filePath),
    sizeBytes: stat.size,
    totalEntries: members.length,
    pathCount: uniquePaths.length,
    folderCount: roots.length,
    detectedRoots: roots,
    extensionCounts: extensionSummary,
    samplePaths: uniquePaths.slice(0, MAX_PATHS_FOR_ANALYSIS),
    categorySuggestion,
    warnings: [
      'El análisis inspecciona nombres de rutas y metadatos; no ejecuta scripts ni importa contenido en Unity.',
      'La compatibilidad con avatares solo se confirma cuando existe evidencia suficiente en nombres, rutas o documentación.'
    ]
  }
  const preview: UnityPackagePreview = { ...previewBase, suggestedCandidate: buildHeuristicUnityPackageCandidate(previewBase as UnityPackagePreview) }
  return { preview, evidenceText: textEvidence.join('\n\n').slice(0, MAX_TEXT_EVIDENCE) }
}

export function createPendingUnityPackage(filePath: string): UnityPackagePreview {
  for (const [token, pending] of pendingPackages) if (Date.now() - pending.createdAt > PENDING_TTL_MS) pendingPackages.delete(token)
  const inspected = inspectUnityPackage(filePath)
  const preview = inspected.preview
  pendingPackages.set(preview.token, { filePath: path.resolve(filePath), createdAt: Date.now(), preview, evidenceText: inspected.evidenceText })
  return preview
}

export function getPendingUnityPackage(token: string): PendingPackage {
  const pending = pendingPackages.get(token)
  if (!pending || Date.now() - pending.createdAt > PENDING_TTL_MS) {
    pendingPackages.delete(token)
    throw new Error('La vista previa del UnityPackage expiró. Selecciona el archivo nuevamente.')
  }
  return pending
}

export function completePendingUnityPackage(token: string): string {
  const pending = getPendingUnityPackage(token)
  pendingPackages.delete(token)
  return pending.filePath
}

export function discardPendingUnityPackage(token: string): void {
  pendingPackages.delete(token)
}

export function buildHeuristicUnityPackageCandidate(preview: UnityPackagePreview): UnityPackageCandidate {
  const pathValues = preview.samplePaths
  const name = cleanPackageName(preview.fileName)
  return {
    id: randomUUID(),
    entityType: 'asset',
    name,
    creator: '',
    description: `Importado desde ${preview.fileName}. El paquete contiene ${preview.pathCount} rutas de contenido y ${preview.totalEntries} entradas TAR. Revisa la compatibilidad y los requisitos antes de guardarlo.`,
    category: preview.categorySuggestion,
    compatibleBaseNames: [],
    requirements: [],
    evidence: pathValues.slice(0, 12),
    confidence: 'low'
  }
}

export function validateUnityPackageCandidate(raw: UnityPackageCandidate): UnityPackageCandidate {
  const categories: AssetCategory[] = ['Ropa', 'Zapatos', 'Accesorios', 'Cabello', 'Texturas', 'Otros']
  const allowedKinds = new Set(['shader', 'avatar-tool', 'sdk', 'framework', 'unity', 'plugin', 'feature', 'other'])
  const allowedRelations = new Set(['required', 'recommended', 'tested-on', 'feature', 'mentioned'])
  const maxNameLength = raw.entityType === 'base' ? 48 : 180
  const name = String(raw.name ?? '').trim().slice(0, maxNameLength)
  if (name.length < 2) throw new Error('Cada elemento debe tener un nombre de al menos 2 caracteres.')
  const requirements: DetectedRequirement[] = (Array.isArray(raw.requirements) ? raw.requirements : []).slice(0, 40).flatMap((item) => {
    const requirementName = String(item?.name ?? '').trim().slice(0, 120)
    if (!requirementName) return []
    const key = String(item.key ?? requirementName.toLowerCase().replace(/[^a-z0-9]+/g, '-')).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 80)
    if (!key) return []
    const relation = allowedRelations.has(item.relation ?? '') ? item.relation : (item.required === true ? 'required' : item.required === false ? 'recommended' : 'mentioned')
    return [{ key, name: requirementName, kind: allowedKinds.has(item.kind) ? item.kind : 'other', required: typeof item.required === 'boolean' ? item.required : null, relation, version: item.version ? String(item.version).slice(0, 80) : null, evidence: String(item.evidence ?? '').slice(0, 500), confidence: item.confidence === 'high' ? 'high' as const : 'medium' as const }]
  })
  return {
    id: String(raw.id || randomUUID()).slice(0, 80),
    entityType: raw.entityType === 'base' ? 'base' : 'asset',
    name,
    creator: String(raw.creator ?? '').trim().slice(0, 120),
    description: String(raw.description ?? '').slice(0, 12_000),
    category: categories.includes(raw.category) ? raw.category : 'Otros',
    compatibleBaseNames: Array.isArray(raw.compatibleBaseNames) ? raw.compatibleBaseNames.map((value) => String(value).trim().slice(0, 120)).filter(Boolean).slice(0, 20) : [],
    requirements,
    evidence: Array.isArray(raw.evidence) ? raw.evidence.map((value) => String(value).slice(0, 260)).filter(Boolean).slice(0, 20) : [],
    confidence: raw.confidence === 'high' || raw.confidence === 'medium' ? raw.confidence : 'low'
  }
}

export function sanitizeUnityPackageAnalysis(candidates: UnityPackageCandidate[]): UnityPackageCandidate[] {
  return (Array.isArray(candidates) ? candidates : []).slice(0, 20).map(validateUnityPackageCandidate)
}

export function resolveUnityPackageCompatibleBaseIds(
  input: { baseIds?: unknown; baseCandidateIds?: unknown },
  createdBaseIds: Map<string, number>
): number[] {
  const existingBaseIds = Array.isArray(input.baseIds)
    ? input.baseIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)
    : []
  const packageBaseIds = Array.isArray(input.baseCandidateIds)
    ? input.baseCandidateIds.map((id) => {
        if (typeof id !== 'string') return undefined
        const resolved = createdBaseIds.get(id)
        if (!resolved) throw new Error('Una de las bases del paquete no se pudo registrar. Vuelve a revisar la selección.')
        return resolved
      }).filter((id): id is number => Number.isSafeInteger(id))
    : []
  return [...new Set([...existingBaseIds, ...packageBaseIds])]
}
