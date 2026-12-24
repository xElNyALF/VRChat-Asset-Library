# Update 33 — BOOTH Explorer

Version: `0.1.22`

## Added

- Added a dedicated BOOTH entry in the main navigation.
- Added VRChat-focused 3D marketplace categories: 3D Models, 3D Characters, 3D Clothing, 3D Shoes, 3D Accessories, 3D Hair, 3D Textures, 3D Props and 3D Tools & Systems.
- Added keyword search, optional avatar-name search hint, category search and VRChat tag filters.
- Added keyword-based promotional searches (`SALE`, `セール`, `%OFF`) and a public free-tag search (`無料`).
- Added a direct BOOTH product URL hand-off into the existing BOOTH import preview/Gemini workflow for administrator mode.
- Added responsive Liquid Glass styling for the page and compacted the top navigation for smaller desktop widths.

## Important behavior and limits

- Results are opened on the official BOOTH website in the system browser. The app does not scrape, mirror, or bulk-copy BOOTH catalog listings.
- The optional avatar name is included as a search term only. It does not establish actual compatibility; the creator's product description must be checked.
- Promotional terms are text searches, not a verified live discount/price API. Confirm current sale price and expiration on the product page.
- The `無料` tag is a marketplace tag search and does not guarantee every product variant is free.
- Product import reuses the existing BOOTH importer and requires administrator mode. Users can always open the original product page.
- The official BOOTH site controls its own age restrictions and product availability; the app does not add age-bypass parameters.
