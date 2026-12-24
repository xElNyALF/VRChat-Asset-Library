/** Focused BOOTH categories for VRChat avatar resources. These mirror the relevant public 3D genres. */
export const BOOTH_CATALOG_CATEGORIES = [
  { value: '3D Models', label: 'Todo', shortLabel: 'Todo', description: 'Catálogo de modelos y complementos 3D etiquetados para VRChat.', icon: 'all' },
  { value: '3D Characters', label: 'Avatares y bases', shortLabel: 'Avatares', description: 'Personajes y bases de avatar.', icon: 'avatar' },
  { value: '3D Clothing', label: 'Vestimentas', shortLabel: 'Vestimentas', description: 'Ropa y conjuntos para avatares.', icon: 'clothing' },
  { value: '3D Shoes', label: 'Calzado', shortLabel: 'Calzado', description: 'Zapatos, botas y calzado para avatares.', icon: 'shoes' },
  { value: '3D Hair', label: 'Cabello', shortLabel: 'Cabello', description: 'Peinados y cabello para avatares.', icon: 'hair' },
  { value: '3D Accessories', label: 'Accesorios', shortLabel: 'Accesorios', description: 'Complementos y accesorios 3D.', icon: 'accessories' },
  { value: '3D Textures', label: 'Texturas y materiales', shortLabel: 'Texturas', description: 'Texturas y materiales para avatares.', icon: 'textures' },
  { value: '3D Motion & Animation', label: 'Animaciones', shortLabel: 'Animaciones', description: 'Animaciones y movimientos para contenido 3D.', icon: 'motion' },
  { value: '3D Tools & Systems', label: 'Herramientas y sistemas', shortLabel: 'Herramientas', description: 'Herramientas relacionadas con la creación para VRChat.', icon: 'tools' }
] as const

export type BoothCatalogCategory = (typeof BOOTH_CATALOG_CATEGORIES)[number]['value']

export interface BoothCatalogSearchInput {
  category?: string
  query?: string
  freeOnly?: boolean
}

const BOOTH_ORIGIN = 'https://booth.pm'
const VALID_CATEGORIES = new Set<string>(BOOTH_CATALOG_CATEGORIES.map((category) => category.value))

function cleanSearchTerm(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
    : ''
}

/** Builds a focused VRChat search URL on BOOTH itself. */
export function buildBoothCatalogUrl(input: BoothCatalogSearchInput = {}): string {
  const category = typeof input.category === 'string' && VALID_CATEGORIES.has(input.category)
    ? input.category
    : '3D Models'
  const url = new URL(`/en/browse/${encodeURIComponent(category)}`, BOOTH_ORIGIN)
  url.searchParams.append('tags[]', 'VRChat')
  url.searchParams.set('type', 'digital')

  const query = cleanSearchTerm(input.query)
  if (query) url.searchParams.set('q', query)
  if (input.freeOnly) url.searchParams.append('tags[]', 'free')

  return url.toString()
}

export function buildBoothOfferUrl(input: BoothCatalogSearchInput & { offerTerm?: string } = {}): string {
  const terms = [cleanSearchTerm(input.query), cleanSearchTerm(input.offerTerm || 'Sale')].filter(Boolean)
  const url = new URL(buildBoothCatalogUrl({ category: input.category, query: terms.filter((term) => !['sale', 'セール'].includes(term.toLowerCase())).join(' '), freeOnly: input.freeOnly }))
  url.searchParams.append('tags[]', 'Sale')
  return url.toString()
}

export function isValidBoothProductUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    const boothHost = url.hostname === 'booth.pm' || url.hostname.endsWith('.booth.pm')
    return url.protocol === 'https:' && boothHost && /^\/([a-z]{2}\/)?items\/\d+\/?$/i.test(url.pathname)
  } catch {
    return false
  }
}
