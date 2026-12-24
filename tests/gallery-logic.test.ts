import { describe, expect, it } from 'vitest'
import { normalizeGalleryKeys } from '../src/shared/gallery-logic'

describe('normalizeGalleryKeys', () => {
  it('removes placeholders and preserves the original gallery order', () => {
    expect(normalizeGalleryKeys(['placeholder', 'custom/first.png', 'custom/second.png']))
      .toEqual(['custom/first.png', 'custom/second.png'])
  })

  it('removes duplicate references without changing the first occurrence', () => {
    expect(normalizeGalleryKeys(['custom/a.png', 'custom/a.png', 'custom/b.png']))
      .toEqual(['custom/a.png', 'custom/b.png'])
  })

  it('returns an empty list when no valid gallery images exist', () => {
    expect(normalizeGalleryKeys([' ', 'PLACEHOLDER', ''])).toEqual([])
  })

  it('filters the catalog cover from legacy gallery associations without reordering other images', () => {
    expect(normalizeGalleryKeys(['custom/catalog-cover.webp', 'custom/gallery-one.png', 'custom/gallery-two.png'], 'custom/catalog-cover.webp'))
      .toEqual(['custom/gallery-one.png', 'custom/gallery-two.png'])
  })
})
