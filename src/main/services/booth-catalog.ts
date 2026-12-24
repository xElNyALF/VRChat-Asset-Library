import { BOOTH_CATALOG_CATEGORIES } from '../../shared/booth-explorer'
import { containsAgeRestrictedBoothText, hasAgeRestrictedBoothMetadata, isAgeRestrictedBoothPublication } from '../../shared/content-safety'
import type { BoothCatalogItem, BoothCatalogPage, BoothCatalogSearchInput, BoothCatalogSort } from '../../shared/types'
import { fetchBoothPublicPage, parseBoothProductHtml } from './booth-importer'

const BOOTH_ORIGIN = 'https://booth.pm'
const CACHE_TTL_MS = 90_000
const PRODUCT_COVER_CACHE_TTL_MS = 15 * 60_000
const MAX_PAGE = 2000
const MAX_RESULTS = 80
const cache = new Map<string, { expiresAt: number; result: BoothCatalogPage }>()
const inFlight = new Map<string, Promise<BoothCatalogPage>>()
const productCoverCache = new Map<string, { expiresAt: number; url: string | null }>()
const productCoverInFlight = new Map<string, Promise<string | null>>()

const CATEGORY_VALUES = new Set<string>(BOOTH_CATALOG_CATEGORIES.map((entry) => entry.value))
const SORT_VALUES = new Set<BoothCatalogSort>(['popular', 'new', 'wish_lists', 'price_asc', 'price_desc'])
const SALE_MARKERS = /(?:\bSALE\b|\bON\s+SALE\b|セール|割引|\d{1,2}\s*%\s*OFF|\d{1,2}\s*%OFF)/i
// Keep potentially harmful weapon-related listings out of this teen-facing catalogue.
const UNSUITABLE_ITEM_MARKERS = /(?:\b3D\s+Props\b|\b(?:firearm|gun|pistol|rifle|shotgun|ammo|ammunition|weapon|sword|dagger|knife|knives|blade|switchblade|taser|stun\s*gun)\b|銃|武器|剣|ナイフ|短刀|弾薬)/i
const OUT_OF_SCOPE_CATEGORY_MARKERS = /(?:\bVRoid\b|\b3D\s+Environments?\s*(?:&|\/)\s*World\b|\b3D\s+Models?\s*\(\s*Others?\s*\))/i

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code)
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '�'
    })
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => {
      const point = parseInt(code, 16)
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '�'
    })
}

function cleanText(value: string): string {
  return decodeEntities(value
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<del\b[^>]*>[\s\S]*?<\/del>/gi, ' ')
    .replace(/<s\b[^>]*>[\s\S]*?<\/s>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[\t\f\v\r\n ]+/g, ' ').trim()
}

function parseAttributes(tag: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    result[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '')
  }
  return result
}

function readBalancedContainer(html: string, start: number, tagName: string): string | null {
  const token = new RegExp(`<\\/?${tagName}\\b[^>]*>`, 'gi')
  token.lastIndex = start
  let depth = 0
  let match: RegExpExecArray | null
  while ((match = token.exec(html))) {
    const closing = /^<\//.test(match[0])
    const selfClosing = /\/\s*>$/.test(match[0])
    if (closing) depth -= 1
    else if (!selfClosing) depth += 1
    if (depth === 0) return html.slice(start, token.lastIndex)
    if (depth > 40) return null
  }
  return null
}

