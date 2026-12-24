import { randomUUID } from 'node:crypto'
import dns from 'node:dns'
import https from 'node:https'
import net from 'node:net'
import type { IncomingMessage } from 'node:http'
import type { AssetCategory, PageImageCandidate, PageImportPreview, PageLinkCandidate } from '../../shared/types'

export interface ExtractedPageData extends Omit<PageImportPreview, 'images'> {
  pageText: string
  downloadCandidates: string[]
  imageCandidates: PageImageCandidate[]
  linkCandidates: PageLinkCandidate[]
  contentTruncated: boolean
}

const pendingPages = new Map<string, { createdAt: number; data: ExtractedPageData }>()
const MAX_PAGE_BYTES = 5 * 1024 * 1024
const MAX_PAGE_TEXT = 240_000
const PAGE_TIMEOUT_MS = 25_000
const MAX_REDIRECTS = 4
const USER_AGENT = 'VRChat-Asset-Library/0.2 (user-initiated public metadata import)'

function ipv4Number(address: string): number | null {
  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null
  return (((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3]) >>> 0
}

function inCidr(address: string, network: string, bits: number): boolean {
  const ip = ipv4Number(address)
  const base = ipv4Number(network)
  if (ip === null || base === null) return true
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (ip & mask) === (base & mask)
}

function ipv6Groups(address: string): number[] | null {
  const halves = address.split('::')
  if (halves.length > 2) return null
  const parseHalf = (half: string): number[] | null => {
    if (!half) return []
    const result: number[] = []
    for (const part of half.split(':')) {
      if (part.includes('.')) {
        const ipv4 = ipv4Number(part)
        if (ipv4 === null) return null
        result.push((ipv4 >>> 16) & 0xffff, ipv4 & 0xffff)
      } else {
        if (!/^[\da-f]{1,4}$/i.test(part)) return null
        result.push(parseInt(part, 16))
      }
    }
    return result
  }
  const left = parseHalf(halves[0])
  const right = parseHalf(halves[1] ?? '')
  if (!left || !right) return null
  if (halves.length === 1) return left.length === 8 ? left : null
  const missing = 8 - left.length - right.length
  if (missing < 1) return null
  return [...left, ...Array(missing).fill(0), ...right]
}

export function isPublicIpAddress(addressValue: string): boolean {
  const address = addressValue.split('%')[0].toLowerCase()
  const family = net.isIP(address)
  if (family === 4) {
    const blocked: Array<[string, number]> = [
      ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
      ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
      ['192.31.196.0', 24], ['192.52.193.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
      ['192.175.48.0', 24], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
      ['224.0.0.0', 4], ['240.0.0.0', 4]
    ]
    return !blocked.some(([network, bits]) => inCidr(address, network, bits))
  }
  if (family === 6) {
    if (address.startsWith('::ffff:')) {
      const mapped = address.slice(7)
      return net.isIP(mapped) === 4 && isPublicIpAddress(mapped)
    }
    // Only global-unicast IPv6 (2000::/3) is accepted. Also reject special
    // purpose/documentation allocations and transition ranges such as 6to4.
    const groups = ipv6Groups(address)
    if (!groups || groups[0] < 0x2000 || groups[0] > 0x3fff) return false
    if (groups[0] === 0x2001 && groups[1] <= 0x01ff) return false // 2001::/23 special purpose
    if (groups[0] === 0x2001 && groups[1] === 0x0db8) return false // documentation
    if (groups[0] === 0x2002) return false // 6to4 can encode an IPv4 destination
    if (groups[0] === 0x3fff && groups[1] <= 0x000f) return false // documentation 3fff::/20
    return true
  }
  return false
}

function assertSafePublicUrl(value: string): URL {
  let url: URL
  try { url = new URL(value) } catch { throw new Error('Introduce una URL válida.') }
  if (url.protocol !== 'https:') throw new Error('Solo se pueden leer páginas HTTPS públicas.')
  if (url.username || url.password) throw new Error('No se permiten credenciales dentro del enlace.')
  if (url.port && url.port !== '443') throw new Error('Por seguridad, solo se permiten páginas HTTPS en el puerto estándar.')
  if (url.hostname.length > 253 || !url.hostname.includes('.')) throw new Error('El dominio de la página no parece válido.')
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
  if (['localhost', 'localhost.localdomain'].includes(hostname) || /(^|\.)(local|internal|home|lan|test|invalid|localhost)$/.test(hostname)) {
    throw new Error('La dirección apunta a un nombre local o reservado y se bloqueó por seguridad.')
  }
  const ipHost = hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(ipHost)) {
    if (!isPublicIpAddress(ipHost)) throw new Error('No se permiten direcciones IP privadas o reservadas.')
    throw new Error('Introduce el dominio público de la página, no una dirección IP directa.')
  }
  url.hash = ''
  return url
}

async function lookupPublicAddresses(hostname: string): Promise<Array<{ address: string; family: number }>> {
  const result = await dns.promises.lookup(hostname, { all: true, verbatim: true })
  if (!result.length || result.some((entry) => !isPublicIpAddress(entry.address))) {
    throw new Error('El dominio resuelve a una dirección privada o reservada. Se canceló la lectura por seguridad.')
  }
  return result
}

function secureLookup(hostname: string, options: { all?: boolean; family?: number } | number | ((...args: any[]) => void), callback?: (...args: any[]) => void): void {
  const done = typeof options === 'function' ? options : callback
  const wantsAll = typeof options === 'object' && options !== null && options.all === true
  const requestedFamily = typeof options === 'number' ? options : typeof options === 'object' && options !== null ? options.family ?? 0 : 0
  if (!done) return
  void lookupPublicAddresses(hostname).then((addresses) => {
    const matching = requestedFamily ? addresses.filter((entry) => entry.family === requestedFamily) : addresses
    if (!matching.length) throw new Error('El dominio no tiene una dirección pública compatible con la familia DNS solicitada.')
    if (wantsAll) done(null, matching)
    else done(null, matching[0].address, matching[0].family)
  }).catch((error: unknown) => done(error instanceof Error ? error : new Error('No se pudo validar el dominio.')))
}

async function requestPage(url: URL, allowHostname?: (hostname: string) => boolean, accept = 'text/html,application/xhtml+xml;q=0.9'): Promise<{ response: IncomingMessage; finalUrl: URL }> {
  const validateAllowedHost = (target: URL) => {
    if (allowHostname && !allowHostname(target.hostname.toLowerCase())) throw new Error('La página intentó salir del dominio permitido. Se canceló la lectura.')
  }
  validateAllowedHost(url)
  let current = url
  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    await lookupPublicAddresses(current.hostname)
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const request = https.request(current, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept,
          'Accept-Language': 'en,ja;q=0.8,es;q=0.6',
          'Accept-Encoding': 'identity'
        },
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        lookup: secureLookup as never
      }, resolve)
      request.once('error', reject)
      request.end()
    })

    const status = response.statusCode ?? 0
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = response.headers.location
      response.resume()
      if (!location || redirectCount === MAX_REDIRECTS) throw new Error('La página redirigió demasiadas veces o devolvió un destino inválido.')
      current = assertSafePublicUrl(new URL(location, current).toString())
      validateAllowedHost(current)
      continue
    }
    return { response, finalUrl: current }
  }
  throw new Error('No se pudo resolver la redirección de la página.')
}

