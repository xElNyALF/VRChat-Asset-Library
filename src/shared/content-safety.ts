/**
 * Conservative age-rating checks for public BOOTH catalogue entries.
 * This project only renders all-ages catalogue listings. When a listing carries
 * a clear age-restricted signal, it is excluded from discovery and import.
 */
const RESTRICTED_CONTENT_TERMS = [
  /\bR\s*[-_ ]?\s*18\s*G?\b/i,
  /(?:^|[\s([{<])18\s*\+(?:$|[\s)\]}>.,!?])/i,
  /18禁|成人向け|成人指定|成人作品|成年向け|アダルト|エロ|裸|下着/i,
  /\bNSFW\b/i,
  /\bnot\s+safe\s+for\s+work\b/i,
  /\badult(?:[- ]only|[- ]oriented| content| material)?\b/i,
  /\bage[- ]restricted\b/i,
  /\bmature[- ](?:content|audience)\b/i,
  /\bsexually\s+explicit\b/i,
  /\b(?:nude|nudity|naked|lewd|erotic|porn(?:ography)?|hentai|fetish|lingerie|underwear)\b/i
]

function decodeAttribute(value: string): string {
  return value
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code)
      return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '�'
    })
}

function parseTagAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {}
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attributes[match[1].toLowerCase()] = decodeAttribute(match[2] ?? match[3] ?? match[4] ?? '')
  }
  return attributes
}

export function containsAgeRestrictedBoothText(...values: unknown[]): boolean {
  const text = values.filter((value): value is string => typeof value === 'string').join(' ').replace(/\s+/g, ' ')
  if (!text) return false
  return RESTRICTED_CONTENT_TERMS.some((pattern) => pattern.test(text))
}

/** Detect explicit rating metadata without scanning unrelated site navigation text. */
export function hasAgeRestrictedBoothMetadata(markup: string): boolean {
  if (!markup) return false

  for (const match of markup.matchAll(/<(?:meta|[a-z][\w:-]*)\b[^>]*>/gi)) {
    const attributes = parseTagAttributes(match[0])
    const key = `${attributes.name ?? ''} ${attributes.property ?? ''} ${attributes.itemprop ?? ''}`.toLowerCase()
    const explicitRatingValues = [
      attributes['data-age-rating'],
      attributes['data-content-rating'],
      attributes['data-rating'],
      attributes['content-rating'],
      attributes.rating
    ].filter(Boolean)
    const metaRatingValues = /(?:rating|age|audience|contentrating)/i.test(key) ? [attributes.content] : []
    if (containsAgeRestrictedBoothText(...explicitRatingValues, ...metaRatingValues)) return true
    if (/(?:data-adult|data-nsfw|data-age-restricted)/i.test(match[0])) {
      const value = attributes['data-adult'] ?? attributes['data-nsfw'] ?? attributes['data-age-restricted'] ?? ''
      if (/^(?:1|true|yes|adult|restricted|r[-_ ]?18|nsfw)$/i.test(value.trim())) return true
    }
    if (attributes.itemprop?.toLowerCase() === 'isfamilyfriendly' && /^(?:false|0)$/i.test(attributes.content ?? attributes.value ?? '')) return true
  }

  // Product JSON-LD can carry a canonical content rating even when the visible
  // card omits its badge. Restrict the check to structured rating fields.
  if (/(?:"contentRating"\s*:\s*"(?:R\s*[-_ ]?18|18\s*\+|adult|mature)|"isFamilyFriendly"\s*:\s*false)/i.test(markup)) return true
  return false
}

export function isAgeRestrictedBoothPublication(markup: string, ...textValues: unknown[]): boolean {
  return hasAgeRestrictedBoothMetadata(markup) || containsAgeRestrictedBoothText(...textValues)
}