function findCardHtml(html: string, position: number, productPath: string): string {
  const lowerBound = Math.max(0, position - 42_000)
  const prefix = html.slice(lowerBound, position)
  const openings = [...prefix.matchAll(/<(div|li|article)\b[^>]*>/gi)]
  const candidates: Array<{ fragment: string; score: number; length: number }> = []

  for (const opening of openings.slice(-180).reverse()) {
    const attrs = parseAttributes(opening[0])
    const marker = `${attrs.class ?? ''} ${attrs.id ?? ''}`
    if (!/(?:item|product|card|thumbnail|listing|goods)/i.test(marker)) continue
    const start = lowerBound + (opening.index ?? 0)
    const fragment = readBalancedContainer(html, start, opening[1].toLowerCase())
    if (!fragment || !fragment.includes(productPath) || fragment.length > 22_000) continue
    const score = (/<img\b/i.test(fragment) ? 4 : 0)
      + (/(?:JPY|円|¥|￥)/i.test(fragment) ? 2 : 0)
      + (/\.booth\.pm\//i.test(fragment) ? 1 : 0)
      + (/\b(?:price|amount|item-card)\b/i.test(marker) ? 1 : 0)
    candidates.push({ fragment, score, length: fragment.length })
  }

  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score || a.length - b.length)
    return candidates[0].fragment
  }
  return html.slice(Math.max(0, position - 700), Math.min(html.length, position + 4_500))
}

function srcSetCandidates(value: string): Array<{ url: string; rank: number }> {
  return value.split(',').map((part) => {
    const [url, descriptor = ''] = part.trim().split(/\s+/, 2)
    const amount = Number.parseFloat(descriptor)
    const rank = descriptor.endsWith('w') ? amount : descriptor.endsWith('x') ? amount * 1000 : 0
    return { url, rank: Number.isFinite(rank) ? rank : 0 }
  }).filter((candidate) => candidate.url).sort((a, b) => b.rank - a.rank)
}

function safeBoothImageUrl(raw: string, baseUrl: URL): string | null {
  if (!raw || raw.startsWith('data:') || /(?:placeholder|spacer|transparent|loading|no[-_]?image)/i.test(raw)) return null
  try {
    const url = new URL(raw.replace(/\\\//g, '/'), baseUrl)
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'booth.pximg.net') return null
    url.hash = ''
    return url.toString()
  } catch { return null }
}

function imageMarkupForProduct(cardHtml: string, pageUrl: URL, productPath: string): string {
  const matches: string[] = []
  const anchorPattern = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]{0,9000}?)<\/a>/gi
  for (const match of cardHtml.matchAll(anchorPattern)) {
    const rawHref = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '')
    try {
      const url = new URL(rawHref, pageUrl)
      if (url.hostname === 'booth.pm' && url.pathname.replace(/\/$/, '') === productPath && /<(?:img|picture|source)\b/i.test(match[4] ?? '')) {
        matches.push(match[4])
      }
    } catch { /* enlace no válido */ }
  }
  return matches.join('\n')
}

