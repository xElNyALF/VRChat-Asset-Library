# BOOTH integrated catalogue — Update 34

Version: 0.1.23

## Implemented

- Replaced the old external-search-style BOOTH page with an in-app catalogue fed by public BOOTH result pages.
- Added the main VRChat 3D catalogue and the available subcategories used by this product: characters, clothing, shoes, accessories, hair, textures, motion/animation, environments/worlds, VRoid, other 3D models and tools/systems.
- Kept the app scope focused on digital VRChat-related resources. Non-applicable and unsuitable catalogue categories/listings are excluded from the explorer.
- Added search by keyword, creator/product words, and optional avatar name. The avatar name is a search term only; it is not treated as verified compatibility.
- Added BOOTH ordering options: default popularity, newest, most wish-listed, price low-to-high and high-to-low.
- Added native BOOTH tags for `Sale` and `free`; free listings are additionally constrained to zero price.
- Added minimum/maximum price filters (except when the free-only mode already constrains price to zero).
- Added paginated loading, 90-second in-memory cache, request de-duplication and shared 2.2-second BOOTH request pacing.
- Added in-app product cards and a quick-view panel with title, shop, image, price and original product page. Admin users can pass a product to the existing BOOTH/Gemini import flow.
- Kept all catalogue requests anonymous: no login session, no adult verification cookies and no age-gate bypass parameters. Explicitly restricted listings are excluded.

## Source and request behavior

The explorer reads public result pages from BOOTH on demand. It does not crawl or download the entire marketplace. The user chooses a category/filter and requests the next page; only those pages are fetched. Repeated identical requests use a short in-memory cache. Requests share the existing BOOTH queue used by the importer.

BOOTH's October 10, 2025 guideline update says reasonable public-information collection to improve user experience can be acceptable, while harmful scraping and excessive load remain excluded and the policy can change. The implementation therefore uses user-driven pagination, caching and request spacing, and should be revised if BOOTH changes its guidance.

## Important limitations

- The catalogue scope is the public digital 3D/VRChat-related inventory, not every BOOTH category such as books, music or physical goods.
- Results depend on BOOTH's current public HTML and filters. A site markup change may require parser updates.
- A `Sale` tag indicates that BOOTH returned the item under that tag; it does not guarantee a percentage markdown is displayed. A percentage is shown only when both old and current prices are available in the listing markup. Always verify price, variants and sale period on the original product page.
- Avatar-name filtering performs a text search; it does not prove compatibility. Compatibility needs creator-confirmed information or separate validation.
- Prices are presented in JPY as published by BOOTH. Purchase and checkout remain on BOOTH.