async function readHtml(response: IncomingMessage): Promise<string> {
  const status = response.statusCode ?? 0
  if (status === 401 || status === 403 || status === 407 || status === 429) {
    response.resume()
    throw new Error(`La página rechazó la lectura pública (HTTP ${status}). No se intentará acceder a contenido protegido; puedes completar la ficha manualmente.`)
  }
  if (status < 200 || status >= 300) {
    response.resume()
    throw new Error(`No se pudo leer la página (HTTP ${status}).`)
  }
  const contentType = String(response.headers['content-type'] ?? '').toLowerCase()
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    response.resume()
    throw new Error('El enlace no devolvió una página HTML pública.')
  }
  const declaredLength = Number(response.headers['content-length'] ?? 0)
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PAGE_BYTES) {
    response.resume()
    throw new Error('La página supera el límite de lectura permitido (5 MB).')
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of response) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_PAGE_BYTES) {
      response.destroy()
      throw new Error('La página superó el límite de lectura permitido (5 MB).')
    }
    chunks.push(buffer)
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks))
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => { const point = Number(code); return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ' ' })
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => { const point = parseInt(code, 16); return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ' ' })
}

function cleanText(value: string): string {
  return decodeEntities(value
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|form|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[\t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

function metaMap(html: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs: Record<string, string> = {}
    for (const attr of match[0].matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[attr[1].toLowerCase()] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '')
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
    if (key && attrs.content?.trim() && !values.has(key)) values.set(key, attrs.content.trim())
  }
  return values
}

function jsonLdProduct(html: string): Record<string, unknown> {
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(decodeEntities(match[1].trim())) as unknown
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed]
      while (queue.length) {
        const value = queue.shift()
        if (!value || typeof value !== 'object') continue
        if (Array.isArray(value)) { queue.push(...value); continue }
        const record = value as Record<string, unknown>
        const type = Array.isArray(record['@type']) ? record['@type'] : [record['@type']]
        if (type.some((item) => ['product', 'creativework', 'softwareapplication'].includes(String(item).toLowerCase()))) return record
        if (record['@graph']) queue.push(record['@graph'])
      }
    } catch { /* Los bloques JSON-LD no válidos no impiden usar los metadatos HTML. */ }
  }
  return {}
}

