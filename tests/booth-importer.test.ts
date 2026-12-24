import { describe, expect, it } from 'vitest'
import { parseBoothProductHtml } from '../src/main/services/booth-importer'

const productPage = `<!doctype html>
<html><head>
<meta property="og:title" content="Original 3D Model - Miltina Outfit | BOOTH" />
<meta property="og:description" content="An outfit for VRChat avatars. Includes Unity Package and FBX files." />
<meta property="og:image" content="https://booth.pximg.net/01965/i/6538026/cover_base_resized.jpg" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Original 3D Model - Miltina Outfit","description":"An outfit for VRChat avatars. Includes Unity Package and FBX files.","brand":{"name":"DOLOS art"},"image":["https://booth.pximg.net/01965/i/6538026/cover_base_resized.jpg","https://booth.pximg.net/01965/i/6538026/detail_base_resized.jpg"]}</script>
</head><body>
<a href="https://dolosart.booth.pm">DOLOS art</a>
<img src="https://booth.pximg.net/01965/i/6538026/cover_base_resized.jpg" />
<img data-src="https://booth.pximg.net/01965/i/6538026/detail_base_resized.jpg" />
<img src="https://booth.pximg.net/c/72x72_a2_g5/01965/i/6538026/thumb_base_resized.jpg" />
</body></html>`

