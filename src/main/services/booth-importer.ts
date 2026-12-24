import { randomUUID } from 'node:crypto'
import type { AssetCategory, BoothImportPreview, DetectedRequirement, RequirementKind, RequirementRelation } from '../../shared/types'
import { createPendingPageImportFromHtml, fetchPublicPageHtml } from './page-importer'
import { isAgeRestrictedBoothPublication } from '../../shared/content-safety'

type JsonRecord = Record<string, unknown>

type PendingBoothImport = BoothImportPreview & { createdAt: number }
const pendingImports = new Map<string, PendingBoothImport>()
let lastPageRequestAt = 0
const PAGE_REQUEST_INTERVAL_MS = 900
let boothPageQueue: Promise<void> = Promise.resolve()
const inFlightBoothPages = new Map<string, Promise<{ html: string; finalUrl: URL }>>()
const MAX_PAGE_BYTES = 5 * 1024 * 1024
const MAX_GALLERY_IMAGES = 20

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => { const point = Number(code); return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '�' })
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => { const point = parseInt(code, 16); return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '�' })
}

function cleanText(value: string): string {
  return decodeEntities(value
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const pattern = /([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(tag))) attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '')
  return attrs
}

function metaValues(html: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0])
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
    const content = attrs.content?.trim()
    if (key && content && !values.has(key)) values.set(key, content)
  }
  return values
}

function jsonLdObjects(html: string): JsonRecord[] {
  const found: JsonRecord[] = []
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(decodeEntities(match[1].trim())) as unknown
      const visit = (value: unknown): void => {
        if (Array.isArray(value)) { value.forEach(visit); return }
        if (!value || typeof value !== 'object') return
        const record = value as JsonRecord
        found.push(record)
        if (record['@graph']) visit(record['@graph'])
        if (record.itemListElement) visit(record.itemListElement)
      }
      visit(parsed)
    } catch { /* BOOTH puede incluir bloques JSON-LD no válidos; se continúan usando los metadatos HTML. */ }
  }
  return found
}

function personName(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return personName(value[0])
  if (value && typeof value === 'object') {
    const record = value as JsonRecord
    return String(record.name ?? record.alternateName ?? '').trim()
  }
  return ''
}

function flattenStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(flattenStrings)
  if (value && typeof value === 'object') {
    const record = value as JsonRecord
    if (typeof record.url === 'string') return [record.url]
    if (typeof record.contentUrl === 'string') return [record.contentUrl]
  }
  return []
}

/** Extract nested product-description containers without truncating at their first child div. */
function extractDescriptionContainers(html: string): string[] {
  const results: string[] = []
  for (const opening of html.matchAll(/<(div|section|article)\b[^>]*>/gi)) {
    const tag = opening[1].toLowerCase()
    const attrs = parseAttributes(opening[0])
    const marker = `${attrs.class ?? ''} ${attrs.id ?? ''}`
    if (!/(?:item-description|product-description|description|markdown)/i.test(marker)) continue

    const start = (opening.index ?? 0) + opening[0].length
    const tagPattern = new RegExp(`<\/?${tag}\\b[^>]*>`, 'gi')
    tagPattern.lastIndex = start
    let depth = 1
    let end = -1
    let token: RegExpExecArray | null
    while ((token = tagPattern.exec(html))) {
      const isClosing = /^<\//.test(token[0])
      const isSelfClosing = /\/\s*>$/.test(token[0])
      if (isClosing) depth -= 1
      else if (!isSelfClosing) depth += 1
      if (depth === 0) { end = token.index; break }
      if (depth > 80) break
    }
    if (end > start) {
      const value = cleanText(html.slice(start, end))
      if (value.length > 35) results.push(value)
    }
    if (results.length >= 8) break
  }
  return results
}

async function readResponseBodyLimited(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.body) throw new Error('El servidor no proporcionó contenido para leer.')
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
        throw new Error('La respuesta supera el límite de lectura permitido.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)), totalBytes)
}