function toAbsolutePublicUrl(value: string, base: URL): string | null {
  try {
    const candidate = new URL(value, base)
    if (candidate.protocol !== 'https:' || candidate.username || candidate.password || !candidate.hostname.includes('.') || net.isIP(candidate.hostname.replace(/^\[|\]$/g, ''))) return null
    if (/(^|\.)(localhost|local|internal|lan|home|test|invalid)$/.test(candidate.hostname.toLowerCase())) return null
    return candidate.toString()
  } catch { return null }
}

function detectPlatform(url: URL): string {
  const host = url.hostname.toLowerCase()
  if (host === 'booth.pm' || host.endsWith('.booth.pm')) return 'BOOTH'
  if (host === 'gumroad.com' || host.endsWith('.gumroad.com')) return 'Gumroad'
  if (host === 'sketchfab.com' || host.endsWith('.sketchfab.com')) return 'Sketchfab'
  if (host === 'jinxxy.com' || host.endsWith('.jinxxy.com')) return 'Jinxxy'
  if (host === 'itch.io' || host.endsWith('.itch.io')) return 'itch.io'
  if (host === 'ko-fi.com' || host.endsWith('.ko-fi.com')) return 'Ko-fi'
  if (host === 'patreon.com' || host.endsWith('.patreon.com')) return 'Patreon'
  if (host === 'vrchat.com' || host.endsWith('.vrchat.com')) return 'VRChat'
  return host.replace(/^www\./, '')
}

function suggestCategory(title: string, description: string): AssetCategory {
  const text = `${title} ${description}`.toLowerCase()
  if (/\b(shoes?|boots?|heels?|sneakers?)\b|靴|シューズ|ブーツ|ヒール/.test(text)) return 'Zapatos'
  if (/\b(hair|hairstyle|wig|bangs)\b|髪型|ヘア|ウィッグ/.test(text)) return 'Cabello'
  if (/\b(accessor(?:y|ies)|headphones|glasses|jewelry|bag|ribbon)\b|アクセサリー|イヤリング|眼鏡|メガネ|帽子|バッグ|リボン/.test(text)) return 'Accesorios'
  if (/\b(clothes?|clothing|outfit|dress|shirt|hoodie|jacket|uniform|costume)\b|衣装|服|ドレス|ワンピース|シャツ|パーカー|ジャケット|制服/.test(text)) return 'Ropa'
  if (/\b(texture|textures|material|shader)\b|テクスチャ|マテリアル|シェーダー/.test(text)) return 'Texturas'
  return 'Otros'
}