describe('BOOTH public product metadata parser', () => {
  it('extracts title, creator, description, gallery and safe format/category suggestions', () => {
    const result = parseBoothProductHtml(productPage, 'https://booth.pm/en/items/6538026')
    expect(result.productId).toBe('6538026')
    expect(result.title).toBe('Original 3D Model - Miltina Outfit')
    expect(result.creator).toBe('DOLOS art')
    expect(result.description).toContain('Unity Package')
    expect(result.imageUrls).toHaveLength(2)
    expect(result.coverUrl).toContain('cover_base_resized.jpg')
    expect(result.categorySuggestion).toBe('Ropa')
    expect(result.formatSuggestion).toContain('Unity Package')
    expect(result).not.toHaveProperty('price')
  })

  it('accepts canonical and creator-subdomain BOOTH product URLs', () => {
    expect(parseBoothProductHtml(productPage, 'https://booth.pm/en/items/6538026').productId).toBe('6538026')
    expect(parseBoothProductHtml(productPage, 'https://dolosart.booth.pm/items/6538026').productId).toBe('6538026')
  })

  it('rejects non-BOOTH URLs and non-product paths', () => {
    expect(() => parseBoothProductHtml(productPage, 'https://example.com/items/6538026')).toThrow(/booth\.pm/i)
    expect(() => parseBoothProductHtml(productPage, 'https://booth.pm/en/users/123')).toThrow(/página de producto/i)
    expect(() => parseBoothProductHtml(productPage, 'https://fakebooth.pm/en/items/6538026')).toThrow(/booth\.pm/i)
  })


  it('prefers the full nested product description over a short social meta description', () => {
    const html = productPage.replace(
      '</body>',
      '<div class="item-description"><div><p>Includes the original avatar package.</p><div><p>Files: Avatar.fbx and Avatar.unitypackage.</p></div><p>Unity 2022.3.22f1 and VRChat SDK3 compatibility.</p></div></div></body>'
    )
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    expect(result.description).toContain('Unity 2022.3.22f1')
    expect(result.formatSuggestion).toContain('Unity Package')
    expect(result).not.toHaveProperty('price')
    expect(result.formatSuggestion).toContain('FBX')
  })


  it('suggests clothing from common Japanese BOOTH terms without importing any price fields', () => {
    const html = productPage.replaceAll('Original 3D Model - Miltina Outfit', 'オリジナルVRChat衣装 ワンピース')
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    expect(result.categorySuggestion).toBe('Ropa')
    expect(result).not.toHaveProperty('price')
  })

  it('does not import arbitrary external images or BOOTH thumbnail derivatives', () => {
    const html = productPage.replace('</body>', '<img src="https://evil.example/payload.jpg"><img src="https://booth.pximg.net/c/72x72_a2_g5/01965/i/6538026/small.jpg"></body>')
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    expect(result.imageUrls.every((url) => url.startsWith('https://booth.pximg.net/'))).toBe(true)
    expect(result.imageUrls.some((url) => url.includes('/c/'))).toBe(false)
  })

  it('detects VRChat avatar dependencies and preserves required/optional context', () => {
    const html = productPage.replace('</body>', `<div class="item-description">
      <p>Required: lilToon shader 1.8.5 and Modular Avatar.</p>
      <p>Poiyomi is optional. VRCFury is recommended.</p>
      <p>Use Unity 2022.3.22f1.</p>
    </div></body>`)
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    const byKey = new Map(result.requirements.map((item) => [item.key, item]))
    expect(byKey.get('liltoon')?.required).toBe(true)
    expect(byKey.get('liltoon')?.version).toBe('1.8.5')
    expect(byKey.get('modular-avatar')?.required).toBe(true)
    expect(byKey.get('poiyomi')?.required).toBe(false)
    expect(byKey.get('vrcfury')?.required).toBe(false)
    expect(byKey.get('unity-editor')?.version).toBe('2022.3.22f1')
    expect(byKey.get('unity-editor')?.kind).toBe('unity')
  })


  it('detects Japanese requirements, SDK minimum versions, tested Unity versions, and feature notes separately', () => {
    const japaneseDescription = `
      <div class="item-description">
        <p>＋注意事項＋</p>
        <p>▲unityにインポートする際は、以下2点を予めインポートをお済ませください。</p>
        <ul><li>liltoon</li><li>VRChat SDK3.70以降</li></ul>
        <p>▲VRCConstraintを使用しているので、VRChatSDK3.70以降をご使用ください。</p>
        <p>▲unity2022.3.22f1以外での動作は確認しておりません。</p>
      </div>`
    const html = productPage
      .replace('Original 3D Model - Miltina Outfit', 'オリジナル3Dモデル「しなの」')
      .replace('</body>', `${japaneseDescription}</body>`)
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    const byKey = new Map(result.requirements.map((item) => [item.key, item]))

    expect(result.canonicalNameSuggestion).toBe('Shinano')
    expect(result.title).toContain('しなの')
    expect(byKey.get('liltoon')?.relation).toBe('required')
    expect(byKey.get('liltoon')?.required).toBe(true)
    expect(byKey.get('vrchat-sdk-avatars')?.relation).toBe('required')
    expect(byKey.get('vrchat-sdk-avatars')?.required).toBe(true)
    expect(byKey.get('vrchat-sdk-avatars')?.version).toBe('3.70+')
    expect(byKey.get('vrc-constraint-feature')?.relation).toBe('feature')
    expect(byKey.get('vrc-constraint-feature')?.required).toBe(false)
    expect(byKey.get('vrc-constraint-feature')?.version).toBeNull()
    expect(byKey.get('unity-editor')?.relation).toBe('tested-on')
    expect(byKey.get('unity-editor')?.required).toBe(false)
    expect(byKey.get('unity-editor')?.version).toBe('2022.3.22f1')
  })

  it('suggests canonical Miltina name while preserving the original Japanese title', () => {
    const html = productPage.replace('Original 3D Model - Miltina Outfit', 'オリジナル3Dモデル「ミルティナ」')
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    expect(result.canonicalNameSuggestion).toBe('Miltina')
    expect(result.title).toContain('ミルティナ')
  })

  it('does not invent requirements when the description does not mention known dependencies', () => {
    const html = productPage.replace('</body>', '<div class="item-description"><p>Includes an FBX and Unity Package for a VRChat outfit.</p></div></body>')
    const result = parseBoothProductHtml(html, 'https://booth.pm/en/items/6538026')
    expect(result.requirements).toHaveLength(0)
  })


  it('blocks direct import when the BOOTH product has an adult age-rating marker', () => {
    const restricted = productPage.replace('</head>', '<meta name="rating" content="adult" /></head>')
    expect(() => parseBoothProductHtml(restricted, 'https://booth.pm/en/items/6538026'))
      .toThrow(/clasificación de contenido restringido/i)
  })

  it('blocks direct import when structured BOOTH metadata marks a product as not family friendly', () => {
    const restricted = productPage.replace('"name":"Original 3D Model - Miltina Outfit",', '"name":"Original 3D Model - Miltina Outfit","isFamilyFriendly":false,')
    expect(() => parseBoothProductHtml(restricted, 'https://booth.pm/en/items/6538026'))
      .toThrow(/clasificación de contenido restringido/i)
  })

})