function allowedBoothPageUrl(value: string): URL {
  let url: URL
  try { url = new URL(value.trim()) } catch { throw new Error('Pega una URL válida de un producto de BOOTH.') }
  const pageHost = url.hostname.toLowerCase()
  const isBoothHost = pageHost === 'booth.pm' || pageHost.endsWith('.booth.pm')
  if (url.protocol !== 'https:' || (url.port !== '' && url.port !== '443') || !isBoothHost) {
    throw new Error('Por ahora solo se admiten enlaces HTTPS de booth.pm.')
  }
  if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?items\/\d+\/?$/i.test(url.pathname)) {
    throw new Error('El enlace debe ser una página de producto, por ejemplo: https://booth.pm/en/items/6538026')
  }
  url.hash = ''
  url.search = ''
  return url
}

function allowedImageUrl(value: string, pageUrl: URL, productId: string): string | null {
  try {
    const url = new URL(value.replace(/\\\//g, '/'), pageUrl)
    if (url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase()
    if (!(host === 'booth.pximg.net' || host.endsWith('.booth.pximg.net'))) return null
    if (!url.pathname.includes(`/i/${productId}/`)) return null
    if (/\/c\/\d+x\d+_/i.test(url.pathname)) return null
    if (!/\.(?:jpe?g|png|webp)$/i.test(url.pathname)) return null
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch { return null }
}



function requirementContext(text: string, index: number, length: number): string {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1
  const lineEndRaw = text.indexOf('\n', index + length)
  const lineEnd = lineEndRaw < 0 ? text.length : lineEndRaw
  const currentLine = text.slice(lineStart, lineEnd).trim()
  const previousStart = lineStart > 0 ? text.lastIndexOf('\n', lineStart - 2) + 1 : 0
  const previousLine = lineStart > 0 ? text.slice(previousStart, lineStart).trim() : ''
  const nextEndRaw = text.indexOf('\n', lineEnd + 1)
  const nextLine = lineEnd < text.length ? text.slice(lineEnd + 1, nextEndRaw < 0 ? text.length : nextEndRaw).trim() : ''
  const prerequisiteLeadIn = /(?:以下|次の|下記).{0,90}(?:予め|事前に|インポート|導入)|(?:予め|事前に).{0,70}(?:インポート|導入|準備)|(?:インポート|導入).{0,50}(?:お済ませ|しておいて|してください|してくださいませ)/i
  const precedingLines = text.slice(0, lineStart).split('\n').map((line) => line.trim()).filter(Boolean).slice(-4)
  const preamble = [...precedingLines].reverse().find((line) => prerequisiteLeadIn.test(line)) ?? ''
  // Do not include the following line: a later sentence may describe a feature (e.g. VRC Constraint)
  // and incorrectly downgrade a separate SDK requirement immediately above it.
  const lines = [preamble, previousLine, currentLine].filter((line, position, all) => Boolean(line) && all.indexOf(line) === position)
  const joined = lines.join(' ').replace(/\s+/g, ' ').trim()
  if (joined.length > 30) return joined.slice(0, 420)

  const start = Math.max(0, index - 180)
  const end = Math.min(text.length, index + length + 220)
  return text.slice(start, end).replace(/\s+/g, ' ').trim().slice(0, 420)
}

function classifyRequirementContext(context: string): { relation: RequirementRelation; required: boolean | null; confidence: 'high' | 'medium' } {
  const testedOnly = /(?:以外|以外で).{0,35}(?:動作|使用|利用).{0,30}(?:確認しておりません|確認していません|確認されていません|未確認)|(?:only\s+tested\s+(?:on|with)|not\s+tested\s+outside|tested\s+only\s+with)/i.test(context)
  if (testedOnly) return { relation: 'tested-on', required: false, confidence: 'high' }

  const feature = /(?:使用しているので|使用しています|を使用|を利用|is\s+used|uses\s+)/i.test(context)
  if (feature) return { relation: 'feature', required: false, confidence: 'high' }

  const recommended = /\b(optional|optionally|recommended|recommend(?:ed)?|not\s+required|not\s+necessary)\b|任意|推奨|なくても|不要|推奨環境/i.test(context)
  if (recommended) return { relation: 'recommended', required: false, confidence: 'high' }

  const required = /\b(required|requires?|must\s+(?:be\s+)?(?:installed|used)|need(?:s|ed)?\s+to\s+install|needed|dependency|depend(?:s|ing)?\s+on)\b|必須|必要|導入必須|必要です|必要となります|ご使用ください|使用してください|インポートしてください|導入してください|お済ませください|予めインポート|事前にインポート|インポートしておいて/i.test(context)
  if (required) return { relation: 'required', required: true, confidence: 'high' }
  return { relation: 'mentioned', required: null, confidence: 'medium' }
}

function versionNearRequirement(text: string, index: number, length: number): string | null {
  const afterRaw = text.slice(index + length, index + length + 90)
  // A period is part of semantic versions such as 3.70 and 2022.3.22f1.
  const afterBoundary = /(?:[!?。;\n])/u.exec(afterRaw)
  const after = afterBoundary ? afterRaw.slice(0, afterBoundary.index) : afterRaw
  const afterMatch = /(?:version\s*|バージョン\s*)?v?([0-9]+\.[0-9]+(?:\.[0-9]+)?(?:f\d+)?(?:[a-z]\d+)?)\s*(以降|以上|以後|or\s+later|and\s+later)?/i.exec(after)
  if (afterMatch) return `${afterMatch[1]}${afterMatch[2] ? '+' : ''}`
  const beforeRaw = text.slice(Math.max(0, index - 90), index)
  const beforeParts = beforeRaw.split(/[.!?。;\n]/u)
  const before = beforeParts[beforeParts.length - 1] ?? beforeRaw
  const beforeMatch = /v?([0-9]+\.[0-9]+(?:\.[0-9]+)?(?:f\d+)?(?:[a-z]\d+)?)\s*$/i.exec(before)
  return beforeMatch?.[1] ?? null
}

const REQUIREMENT_DEFINITIONS: Array<{ key: string; name: string; kind: RequirementKind; patterns: RegExp[] }> = [
  { key: 'liltoon', name: 'lilToon', kind: 'shader', patterns: [/lil\s*toon/i, /liltoon/i] },
  { key: 'poiyomi', name: 'Poiyomi Toon Shader', kind: 'shader', patterns: [/poiyomi(?:\s+toon)?(?:\s+shader)?/i, /poi\s+shader/i] },
  { key: 'modular-avatar', name: 'Modular Avatar', kind: 'avatar-tool', patterns: [/modular\s*avatar/i, /modularavatar/i, /nadena\.dev\.modular-avatar/i] },
  { key: 'vrcfury', name: 'VRCFury', kind: 'avatar-tool', patterns: [/vrc\s*fury/i, /vrcfury/i] },
  { key: 'ndmf', name: 'Non-Destructive Modular Framework (NDMF)', kind: 'framework', patterns: [/\bndmf\b/i, /non[- ]destructive\s+modular\s+framework/i] },
  { key: 'vrchat-sdk-avatars', name: 'VRChat SDK - Avatars', kind: 'sdk', patterns: [/vrchat\s*sdk(?:\s*[-:]?\s*avatars?)?/i, /vrcsdk\s*3/i, /sdk\s*3\s*avatars?/i] },
  { key: 'vrcquesttools', name: 'VRCQuestTools', kind: 'avatar-tool', patterns: [/vrc\s*quest\s*tools?/i, /vrcquesttools?/i] },
  { key: 'audiolink', name: 'AudioLink', kind: 'plugin', patterns: [/audio\s*link/i, /audiolink/i] },
  { key: 'gesture-manager', name: 'Gesture Manager', kind: 'avatar-tool', patterns: [/gesture\s*manager/i] },
  { key: 'vrc-physbones', name: 'VRChat PhysBones', kind: 'sdk', patterns: [/vrc\s*physbones?/i, /physbones?/i] },
  { key: 'dynamic-bone', name: 'Dynamic Bone', kind: 'plugin', patterns: [/dynamic\s*bones?/i] },
  { key: 'final-ik', name: 'Final IK', kind: 'plugin', patterns: [/final\s*ik/i] },
  { key: 'vrm-converter-vrc', name: 'VRM Converter for VRChat', kind: 'plugin', patterns: [/vrm\s*converter(?:\s*for\s*vrchat)?/i] },
  // VRC Constraint is a Unity/VRChat component used by the asset, not a separate package to install.
  { key: 'vrc-constraint-feature', name: 'VRC Constraint', kind: 'feature', patterns: [/vrc\s*constraint/i, /vrcconstraint/i, /vrcコンストレイント/i] }
]

function extractRequirements(description: string): DetectedRequirement[] {
  const source = description.replace(/\r/g, '\n').normalize('NFKC')
  const found = new Map<string, DetectedRequirement>()
  for (const definition of REQUIREMENT_DEFINITIONS) {
    let best: RegExpExecArray | null = null
    for (const pattern of definition.patterns) {
      pattern.lastIndex = 0
      const candidate = pattern.exec(source)
      if (candidate && (!best || candidate.index < best.index)) best = candidate
    }
    if (!best) continue
    const context = requirementContext(source, best.index, best[0].length)
    const classification = definition.kind === 'feature'
      ? { relation: 'feature' as const, required: false, confidence: 'high' as const }
      : classifyRequirementContext(context)
    const version = definition.kind === 'feature' ? null : versionNearRequirement(source, best.index, best[0].length)
    found.set(definition.key, {
      key: definition.key,
      name: definition.name,
      kind: definition.kind,
      required: classification.required,
      relation: classification.relation,
      version,
      evidence: context,
      confidence: classification.confidence
    })
  }

  // Unity versions in Japanese BOOTH descriptions are often written without spaces.
  const unityMatches = [...source.matchAll(/unity\s*(?:editor\s*)?(20\d{2}\.\d+(?:\.\d+)?f\d*)/gi)]
  if (unityMatches.length) {
    const match = unityMatches[0]
    const version = match[1]
    const context = requirementContext(source, match.index ?? 0, match[0].length)
    const testedOnly = /(?:以外|以外で).{0,35}(?:動作|使用).{0,30}(?:確認しておりません|確認していません|未確認)|(?:only\s+tested\s+(?:on|with)|not\s+tested\s+outside)/i.test(context)
    const classification = testedOnly
      ? { relation: 'tested-on' as const, required: false, confidence: 'high' as const }
      : classifyRequirementContext(context)
    found.set('unity-editor', {
      key: 'unity-editor', name: 'Unity Editor', kind: 'unity',
      required: classification.required, relation: classification.relation, version,
      evidence: context, confidence: classification.confidence
    })
  }

  return [...found.values()].sort((a, b) => Number(b.relation === 'required') - Number(a.relation === 'required') || a.name.localeCompare(b.name))
}

const BASE_NAME_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: 'Shinano', aliases: ['しなの', 'シナノ', '信濃', 'Shinano'] },
  { canonical: 'Miltina', aliases: ['ミルティナ', 'ミルテイナ', 'ミルティーナ', 'ミルティーナ', 'Miltina'] },
  { canonical: 'Kikyo', aliases: ['桔梗', 'ききょう', 'キキョウ', 'Kikyo'] },
  { canonical: 'Manuka', aliases: ['マヌカ', 'Manuka'] },
  { canonical: 'Selestia', aliases: ['セレスティア', 'Selestia'] },
  { canonical: 'Shinra', aliases: ['森羅', 'しんら', 'シンラ', 'Shinra'] },
  { canonical: 'Rindo', aliases: ['竜胆', 'りんどう', 'リンドウ', 'Rindo'] },
  { canonical: 'Moe', aliases: ['萌', 'もえ', 'モエ', 'Moe'] },
  { canonical: 'Airi', aliases: ['愛莉', 'あいり', 'アイリ', 'Airi'] }
]

export function suggestCanonicalBaseName(title: string): string | null {
  const normalized = title.normalize('NFKC').toLocaleLowerCase()
  for (const entry of BASE_NAME_ALIASES) {
    if (entry.aliases.some((alias) => normalized.includes(alias.normalize('NFKC').toLocaleLowerCase()))) return entry.canonical
  }
  return null
}

function suggestCategory(title: string, description: string): AssetCategory {
  const detect = (value: string): AssetCategory | null => {
    const text = value.toLowerCase()
    if (/\b(shoes?|boots?|heels?|sneakers?)\b|靴|シューズ|ブーツ|ヒール/.test(text)) return 'Zapatos'
    if (/\b(hair|hairstyle|wig|bangs)\b|髪型|ヘア|ウィッグ/.test(text)) return 'Cabello'
    if (/\b(accessor(?:y|ies)|headphones|glasses|jewelry|bag|ribbon)\b|アクセサリー|イヤリング|眼鏡|メガネ|帽子|バッグ|リボン|ネックレス/.test(text)) return 'Accesorios'
    if (/\b(clothes?|clothing|outfit|dress|shirt|hoodie|jacket|uniform|costume)\b|衣装|服|ドレス|ワンピース|シャツ|パーカー|ジャケット|制服|コスチューム/.test(text)) return 'Ropa'
    if (/\b(texture|textures|material|shader)\b|テクスチャ|マテリアル|シェーダー/.test(text)) return 'Texturas'
    return null
  }
  // The product title is a better signal for the primary item type than its
  // description, which often lists included texture/FBX/Unity files.
  return detect(title) ?? detect(description) ?? 'Otros'
}

function suggestFormat(description: string): string {
  const text = description.toLowerCase()
  const formats = ['unitypackage', 'fbx', 'blend', 'vrm', 'zip', 'psd', 'png']
    .filter((format) => format === 'unitypackage' ? /unity\s*package|\.unitypackage\b/i.test(text) : new RegExp(`\\.${format}\\b|\\b${format}\\b`, 'i').test(text))
    .map((format) => format === 'unitypackage' ? 'Unity Package' : format.toUpperCase())
  return Array.from(new Set(formats)).join(' / ') || 'Sin especificar'
}

export function parseBoothProductHtml(html: string, pageUrlValue: string): Omit<BoothImportPreview, 'token'> {
  const pageUrl = allowedBoothPageUrl(pageUrlValue)
  const productId = pageUrl.pathname.match(/\/items\/(\d+)/i)?.[1]
  if (!productId) throw new Error('No se pudo identificar el número de producto de BOOTH.')

  const metas = metaValues(html)
  const jsonObjects = jsonLdObjects(html)
  const product = jsonObjects.find((item) => {
    const type = item['@type']
    return (Array.isArray(type) ? type : [type]).some((entry) => String(entry).toLowerCase() === 'product')
  }) ?? jsonObjects[0] ?? {}

  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? ''
  // Prefer the page's current social/visible title over JSON-LD. BOOTH may leave
  // stale Product JSON-LD behind when a localized title is rendered in the page metadata.
  const rawTitle = [metas.get('og:title'), metas.get('twitter:title'), cleanText(heading), product.name, cleanText(titleTag)].map((value) => String(value ?? '').trim()).find(Boolean) ?? ''
  const title = cleanText(rawTitle).replace(/\s*[|｜]\s*BOOTH\s*$/i, '').trim().slice(0, 180)
  if (!title) throw new Error('BOOTH respondió, pero no pude detectar el nombre del producto. Puedes registrar la ficha manualmente.')

  let creator = personName(product.author) || personName(product.brand) || personName(product.seller)
  let creatorUrl = ''
  for (const match of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)) {
    const attrs = parseAttributes(match[0].slice(0, match[0].indexOf('>') + 1))
    const href = attrs.href
    if (!href) continue
    try {
      const link = new URL(href, pageUrl)
      if (link.protocol !== 'https:' || link.hostname === 'booth.pm' || !link.hostname.endsWith('.booth.pm')) continue
      const label = cleanText(match[0].replace(/^<a\b[^>]*>/i, '').replace(/<\/a>$/i, ''))
      if (label.length > 1 && label.length < 100 && !/^(follow|message|cart|sign in)$/i.test(label)) {
        creator = creator || label
        creatorUrl = link.origin
        break
      }
    } catch { /* ignorar enlaces malformados */ }
  }
  if (!creator) creator = 'Creador no especificado'

  const descriptionBlocks = extractDescriptionContainers(html)
  const jsonDescription = typeof product.description === 'string' ? cleanText(product.description) : ''
  const description = (descriptionBlocks.sort((a, b) => b.length - a.length)[0]
    || jsonDescription
    || cleanText(metas.get('og:description') ?? metas.get('description') ?? metas.get('twitter:description') ?? '')).slice(0, 24000)

  // Do not expose or import BOOTH publications carrying explicit age-restricted signals.
  if (isAgeRestrictedBoothPublication(html, title, description, typeof product.contentRating === 'string' ? product.contentRating : '')) {
    throw new Error('Esta publicación tiene una clasificación de contenido restringido y no está disponible en el catálogo apto para todas las edades.')
  }

  const imageCandidates: string[] = []
  const ogImage = metas.get('og:image') || metas.get('twitter:image') || ''
  if (ogImage) imageCandidates.push(ogImage)
  for (const image of flattenStrings(product.image)) imageCandidates.push(image)
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0])
    for (const key of ['src', 'data-src', 'data-original', 'data-lazy-src']) if (attrs[key]) imageCandidates.push(attrs[key])
    if (attrs.srcset) imageCandidates.push(...attrs.srcset.split(',').map((part) => part.trim().split(/\s+/)[0]))
  }
  // BOOTH embeds some gallery URLs in script data rather than visible img tags.
  for (const match of html.matchAll(/(?:https?:)?(?:\\\/\\\/|\/\/)[^"'\s<>\\]+/g)) imageCandidates.push(match[0].replace(/\\\//g, '/'))

  const imageUrls: string[] = []
  const seen = new Set<string>()
  for (const candidate of imageCandidates) {
    const url = allowedImageUrl(decodeEntities(candidate), pageUrl, productId)
    if (url && !seen.has(url)) { seen.add(url); imageUrls.push(url) }
    if (imageUrls.length >= MAX_GALLERY_IMAGES) break
  }

  const sourceUrl = pageUrl.toString().replace(/\/$/, '')
  return {
    sourceUrl,
    productId,
    title,
    canonicalNameSuggestion: suggestCanonicalBaseName(title),
    creator,
    creatorUrl: creatorUrl || null,
    description,
    coverUrl: imageUrls[0] ?? null,
    imageUrls,
    categorySuggestion: suggestCategory(title, description),
    formatSuggestion: suggestFormat(`${title} ${description}`),
    requirements: extractRequirements(description)
  }
}

async function fetchBoothPage(initialUrl: URL): Promise<{ html: string; finalUrl: URL }> {
  // React can issue the same preview twice (for example after reopening a modal).
  // Reuse an in-flight request for the same canonical URL and queue other BOOTH
  // pages instead of rejecting them with a user-facing "already in progress" error.
  const requestKey = initialUrl.toString().replace(/\/$/, '').toLowerCase()
  const existing = inFlightBoothPages.get(requestKey)
  if (existing) return existing

  const request = boothPageQueue.then(async () => {
    const wait = PAGE_REQUEST_INTERVAL_MS - (Date.now() - lastPageRequestAt)
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    const isBoothHost = (hostname: string) => hostname === 'booth.pm' || hostname.endsWith('.booth.pm')
    const result = await fetchPublicPageHtml(initialUrl.toString(), isBoothHost)
    lastPageRequestAt = Date.now()
    return result
  })
  inFlightBoothPages.set(requestKey, request)
  boothPageQueue = request.then(() => undefined, () => undefined)
  try {
    return await request
  } finally {
    if (inFlightBoothPages.get(requestKey) === request) inFlightBoothPages.delete(requestKey)
  }
}

/**
 * Fetches a public BOOTH listing or product page through the shared, polite
 * request queue. Requests never carry a signed-in session or adult-content
 * cookies, and redirects are restricted to BOOTH hosts.
 */
export async function fetchBoothPublicPage(value: string): Promise<{ html: string; finalUrl: URL }> {
  let url: URL
  try { url = new URL(value) } catch { throw new Error('La dirección del catálogo BOOTH no es válida.') }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== 'https:' || (url.port && url.port !== '443') || !(host === 'booth.pm' || host.endsWith('.booth.pm'))) {
    throw new Error('El catálogo solo puede consultar páginas HTTPS públicas de BOOTH.')
  }
  if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:browse\/[^/]+|search|items\/\d+)\/?$/i.test(url.pathname)) {
    throw new Error('La dirección no corresponde a una página pública de catálogo o producto de BOOTH.')
  }
  url.hash = ''
  return fetchBoothPage(url)
}