function urlMatchesProductImage(rawUrl: string, itemId: string): boolean {
  try {
    const url = new URL(rawUrl.replace(/\\\//g, '/'), BOOTH_ORIGIN)
    return url.hostname.toLowerCase() === 'booth.pximg.net' && new RegExp(`(?:^|/)i/${itemId}/`, 'i').test(url.pathname)
  } catch { return false }
}

function boothImageOptionsFromMarkup(markup: string): Array<{ url: string; resolution: number; preferred: number }> {
  const candidates: Array<{ url: string; resolution: number; preferred: number }> = []
  // BOOTH has used several card layouts: the cover may live on an img/source,
  // a lazy div/span background, or a data-* attribute on a sibling container.
  // Scan all tags, then accept only CDN URLs whose path contains this product ID.
  const sourceFields: Array<{ name: string; preferred: number }> = [
    { name: 'data-origin', preferred: 16 },
    { name: 'data-original-image', preferred: 15 },
    { name: 'data-original', preferred: 14 },
    { name: 'data-original-src', preferred: 13 },
    { name: 'data-image-url', preferred: 12 },
    { name: 'data-image-src', preferred: 12 },
    { name: 'data-cover', preferred: 12 },
    { name: 'data-thumbnail', preferred: 11 },
    { name: 'data-large-image', preferred: 11 },
    { name: 'data-large', preferred: 10 },
    { name: 'data-lazy-image', preferred: 9 },
    { name: 'data-lazy-src', preferred: 9 },
    { name: 'data-background', preferred: 8 },
    { name: 'data-bg', preferred: 8 },
    { name: 'data-src', preferred: 8 },
    { name: 'data-lazy', preferred: 7 },
    { name: 'src', preferred: 4 },
    { name: 'content', preferred: 3 }
  ]

  for (const match of markup.matchAll(/<[a-z][\w:-]*\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0])
    for (const field of sourceFields) {
      const value = attrs[field.name]
      if (value) candidates.push({ url: value, resolution: 0, preferred: field.preferred })
    }
    for (const entry of srcSetCandidates(attrs.srcset || attrs['data-srcset'] || attrs['data-image-srcset'] || '')) {
      candidates.push({ url: entry.url, resolution: entry.rank, preferred: 17 })
    }
    // Covers can be represented by CSS backgrounds on divs, not only img tags.
    const style = attrs.style ?? ''
    for (const urlMatch of style.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
      candidates.push({ url: urlMatch[1], resolution: 0, preferred: 6 })
    }
  }

  // Newer BOOTH pages may keep image URLs in JSON/script state instead of DOM attributes.
  for (const match of markup.matchAll(/(?:https?:)?(?:\\\/\\\/|\/\/)booth\.pximg\.net\/[^"'\s<>\\]+/gi)) {
    candidates.push({ url: match[0].replace(/\\\//g, '/'), resolution: 0, preferred: 5 })
  }
  return candidates
}

function safeProductImage(cardHtml: string, pageHtml: string, baseUrl: URL, itemId: string, productPath: string): string | null {
  const linkedMarkup = imageMarkupForProduct(cardHtml, baseUrl, productPath)
  const candidates: Array<{ url: string; productMatch: number; resolution: number; preferred: number; scope: number }> = []

  // First inspect the image inside the exact product link and its card.
  // Then inspect the full listing document for an image whose CDN path embeds
  // this exact BOOTH item ID. This fallback handles newer layouts where the
  // image and title links are siblings or the thumbnail sits outside the card
  // container selected by findCardHtml(). The item ID prevents cross-card images.
  const scopes = [
    { markup: linkedMarkup, scope: 3 },
    { markup: cardHtml, scope: 2 },
    { markup: pageHtml, scope: 1 }
  ].filter((entry) => entry.markup)

  for (const scope of scopes) {
    for (const option of boothImageOptionsFromMarkup(scope.markup)) {
      const safe = safeBoothImageUrl(option.url, baseUrl)
      if (!safe) continue

      // If the image is nested inside the exact /items/{id} product anchor,
      // that relationship is stronger than the CDN filename: BOOTH has used
      // opaque image paths that do not repeat the item ID. For card/page-wide
      // fallbacks, keep requiring the exact item ID to avoid creator avatars or
      // covers belonging to a neighbouring listing.
      const belongsToProduct = scope.scope === 3 || urlMatchesProductImage(safe, itemId)
      if (!belongsToProduct) continue
      candidates.push({ url: safe, productMatch: 1, resolution: option.resolution, preferred: option.preferred, scope: scope.scope })
    }
  }

  candidates.sort((a, b) => b.scope - a.scope || b.resolution - a.resolution || b.preferred - a.preferred)
  return candidates[0]?.url ?? null
}

const GENERIC_PRODUCT_TITLES = new Set([
  'vrchat', 'sale', 'free', 'details', 'detail', '3d models', '3d characters', '3d clothing',
  '3d shoes', '3d hair', '3d accessories', '3d textures', '3d motion & animation', '3d tools & systems'
])

function meaningfulProductTitle(value: string): string | null {
  const title = cleanText(value).replace(/\s+/g, ' ').slice(0, 220).trim()
  if (title.length < 2 || title.length > 220 || GENERIC_PRODUCT_TITLES.has(title.toLocaleLowerCase())) return null
  if (/^(?:¥|￥)?\s*[\d,]+(?:\s*(?:JPY|円))?$/i.test(title)) return null
  return title
}

function extractProductTitle(cardHtml: string, productPath: string, anchorText: string, imageAlt: string): string {
  const candidates: string[] = []
  for (const match of cardHtml.matchAll(/\b(data-product-name|data-item-name|data-title)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    candidates.push(match[2] ?? match[3] ?? '')
  }
  const elementPattern = /<(h[1-6]|div|span|p)\b([^>]*)>([\s\S]{0,900}?)<\/\1>/gi
  for (const match of cardHtml.matchAll(elementPattern)) {
    const attrs = parseAttributes(`<${match[1]} ${match[2]}>`)
    if (/(?:title|name|item-name|product-name|thumbnail-title)/i.test(attrs.class ?? '')) candidates.push(match[3])
    if (/^h[1-4]$/i.test(match[1])) candidates.push(match[3])
  }
  // The product link itself is useful only if its text is not a category/tag chip.
  try {
    const target = new URL(productPath, BOOTH_ORIGIN).pathname.replace(/\/$/, '')
    const anchorPattern = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]{0,5000}?)<\/a>/gi
    for (const match of cardHtml.matchAll(anchorPattern)) {
      const href = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '')
      const url = new URL(href, BOOTH_ORIGIN)
      if (url.hostname === 'booth.pm' && url.pathname.replace(/\/$/, '') === target) {
        const attrs = parseAttributes(match[0].slice(0, match[0].indexOf('>') + 1))
        candidates.push(attrs['aria-label'] ?? '')
        candidates.push(attrs.title ?? '')
        candidates.push(match[4] ?? '')
      }
    }
  } catch { /* usa los demás candidatos */ }
  candidates.push(anchorText, imageAlt)
  for (const candidate of candidates) {
    const title = meaningfulProductTitle(candidate)
    if (title) return title
  }
  return ''
}

function parsePrice(value: string): number | null {
  const normalized = value.replace(/,/g, '')
  const match = normalized.match(/(?:[¥￥]\s*([0-9]+)|([0-9]+)\s*(?:JPY|円))/i)
  if (!match) return null
  const amount = Number(match[1] ?? match[2])
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}

function getSalePrice(cardHtml: string, text: string): { current: number | null; original: number | null } {
  const oldMarkup = [...cardHtml.matchAll(/<(?:del|s)\b[^>]*>([\s\S]*?)<\/(?:del|s)>/gi)]
    .map((match) => parsePrice(cleanText(match[1])))
    .find((price): price is number => price !== null) ?? null
  const withoutOld = cardHtml.replace(/<(?:del|s)\b[^>]*>[\s\S]*?<\/(?:del|s)>/gi, ' ')
  const priceClassMatches = [...withoutOld.matchAll(/<(?:span|div|p)\b[^>]*class\s*=\s*(?:"([^"]*(?:price|amount)[^"]*)"|'([^']*(?:price|amount)[^']*)')[^>]*>([\s\S]{0,500}?)<\/(?:span|div|p)>/gi)]
  let current: number | null = null
  for (const match of priceClassMatches) {
    current = parsePrice(cleanText(match[3]))
    if (current !== null) break
  }
  if (current === null) current = parsePrice(cleanText(withoutOld)) ?? parsePrice(text)
  return { current, original: oldMarkup }
}

function extractCreator(cardHtml: string): { name: string; url: string | null } {
  for (const match of cardHtml.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]{0,700}?)<\/a>/gi)) {
    const raw = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '')
    const label = cleanText(match[4] ?? '')
    if (!label || label.length > 100) continue
    try {
      const url = new URL(raw, BOOTH_ORIGIN)
      if (url.protocol === 'https:' && url.hostname !== 'booth.pm' && url.hostname.endsWith('.booth.pm') && !/\/items\/\d+/.test(url.pathname)) {
        return { name: label, url: `${url.origin}${url.pathname}` }
      }
    } catch { /* link no válido */ }
  }
  return { name: 'Creador no indicado', url: null }
}

