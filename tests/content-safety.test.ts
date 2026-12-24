import { describe, expect, it } from 'vitest'
import { containsAgeRestrictedBoothText, hasAgeRestrictedBoothMetadata, isAgeRestrictedBoothPublication } from '../src/shared/content-safety'

describe('BOOTH all-ages content filter', () => {
  it('keeps ordinary VRChat listings available', () => {
    expect(isAgeRestrictedBoothPublication('<li class="item-card">', 'Casual outfit for VRChat', 'Includes UnityPackage and textures.')).toBe(false)
  })

  it('detects common age-restricted labels in multiple languages', () => {
    expect(containsAgeRestrictedBoothText('R-18')).toBe(true)
    expect(containsAgeRestrictedBoothText('18+')).toBe(true)
    expect(containsAgeRestrictedBoothText('18禁')).toBe(true)
    expect(containsAgeRestrictedBoothText('NSFW')).toBe(true)
    expect(containsAgeRestrictedBoothText('成人向け')).toBe(true)
  })

  it('detects explicit age-rating metadata on listing cards', () => {
    expect(hasAgeRestrictedBoothMetadata('<li data-age-rating="R18">')).toBe(true)
    expect(hasAgeRestrictedBoothMetadata('<li data-adult="true">')).toBe(true)
    expect(hasAgeRestrictedBoothMetadata('<meta name="rating" content="adult">')).toBe(true)
    expect(hasAgeRestrictedBoothMetadata('<script type="application/ld+json">{"isFamilyFriendly":false}</script>')).toBe(true)
  })

  it('does not treat unrelated metadata as an age restriction', () => {
    expect(hasAgeRestrictedBoothMetadata('<li data-product-id="123" data-category="clothing">')).toBe(false)
  })
})