export async function previewBoothProduct(urlValue: string): Promise<BoothImportPreview> {
  const url = allowedBoothPageUrl(urlValue)
  for (const [token, entry] of pendingImports) if (Date.now() - entry.createdAt > 20 * 60 * 1000) pendingImports.delete(token)
  if (pendingImports.size > 20) pendingImports.delete(pendingImports.keys().next().value as string)
  const { html, finalUrl } = await fetchBoothPage(url)
  const parsed = parseBoothProductHtml(html, finalUrl.toString())
  let pageAnalysisPreview: ReturnType<typeof createPendingPageImportFromHtml> | null = null
  try { pageAnalysisPreview = createPendingPageImportFromHtml(html, finalUrl.toString()) } catch { /* La ficha BOOTH sigue disponible aunque no haya texto genérico suficiente para Gemini. */ }
  const token = randomUUID()
  const result: PendingBoothImport = { ...parsed, token, createdAt: Date.now() }
  pendingImports.set(token, result)
  return {
    token,
    sourceUrl: result.sourceUrl,
    productId: result.productId,
    title: result.title,
    canonicalNameSuggestion: result.canonicalNameSuggestion,
    creator: result.creator,
    creatorUrl: result.creatorUrl,
    description: result.description,
    coverUrl: result.coverUrl,
    imageUrls: result.imageUrls,
    categorySuggestion: result.categorySuggestion,
    formatSuggestion: result.formatSuggestion,
    requirements: result.requirements,
    pageImportToken: pageAnalysisPreview?.token ?? null,
    pageContentCharacters: pageAnalysisPreview?.contentCharacters ?? 0,
    pageSectionCount: pageAnalysisPreview?.sectionCount ?? 0,
    pageExtractedImageCount: pageAnalysisPreview?.imageCount ?? 0,
    pageExtractedLinkCount: pageAnalysisPreview?.linkCount ?? 0,
    pageContentTruncated: pageAnalysisPreview?.contentTruncated ?? false,
    pageReadWarnings: pageAnalysisPreview?.warnings ?? []
  }
}

export function getPendingBoothImport(token: string): BoothImportPreview {
  const result = pendingImports.get(token)
  if (!result || Date.now() - result.createdAt > 20 * 60 * 1000) {
    pendingImports.delete(token)
    throw new Error('La vista previa de BOOTH expiró. Vuelve a analizar el enlace.')
  }
  return result
}

export function clearPendingBoothImport(token: string): void {
  pendingImports.delete(token)
}