function parseProductAnchors(html: string, pageUrl: URL): BoothCatalogItem[] {
  const products = new Map<string, BoothCatalogItem>()
  const anchorPattern = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]{0,5000}?)<\/a>/gi

  for (const match of html.matchAll(anchorPattern)) {
    const rawHref = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '')
    let productUrl: URL
    try { productUrl = new URL(rawHref, pageUrl) } catch { continue }
    if (productUrl.hostname !== 'booth.pm' || !/^\/(?:en\/|ja\/)?items\/\d+\/?$/i.test(productUrl.pathname)) continue
    const id = productUrl.pathname.match(/items\/(\d+)/i)?.[1]
    if (!id || products.has(id)) continue

    const cardHtml = findCardHtml(html, match.index ?? 0, productUrl.pathname.replace(/\/$/, ''))
    const cardText = cleanText(cardHtml)
    const anchorText = cleanText(match[4] ?? '')
    const linkedImageMarkup = imageMarkupForProduct(cardHtml, pageUrl, productUrl.pathname.replace(/\/$/, ''))
    const imageScope = linkedImageMarkup || cardHtml
    const imageAttributes = [...imageScope.matchAll(/<img\b[^>]*>/gi)].map((image) => parseAttributes(image[0]))
    const imageAlt = imageAttributes.map((attrs) => attrs.alt || attrs.title || '').find((value) => value.trim().length > 2) ?? ''
    const title = extractProductTitle(cardHtml, productUrl.pathname.replace(/\/$/, ''), anchorText, imageAlt)
    // Some BOOTH layouts put the VRChat tag inside the product anchor. Never show
    // that tag as the product title or let a generic label masquerade as a listing.
    if (!title) continue

    // BOOTH requests are anonymous and do not carry age-verification cookies.
    // Explicitly marked adult listings are discarded as an additional safeguard.
    if (isAgeRestrictedBoothPublication(cardHtml, cardText, title) || UNSUITABLE_ITEM_MARKERS.test(cardText) || UNSUITABLE_ITEM_MARKERS.test(title) || OUT_OF_SCOPE_CATEGORY_MARKERS.test(cardText)) continue

    const creator = extractCreator(cardHtml)
    const price = getSalePrice(cardHtml, cardText)
    const currentPrice = price.current
    const originalPrice = price.original
    const isSale = (originalPrice !== null && currentPrice !== null && originalPrice > currentPrice) || SALE_MARKERS.test(`${title} ${cardText}`)
    const salePercent = originalPrice !== null && currentPrice !== null && originalPrice > currentPrice
      ? Math.round((1 - currentPrice / originalPrice) * 100)
      : null
    const isFree = currentPrice === 0 || /\bfree\b|無料/i.test(`${title} ${cardText}`)

    products.set(id, {
      id,
      title,
      creator: creator.name,
      creatorUrl: creator.url,
      productUrl: `https://booth.pm/en/items/${id}`,
      imageUrl: safeProductImage(cardHtml, html, pageUrl, id, productUrl.pathname.replace(/\/$/, '')),
      priceYen: currentPrice,
      originalPriceYen: originalPrice,
      priceLabel: currentPrice === null ? 'Precio no disponible' : currentPrice === 0 ? 'Gratis' : `¥${currentPrice.toLocaleString('ja-JP')}`,
      isSale,
      salePercent,
      isFree,
      category: '',
      ageRating: 'all-ages'
    })
    if (products.size >= MAX_RESULTS) break
  }
  return [...products.values()]
}

