import type { Asset, AssetCategory, AvatarBase, PriceType } from './types'
export interface AvatarAssetScope {
  /** Regular add-ons explicitly linked to the selected avatar. */
  compatibleAssets: Asset[]
  /** Library assets matched as mandatory dependencies of the base or its compatible add-ons. */
  requiredAssets: Asset[]
}

/**
 * Builds the per-avatar library view without duplicating records. Assets referenced by a
 * mandatory requirement stay separate from the normal add-on collection and can be exposed
 * with an explicit UI toggle.
 */
export function getAvatarAssetScope(assets: Asset[], base: AvatarBase): AvatarAssetScope {
  const linkedAssets = assets.filter((asset) => asset.bases.some((item) => item.id === base.id))
  const requiredIds = new Set<number>()
  const collectMandatoryMatches = (requirements: Asset['requirements'] | AvatarBase['requirements']) => {
    for (const requirement of requirements ?? []) {
      const isMandatory = requirement.required === true || requirement.relation === 'required'
      if (isMandatory && typeof requirement.matchedAssetId === 'number' && Number.isInteger(requirement.matchedAssetId)) requiredIds.add(requirement.matchedAssetId)
    }
  }

  collectMandatoryMatches(base.requirements)
  linkedAssets.forEach((asset) => collectMandatoryMatches(asset.requirements))

  const requiredAssets = assets.filter((asset) => requiredIds.has(asset.id))
  const requiredSet = new Set(requiredAssets.map((asset) => asset.id))
  const compatibleAssets = linkedAssets.filter((asset) => !requiredSet.has(asset.id))
  return { compatibleAssets, requiredAssets }
}

/** Returns the selected avatar's add-ons, optionally including matched mandatory dependencies. */
export function getAvatarAssetsForBase(assets: Asset[], base: AvatarBase, includeRequired = false): Asset[] {
  const scope = getAvatarAssetScope(assets, base)
  if (!includeRequired || scope.requiredAssets.length === 0) return scope.compatibleAssets
  const visibleIds = new Set([...scope.compatibleAssets, ...scope.requiredAssets].map((asset) => asset.id))
  return assets.filter((asset) => visibleIds.has(asset.id))
}

export function categoryDisplayName(category: AssetCategory): string {
  if (category === 'Ropa') return 'Vestimentas'
  if (category === 'Zapatos') return 'Calzado'
  return category
}


export interface CatalogFilters {
  baseId?: number | null
  category?: AssetCategory | null
  creator?: string | null
  priceType?: PriceType | null
  query?: string
  favoritesOnly?: boolean
  sort?: 'recent' | 'name' | 'creator' | 'manual'
}

export function filterCatalog(assets: Asset[], filters: CatalogFilters = {}): Asset[] {
  let result = assets.filter((asset) => {
    if (filters.baseId && !asset.bases.some((base) => base.id === filters.baseId)) return false
    if (filters.category && asset.category !== filters.category) return false
    if (filters.creator && filters.creator !== 'all' && asset.creator !== filters.creator) return false
    if (filters.priceType && asset.priceType !== filters.priceType) return false
    if (filters.favoritesOnly && !asset.isFavorite) return false
    if (filters.query?.trim()) {
      const term = filters.query.trim().toLocaleLowerCase()
      const searchable = [asset.name, asset.creator, asset.category, asset.description, ...asset.bases.map((base) => base.name)]
        .join(' ')
        .toLocaleLowerCase()
      if (!searchable.includes(term)) return false
    }
    return true
  })

  if (filters.sort === 'name') result = [...result].sort((a, b) => a.name.localeCompare(b.name, 'es'))
  else if (filters.sort === 'creator') result = [...result].sort((a, b) => a.creator.localeCompare(b.creator, 'es'))
  else if (filters.sort === 'recent') result = [...result].sort((a, b) => b.id - a.id)
  // manual preserves the database order supplied by sort_order.
  return result
}

export function isAllowedHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function safeFileName(value: string): string {
  return value.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 120) || 'asset-file'
}
