import { describe, expect, it } from 'vitest'
import { BOOTH_CATALOG_CATEGORIES, buildBoothCatalogUrl, buildBoothOfferUrl, isValidBoothProductUrl } from '../src/shared/booth-explorer'

describe('BOOTH explorer URLs', () => {
  it('opens official VRChat-tagged 3D category results', () => {
    const url = new URL(buildBoothCatalogUrl({ category: '3D Clothing' }))
    expect(url.origin).toBe('https://booth.pm')
    expect(url.pathname).toBe('/en/browse/3D%20Clothing')
    expect(url.searchParams.getAll('tags[]')).toContain('VRChat')
  })

  it('adds user keywords without linking the catalogue to locally registered avatars', () => {
    const url = new URL(buildBoothCatalogUrl({ category: '3D Models', query: 'vestido' }))
    expect(url.searchParams.get('q')).toBe('vestido')
    expect(url.searchParams.getAll('tags[]')).toContain('VRChat')
  })

  it('adds the free-download tag without removing the VRChat tag', () => {
    const url = new URL(buildBoothCatalogUrl({ freeOnly: true }))
    expect(url.searchParams.getAll('tags[]')).toEqual(['VRChat', 'free'])
  })

  it('creates a keyword-based offer search and preserves the category', () => {
    const url = new URL(buildBoothOfferUrl({ category: '3D Clothing', offerTerm: 'セール' }))
    expect(url.pathname).toBe('/en/browse/3D%20Clothing')
    expect(url.searchParams.has('q')).toBe(false)
    expect(url.searchParams.getAll('tags[]')).toContain('VRChat')
  })

  it('rejects non-BOOTH URLs and non-product paths for in-app importing', () => {
    expect(isValidBoothProductUrl('https://booth.pm/en/items/1234567')).toBe(true)
    expect(isValidBoothProductUrl('https://shop.example/items/1234567')).toBe(false)
    expect(isValidBoothProductUrl('http://booth.pm/en/items/1234567')).toBe(false)
    expect(isValidBoothProductUrl('https://booth.pm/en/browse/3D%20Models')).toBe(false)
  })
})

// Additional edge cases for the Update 33 integration.
describe('BOOTH explorer safety and fallback behavior', () => {
  it('does not expose VRoid or unrelated world categories in the focused VRChat catalogue', () => {
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === 'VRoid')).toBe(false)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Environments / World')).toBe(false)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Shoes')).toBe(true)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Hair')).toBe(true)
  })

  it('falls back to the general 3D category for an unknown category', () => {
    const url = new URL(buildBoothCatalogUrl({ category: 'Injected Category' }))
    expect(url.pathname).toBe('/en/browse/3D%20Models')
    expect(url.searchParams.getAll('tags[]')).toContain('VRChat')
  })

  it('normalizes control characters in search terms', () => {
    const url = new URL(buildBoothCatalogUrl({ query: '  dress\nShinano\t  ' }))
    expect(url.searchParams.get('q')).toBe('dress Shinano')
  })

  it('does not accept lookalike domains or non-HTTPS imports', () => {
    expect(isValidBoothProductUrl('https://evilbooth.pm/en/items/1234567')).toBe(false)
    expect(isValidBoothProductUrl('http://booth.pm/en/items/1234567')).toBe(false)
  })
})