function extractTotalCount(html: string): number | null {
  const visible = cleanText(html.slice(0, 180_000))
  const match = visible.match(/Results\s+([\d,]+)/i) ?? visible.match(/([\d,]+)\s*件/)
  if (!match) return null
  const count = Number(match[1].replace(/,/g, ''))
  return Number.isSafeInteger(count) && count >= 0 ? count : null
}

function normalizeInput(input: BoothCatalogSearchInput): Required<Pick<BoothCatalogSearchInput, 'category' | 'sort' | 'page' | 'mode'>> & BoothCatalogSearchInput {
  const category = CATEGORY_VALUES.has(String(input.category ?? '')) ? String(input.category) : '3D Models'
  const sort = SORT_VALUES.has(input.sort as BoothCatalogSort) ? input.sort as BoothCatalogSort : 'popular'
  const page = Number.isSafeInteger(input.page) ? Math.max(1, Math.min(MAX_PAGE, Number(input.page))) : 1
  const mode = input.mode === 'offers' || input.mode === 'free' ? input.mode : 'catalog'
  const clean = (value: unknown, limit: number) => typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
    : ''
  const query = clean(input.query, 120)
  if (containsAgeRestrictedBoothText(query) || UNSUITABLE_ITEM_MARKERS.test(query)) {
    throw new Error('Esta búsqueda no está disponible en el catálogo integrado.')
  }
  const minPrice = Number.isFinite(input.minPrice) ? Math.max(0, Math.floor(Number(input.minPrice))) : undefined
  const maxPrice = Number.isFinite(input.maxPrice) ? Math.max(0, Math.floor(Number(input.maxPrice))) : undefined
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) throw new Error('El precio mínimo no puede superar el precio máximo.')
  return { category, sort, page, mode, query, minPrice, maxPrice }
}