function extractPageData(html: string, url: URL): Omit<ExtractedPageData, 'token'> {
  const metas = metaMap(html)
  const jsonLd = jsonLdProduct(html)
  const titleTag = cleanText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const h1 = cleanText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '')
  const title = [jsonLd.name, metas.get('og:title'), metas.get('twitter:title'), h1, titleTag]
    .map((candidate) => String(candidate ?? '').trim()).find(Boolean)?.slice(0, 180) ?? ''
  const description = cleanText(String(jsonLd.description ?? metas.get('og:description') ?? metas.get('description') ?? metas.get('twitter:description') ?? '')).slice(0, 24_000)
  const authorValue = jsonLd.author ?? metas.get('author') ?? metas.get('article:author') ?? ''
  const creator = (typeof authorValue === 'object' && authorValue !== null ? String((authorValue as Record<string, unknown>).name ?? '') : String(authorValue)).trim().slice(0, 120)

  // Keep all readable page text, including secondary product details, tables,
  // specifications and footer notes. Only scripts/styles/embedded code were removed.
  const bodyHtml = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html
  const fullVisibleText = cleanText(bodyHtml)
  const contentTruncated = fullVisibleText.length > MAX_PAGE_TEXT
  const pageText = fullVisibleText.slice(0, MAX_PAGE_TEXT)

  const downloadCandidates: string[] = []
  const linkCandidates: PageLinkCandidate[] = []
  const seenLinks = new Set<string>()
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = cleanText(match[4] ?? '').slice(0, 300)
    const href = match[1] ?? match[2] ?? match[3] ?? ''
    const absolute = toAbsolutePublicUrl(decodeEntities(href), url)
    if (!absolute || seenLinks.has(absolute) || linkCandidates.length >= 100) continue
    seenLinks.add(absolute)
    const sameHost = new URL(absolute).hostname.toLowerCase() === url.hostname.toLowerCase()
    const likelyDownload = /(download|descargar|descarga|ダウンロード|ダウンロードする|获取文件|下载)/i.test(`${label} ${absolute}`)
    linkCandidates.push({ url: absolute, label, sameHost, likelyDownload })
    if (likelyDownload && sameHost && downloadCandidates.length < 20) downloadCandidates.push(absolute)
  }

  const imageCandidates: PageImageCandidate[] = []
  const seenImages = new Set<string>()
  const addImage = (candidate: string, alt = '', imageTitle = '', source: PageImageCandidate['source'] = 'img') => {
    const absolute = toAbsolutePublicUrl(decodeEntities(candidate), url)
    if (!absolute || seenImages.has(absolute) || imageCandidates.length >= 40) return
    seenImages.add(absolute)
    imageCandidates.push({ url: absolute, alt: alt.slice(0, 500), title: imageTitle.slice(0, 300), source })
  }
  const ogImage = metas.get('og:image') || metas.get('twitter:image') || ''
  if (ogImage) addImage(ogImage, metas.get('og:image:alt') ?? '', '', 'og:image')
  const jsonImage = jsonLd.image
  for (const value of (Array.isArray(jsonImage) ? jsonImage : [jsonImage])) {
    if (typeof value === 'string') addImage(value, '', '', 'json-ld')
    else if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>
      if (typeof record.url === 'string') addImage(record.url, '', typeof record.caption === 'string' ? record.caption : '', 'json-ld')
    }
  }
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const attrs: Record<string, string> = {}
    for (const attr of match[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[attr[1].toLowerCase()] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '')
    const source = attrs.src || attrs['data-src'] || attrs['data-original'] || attrs['data-lazy-src'] || attrs['data-original-src'] || ''
    if (source) addImage(source, attrs.alt ?? '', attrs.title ?? '')
    if (attrs.srcset) {
      const first = attrs.srcset.split(',').map((part) => part.trim().split(/\s+/)[0]).filter(Boolean).at(-1)
      if (first) addImage(first, attrs.alt ?? '', attrs.title ?? '')
    }
  }

  const formatMatches = ['unitypackage', 'fbx', 'blend', 'vrm', 'zip', 'psd', 'png', 'prefab', 'vrca']
    .filter((format) => new RegExp(format === 'unitypackage' ? 'unity\\s*package|\\.unitypackage\\b' : `\\.${format}\\b|\\b${format}\\b`, 'i').test(`${title} ${description} ${pageText}`))
  const warnings = contentTruncated
    ? [`La página contiene más texto del que se pudo conservar en una sola importación (${MAX_PAGE_TEXT.toLocaleString('es')} caracteres). Se analizará el contenido capturado y se indicará esta limitación.`]
    : []
  if (!title) warnings.push('No se pudo detectar un título claro en la página. Revisa los datos manualmente.')
  if (imageCandidates.length === 0) warnings.push('No se encontraron imágenes públicas identificables en el HTML recibido.')

  return {
    sourceUrl: url.toString(), hostname: url.hostname, platform: detectPlatform(url), title,
    description, creator, pageText, downloadCandidates, imageCandidates, linkCandidates,
    contentCharacters: pageText.length, sectionCount: (pageText.match(/\n/g)?.length ?? 0) + 1,
    imageCount: imageCandidates.length, linkCount: linkCandidates.length,
    contentTruncated, categorySuggestion: suggestCategory(title, description),
    formatSuggestion: formatMatches.map((format) => format === 'unitypackage' ? 'Unity Package' : format.toUpperCase()).join(' / ') || 'Sin especificar',
    warnings
  }
}

