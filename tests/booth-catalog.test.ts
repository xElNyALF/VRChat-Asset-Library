import { describe, expect, it } from 'vitest'
import { buildBoothListingUrl, parseBoothCatalogHtml } from '../src/main/services/booth-catalog'
import { BOOTH_CATALOG_CATEGORIES } from '../src/shared/booth-explorer'

describe('BOOTH integrated catalog', () => {
  it('builds a paginated digital VRChat category request with sort order', () => {
    const url = new URL(buildBoothListingUrl({ category: '3D Clothing', sort: 'new', page: 3, query: 'dress' }))
    expect(url.origin).toBe('https://booth.pm')
    expect(url.pathname).toBe('/en/browse/3D%20Clothing')
    expect(url.searchParams.getAll('tags[]')).toContain('VRChat')
    expect(url.searchParams.get('type')).toBe('digital')
    expect(url.searchParams.get('sort')).toBe('new')
    expect(url.searchParams.get('page')).toBe('3')
    expect(url.searchParams.get('q')).toBe('dress')
    expect(url.searchParams.has('adult')).toBe(false)
  })

  it('uses BOOTH native tags for sale and free catalogue filters', () => {
    const freeUrl = new URL(buildBoothListingUrl({ mode: 'free' }))
    expect(freeUrl.searchParams.get('max_price')).toBe('0')
    expect(freeUrl.searchParams.getAll('tags[]')).toContain('free')
    const saleUrl = new URL(buildBoothListingUrl({ mode: 'offers', category: '3D Models' }))
    expect(saleUrl.searchParams.getAll('tags[]')).toContain('Sale')
    expect(saleUrl.searchParams.has('q')).toBe(false)
    expect(saleUrl.searchParams.has('adult')).toBe(false)
  })

  it('uses BOOTH default popularity ranking when Popular is selected', () => {
    const url = new URL(buildBoothListingUrl({ sort: 'popular' }))
    expect(url.searchParams.has('sort')).toBe(false)
  })


  it('omits categories outside the suitable VRChat asset scope', () => {
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Props')).toBe(false)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Clothing')).toBe(true)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Shoes')).toBe(true)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Hair')).toBe(true)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Motion & Animation')).toBe(true)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === 'VRoid')).toBe(false)
    expect(BOOTH_CATALOG_CATEGORIES.some((category) => category.value === '3D Environments / World')).toBe(false)
  })

  it('parses an all-ages card with creator, image, price and verified markdown price', () => {
    const html = `
      <div class="results-count">Results 4,321</div>
      <ul>
        <li class="item-card">
          <a href="/en/items/12345"><img src="https://booth.pximg.net/example/i/12345/cover.jpg" alt="Winter Outfit for VRChat"></a>
          <a href="/en/items/12345">Winter Outfit for VRChat SALE</a>
          <a href="https://sample-shop.booth.pm/">Sample Shop</a>
          <del>2,000 JPY</del><span class="price">1,200 JPY</span>
        </li>
      </ul>
      <a rel="next" href="?page=2">Next</a>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Clothing?tags%5B%5D=VRChat', 1)
    expect(result.totalCount).toBe(4321)
    expect(result.hasNextPage).toBe(true)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      id: '12345',
      creator: 'Sample Shop',
      priceYen: 1200,
      originalPriceYen: 2000,
      salePercent: 40,
      isSale: true,
      ageRating: 'all-ages'
    })
    expect(result.items[0].imageUrl).toContain('booth.pximg.net')
  })

  it('keeps the broad model catalogue from surfacing the excluded props subcategory', () => {
    const html = `<li class="item-card"><span>3D Props</span><a href="/en/items/33333">Generic catalogue item</a><span>500 JPY</span></li><li class="item-card"><span>3D Clothing</span><a href="/en/items/44444">Everyday outfit</a><span>900 JPY</span></li><li class="item-card"><span>VRoid</span><a href="/en/items/55555">VRoid Hair Item</a><span>900 JPY</span></li><li class="item-card"><span>3D Environments &amp; World</span><a href="/en/items/66666">VRChat World Item</a><span>900 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items.map((item) => item.id)).toEqual(['44444'])
  })

  it('prefers BOOTH original cover metadata over a low-resolution placeholder', () => {
    const html = `<li class="item-card"><a href="/en/items/55554"><img src="https://booth.pximg.net/placeholder.gif" data-origin="https://booth.pximg.net/real/product/cover.jpg" alt="Avatar Outfit"></a><a href="/en/items/55554">Avatar Outfit</a><span>900 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Clothing?tags%5B%5D=VRChat')
    expect(result.items[0].imageUrl).toContain('/real/product/cover.jpg')
  })

  it('prefers the real lazy-loaded or largest BOOTH cover image over a placeholder', () => {
    const html = `<li class="item-card"><a href="/en/items/55555"><img src="https://booth.pximg.net/placeholder.gif" data-src="https://booth.pximg.net/c/500x500/example/cover.jpg" srcset="https://booth.pximg.net/c/150x150/example/cover.jpg 150w, https://booth.pximg.net/c/500x500/example/cover.jpg 500w" alt="Avatar Outfit"></a><a href="/en/items/55555">Avatar Outfit</a><span>900 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Clothing?tags%5B%5D=VRChat')
    expect(result.items[0].imageUrl).toContain('500x500')
  })

  it('does not return products explicitly marked R-18 or adult-only', () => {
    const html = `
      <li class="item-card"><a href="/en/items/11111">All Ages Outfit</a><span>1,000 JPY</span></li>
      <li class="item-card"><a href="/en/items/22222">R-18 Preview Item</a><span>R-18</span><span>1,000 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items.map((item) => item.id)).toEqual(['11111'])
  })

  it('rejects searches outside the catalogue content scope', () => {
    expect(() => buildBoothListingUrl({ query: 'adult content search' })).toThrow('Esta búsqueda no está disponible en el catálogo integrado.')
    expect(() => buildBoothListingUrl({ query: '3D Props' })).toThrow('Esta búsqueda no está disponible en el catálogo integrado.')
  })

  it('normalizes unknown sort and category values and rejects inverted price ranges', () => {
    const url = new URL(buildBoothListingUrl({ category: 'Injected', sort: 'popular', page: 0 } as never))
    expect(url.pathname).toBe('/en/browse/3D%20Models')
    expect(url.searchParams.get('page')).toBe('1')
    expect(() => buildBoothListingUrl({ minPrice: 2000, maxPrice: 1000 })).toThrow()
  })

  it('uses the publication-specific cover instead of a creator avatar or VRChat tag image', () => {
    const html = `
      <li class="item-card">
        <a href="https://sample-shop.booth.pm/"><img src="https://booth.pximg.net/profile/i/999/avatar.jpg" alt="Creator avatar"></a>
        <a href="/en/items/77777"><img src="https://booth.pximg.net/thumb/i/77777/old_100.jpg" data-origin="https://booth.pximg.net/thumb/i/77777/cover_200.jpg" srcset="https://booth.pximg.net/thumb/i/77777/cover_200.jpg 200w, https://booth.pximg.net/thumb/i/77777/cover_800.jpg 800w" alt="Original outfit cover"></a>
        <a href="/en/items/77777">VRChat</a>
        <h3 class="item-card__title">Original outfit for VRChat</h3>
        <a href="https://sample-shop.booth.pm/">Sample Shop</a>
        <span class="price">1,200 JPY</span>
      </li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Clothing?tags%5B%5D=VRChat')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].title).toBe('Original outfit for VRChat')
    expect(result.items[0].imageUrl).toContain('/i/77777/cover_800.jpg')
    expect(result.items[0].imageUrl).not.toContain('profile')
  })


  it('finds the exact product cover when BOOTH renders the thumbnail outside the title card', () => {
    const itemId = '5813187'
    const shopId = '74303897-809b-4efe-9e82-9eb4776adf66'
    const imageId = '2d1ef353-7deb-450c-bae6-362a4dd5ce59'
    const html = `
      <li class="item-card">
        <a href="/en/items/${itemId}">Kipfel original 3D model</a>
        <span class="price">5,500 JPY</span>
      </li>
      <div class="lazy-image-container">
        <img data-origin="https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg" alt="Kipfel cover">
      </div>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].imageUrl).toBe(`https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg`)
  })

  it('uses the largest exact-product image candidate found anywhere in the listing', () => {
    const itemId = '8129926'
    const shopId = '74303897-809b-4efe-9e82-9eb4776adf66'
    const imageId = '2d1ef353-7deb-450c-bae6-362a4dd5ce59'
    const html = `
      <li class="item-card"><a href="/en/items/${itemId}">Kunoichi Outfit</a><span class="price">1,200 JPY</span></li>
      <picture>
        <source srcset="https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg 1000w">
        <img src="https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg" alt="Kunoichi Outfit">
      </picture>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items[0].imageUrl).toContain(`/${shopId}/i/${itemId}/${imageId}_base_resized.jpg`)
  })

  it('finds the exact product cover stored as a background image on a non-image element', () => {
    const itemId = '5813187'
    const shopId = 'c80ffe79-d9d7-4481-bc64-40d80bcd71e6'
    const imageId = '9163df6c-cc4e-4a07-ace2-d22e3be58be8'
    const cover = `https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg`
    const html = `<li class="item-card"><a href="/en/items/${itemId}">Kipfel original 3D model</a><span>5,500 JPY</span><div class="lazy-cover" style="background-image:url('${cover}')"></div></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items[0].imageUrl).toBe(cover)
  })

  it('finds a product cover from data-image-url and escaped BOOTH script data', () => {
    const itemId = '5813187'
    const shopId = 'c80ffe79-d9d7-4481-bc64-40d80bcd71e6'
    const imageId = '9163df6c-cc4e-4a07-ace2-d22e3be58be8'
    const cover = `https://booth.pximg.net/${shopId}/i/${itemId}/${imageId}_base_resized.jpg`
    const html = `<li class="item-card"><a href="/en/items/${itemId}">Kipfel original 3D model</a><span>5,500 JPY</span><div data-image-url="${cover}"></div></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items[0].imageUrl).toBe(cover)
  })

  it('does not publish a card whose only title is the generic VRChat tag', () => {
    const html = `<li class="item-card"><a href="/en/items/88888">VRChat</a><span class="price">900 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Models?tags%5B%5D=VRChat')
    expect(result.items).toHaveLength(0)
  })


  it('excludes age-restricted listings identified by explicit card metadata', () => {
    const html = `
      <li class="item-card"><a href="/en/items/81001">Everyday cardigan for VRChat</a><span>900 JPY</span></li>
      <li class="item-card" data-age-rating="R-18"><a href="/en/items/81002">Character outfit</a><span>1,200 JPY</span></li>
      <li class="item-card" data-adult="true"><a href="/en/items/81003">Another digital item</a><span>1,300 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Clothing?tags%5B%5D=VRChat')
    expect(result.items.map((item) => item.id)).toEqual(['81001'])
  })

  it('excludes listings flagged by a content-rating data attribute', () => {
    const html = `
      <li class="item-card" data-content-rating="R18"><a href="/en/items/82001">Shoes for VRChat</a><span>900 JPY</span></li>
      <li class="item-card"><a href="/en/items/82002">Everyday boots for VRChat</a><span>1,100 JPY</span></li>`
    const result = parseBoothCatalogHtml(html, 'https://booth.pm/en/browse/3D%20Shoes?tags%5B%5D=VRChat')
    expect(result.items.map((item) => item.id)).toEqual(['82002'])
  })

})