export function buildBoothListingUrl(input: BoothCatalogSearchInput): string {
  const filters = normalizeInput(input)
  const url = new URL(`/en/browse/${encodeURIComponent(filters.category)}`, BOOTH_ORIGIN)
  url.searchParams.append('tags[]', 'VRChat')
  url.searchParams.set('type', 'digital')
  // BOOTH's default category order is its popularity ranking. Only send sort
  // explicitly when the user requests a different supported order.
  if (filters.sort !== 'popular') url.searchParams.set('sort', filters.sort)
  url.searchParams.set('page', String(filters.page))

  const queryTerms = [filters.query]
  if (filters.mode === 'offers') url.searchParams.append('tags[]', 'Sale')
  if (filters.mode === 'free') {
    url.searchParams.append('tags[]', 'free')
    url.searchParams.set('max_price', '0')
  }
  const query = queryTerms.filter(Boolean).join(' ').trim()
  if (query) url.searchParams.set('q', query)
  if (filters.mode !== 'free') {
    if (filters.minPrice !== undefined) url.searchParams.set('min_price', String(filters.minPrice))
    if (filters.maxPrice !== undefined) url.searchParams.set('max_price', String(filters.maxPrice))
  }
  // Intentionally do not add adult=1, cookies or age-gate parameters.
  return url.toString()
}