export function extractPublicPageMetadata(html: string, pageUrl: string): Omit<ExtractedPageData, 'token'> {
  const url = assertSafePublicUrl(pageUrl)
  return extractPageData(html, url)
}

function prunePendingPages(): void {
  const cutoff = Date.now() - 15 * 60_000
  for (const [token, item] of pendingPages) if (item.createdAt < cutoff) pendingPages.delete(token)
}

export async function fetchPublicPageHtml(value: string, allowHostname?: (hostname: string) => boolean): Promise<{ html: string; finalUrl: URL }> {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('El enlace es demasiado largo o no es válido.')
  const url = assertSafePublicUrl(value.trim())
  const { response, finalUrl } = await requestPage(url, allowHostname)
  const html = await readHtml(response)
  return { html, finalUrl }
}

export function createPendingPageImportFromHtml(html: string, finalUrlValue: string): PageImportPreview {
  const finalUrl = assertSafePublicUrl(finalUrlValue)
  const data = extractPageData(html, finalUrl)
  if (!data.title && !data.description && data.pageText.length < 80) throw new Error('La página no contiene metadatos o texto suficiente para preparar una ficha. Puedes continuar con la importación manual.')
  const token = randomUUID()
  prunePendingPages()
  pendingPages.set(token, { createdAt: Date.now(), data: { ...data, token } })
  const { pageText: _pageText, downloadCandidates: _downloadCandidates, imageCandidates: _imageCandidates, linkCandidates: _linkCandidates, ...preview } = { ...data, token }
  return {
    ...preview,
    contentCharacters: data.pageText.length,
    sectionCount: (data.pageText.match(/\n/g)?.length ?? 0) + 1,
    imageCount: data.imageCandidates.length,
    images: data.imageCandidates.slice(0, 30),
    linkCount: data.linkCandidates.length
  }
}

export async function previewPublicPage(value: string): Promise<PageImportPreview> {
  const { html, finalUrl } = await fetchPublicPageHtml(value)
  return createPendingPageImportFromHtml(html, finalUrl.toString())
}

export function getPendingPageImport(token: string): ExtractedPageData {
  prunePendingPages()
  const pending = pendingPages.get(token)
  if (!pending) throw new Error('La vista previa expiró. Vuelve a leer la página.')
  return pending.data
}


export interface PublicPageImagePayload {
  url: string
  alt: string
  title: string
  source: PageImageCandidate['source']
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  base64: string
}

export interface PublicPageImageReadResult {
  images: PublicPageImagePayload[]
  warnings: string[]
}

/**
 * Downloads only image URLs already extracted from a pending public page. Each
 * URL and redirect is revalidated against DNS/IP restrictions before fetching.
 * Limits are capped here rather than trusted from the renderer.
 */
export async function fetchPublicImagesForPendingPage(
  token: string,
  requestedUrls: string[],
  limits: { maxImages?: number; maxImageBytes?: number; maxTotalBytes?: number } = {}
): Promise<PublicPageImageReadResult> {
  const page = getPendingPageImport(token)
  const allowed = new Map(page.imageCandidates.map((candidate) => [candidate.url, candidate]))
  const uniqueRequested = [...new Set(requestedUrls)].filter((url) => allowed.has(url))
  const maxImages = Math.max(1, Math.min(20, Math.floor(limits.maxImages ?? 20)))
  const maxImageBytes = Math.max(128_000, Math.min(5_000_000, Math.floor(limits.maxImageBytes ?? 5_000_000)))
  const maxTotalBytes = Math.max(maxImageBytes, Math.min(25_000_000, Math.floor(limits.maxTotalBytes ?? 25_000_000)))
  const images: PublicPageImagePayload[] = []
  const warnings: string[] = []
  let totalBytes = 0

  for (const imageUrl of uniqueRequested.slice(0, maxImages)) {
    const candidate = allowed.get(imageUrl)
    if (!candidate) continue
    try {
      const safeUrl = assertSafePublicUrl(candidate.url)
      const { response } = await requestPage(safeUrl, undefined, 'image/jpeg,image/png,image/webp;q=0.9')
      const status = response.statusCode ?? 0
      if (status < 200 || status >= 300) {
        response.resume()
        throw new Error(`HTTP ${status}`)
      }
      const mimeType = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        response.resume()
        throw new Error('El servidor no devolvió JPEG, PNG o WEBP.')
      }
      const declaredLength = Number(response.headers['content-length'] ?? 0)
      if (Number.isFinite(declaredLength) && declaredLength > maxImageBytes) {
        response.resume()
        throw new Error(`La imagen supera el límite de ${(maxImageBytes / 1_000_000).toFixed(1)} MB.`)
      }
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of response) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += buffer.length
        if (size > maxImageBytes || totalBytes + size > maxTotalBytes) {
          response.destroy()
          throw new Error('Se alcanzó el límite total de tamaño de imágenes para esta importación.')
        }
        chunks.push(buffer)
      }
      if (!size) throw new Error('La imagen está vacía.')
      const bytes = Buffer.concat(chunks, size)
      totalBytes += size
      images.push({
        url: candidate.url,
        alt: candidate.alt.slice(0, 240),
        title: candidate.title.slice(0, 240),
        source: candidate.source,
        mimeType: mimeType as PublicPageImagePayload['mimeType'],
        base64: bytes.toString('base64')
      })
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'No se pudo leer la imagen.'
      warnings.push(`No se pudo importar la imagen ${images.length + 1}: ${detail}`)
    }
    if (images.length >= maxImages || totalBytes >= maxTotalBytes) break
  }

  if (uniqueRequested.length > maxImages) warnings.push(`Se seleccionaron más de ${maxImages} imágenes; se procesaron solo las primeras ${maxImages}.`)
  return { images, warnings: [...new Set(warnings)].slice(0, 20) }
}

/** Gemini receives a smaller sample to keep multimodal requests bounded. */
export async function fetchGeminiImagesForPendingPage(token: string): Promise<PublicPageImageReadResult> {
  const page = getPendingPageImport(token)
  return fetchPublicImagesForPendingPage(token, page.imageCandidates.slice(0, 5).map((candidate) => candidate.url), {
    maxImages: 4,
    maxImageBytes: 1_200_000,
    maxTotalBytes: 4_000_000
  })
}