export function parseBoothCatalogHtml(html: string, sourceUrl: string, requestedPage = 1): BoothCatalogPage {
  let pageUrl: URL
  try { pageUrl = new URL(sourceUrl) } catch { throw new Error('La dirección de resultados de BOOTH no es válida.') }
  if (pageUrl.protocol !== 'https:' || pageUrl.hostname !== 'booth.pm' || !pageUrl.pathname.includes('/browse/')) {
    throw new Error('La respuesta no pertenece a una página pública de catálogo BOOTH.')
  }
  const items = parseProductAnchors(html, pageUrl)
  const totalCount = extractTotalCount(html)
  const visibleItems = items.slice(0, MAX_RESULTS)
  const hasNextPage = /rel=["']next["']/i.test(html)
    || new RegExp(`[?&]page=${requestedPage + 1}(?:&|["'])`, 'i').test(html)
    || visibleItems.length >= 24
  const notes = [
    'Resultados públicos de BOOTH para publicaciones digitales etiquetadas como VRChat.',
    'Solo se consultan páginas públicas sin sesión ni cookies de verificación de edad; los elementos marcados como restringidos se excluyen.',
    'Los resultados se cargan por páginas. No se descarga ni replica el catálogo completo.'
  ]
  if (!visibleItems.length) notes.push('BOOTH no devolvió elementos reconocibles en esta página. Puede que el sitio haya cambiado su estructura o que no haya resultados para esos filtros.')
  return {
    items: visibleItems,
    page: requestedPage,
    hasNextPage,
    totalCount,
    sourceUrl: pageUrl.toString(),
    fetchedAt: new Date().toISOString(),
    notes
  }
}

/**
 * Reliable fallback for catalog layouts that do not expose a cover in the listing HTML.
 * The public product page has BOOTH's canonical og:image / Product.image metadata.
 * This is called lazily only for visible cards whose listing thumbnail could not load.
 */
export async function resolveBoothCatalogCover(itemIdValue: string): Promise<string | null> {
  const itemId = String(itemIdValue ?? '').trim()
  if (!/^\d{1,12}$/.test(itemId)) throw new Error('El identificador de publicación BOOTH no es válido.')
  const cached = productCoverCache.get(itemId)
  if (cached && cached.expiresAt > Date.now()) return cached.url
  const active = productCoverInFlight.get(itemId)
  if (active) return active

  const request = (async () => {
    try {
      const { html, finalUrl } = await fetchBoothPublicPage(`https://booth.pm/en/items/${itemId}`)
      const product = parseBoothProductHtml(html, finalUrl.toString())
      if (product.productId !== itemId) throw new Error('BOOTH devolvió una ficha distinta a la publicación solicitada.')
      // The listing result has already passed the all-ages and catalog-scope filters.
      // Recheck the title and high-level description before accepting a fallback page.
      if (isAgeRestrictedBoothPublication(html, product.title, product.description.slice(0, 5000)) || hasAgeRestrictedBoothMetadata(html) || UNSUITABLE_ITEM_MARKERS.test(`${product.title} ${product.description.slice(0, 5000)}`) || OUT_OF_SCOPE_CATEGORY_MARKERS.test(`${product.title} ${product.description.slice(0, 5000)}`)) {
        throw new Error('La publicación no pertenece al catálogo apto para todas las edades.')
      }
      const candidate = product.coverUrl
      const safe = candidate ? safeBoothImageUrl(candidate, finalUrl) : null
      if (!safe || !urlMatchesProductImage(safe, itemId)) {
        productCoverCache.set(itemId, { expiresAt: Date.now() + 60_000, url: null })
        return null
      }
      productCoverCache.set(itemId, { expiresAt: Date.now() + PRODUCT_COVER_CACHE_TTL_MS, url: safe })
      while (productCoverCache.size > 180) productCoverCache.delete(productCoverCache.keys().next().value as string)
      return safe
    } catch (error) {
      // Keep transient failures short-lived so the next user retry can recover.
      productCoverCache.set(itemId, { expiresAt: Date.now() + 30_000, url: null })
      throw error
    }
  })()
  productCoverInFlight.set(itemId, request)
  try { return await request } finally { if (productCoverInFlight.get(itemId) === request) productCoverInFlight.delete(itemId) }
}

function pruneCache(): void {
  const now = Date.now()
  for (const [key, value] of cache) if (value.expiresAt <= now) cache.delete(key)
  while (cache.size > 80) cache.delete(cache.keys().next().value as string)
}

export async function searchBoothCatalog(input: BoothCatalogSearchInput): Promise<BoothCatalogPage> {
  const normalized = normalizeInput(input)
  const url = buildBoothListingUrl(normalized)
  const cached = cache.get(url)
  if (cached && cached.expiresAt > Date.now()) return cached.result
  const existing = inFlight.get(url)
  if (existing) return existing

  const request = (async () => {
    const { html, finalUrl } = await fetchBoothPublicPage(url)
    const result = parseBoothCatalogHtml(html, finalUrl.toString(), normalized.page)
    // BOOTH category cards may not expose the exact category text; retain the category that was requested.
    // Sale/free modes are tag-filtered by BOOTH itself, so they do not depend on a title keyword.
    result.items = result.items.map((item) => ({
      ...item,
      category: normalized.category,
      isSale: normalized.mode === 'offers' ? true : item.isSale,
      isFree: normalized.mode === 'free' ? true : item.isFree
    }))
    if (normalized.mode === 'offers') result.notes.unshift('Filtro de ofertas aplicado mediante la etiqueta pública Sale de BOOTH; no implica que todos los precios tengan descuento porcentual visible.')
    if (normalized.mode === 'free') result.notes.unshift('Filtro gratuito aplicado mediante la etiqueta Free y precio máximo cero de BOOTH.')
    cache.set(url, { expiresAt: Date.now() + CACHE_TTL_MS, result })
    pruneCache()
    return result
  })()
  inFlight.set(url, request)
  try { return await request } finally { if (inFlight.get(url) === request) inFlight.delete(url) }
}
