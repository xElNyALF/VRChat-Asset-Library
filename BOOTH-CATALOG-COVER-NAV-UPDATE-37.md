# BOOTH Catalog Covers & Navigation — Update 37

Version: `0.1.27`

## Changes

- Corrected BOOTH product image selection so the catalog prefers images inside the exact product link.
- When a card-level fallback is needed, accept only BOOTH CDN images whose path contains the current publication ID (`/i/<item-id>/`), avoiding shop avatars and neighboring-card images.
- Prefer the highest-resolution entry from `srcset` before lower-resolution lazy-load fields.
- Improve title extraction by checking product-specific data attributes, title/name elements, headings, and matching product anchors.
- Skip cards whose only title is a generic tag such as `VRChat`, rather than showing that tag as the product name.
- Keep the product image fully visible in the square catalog cover area (`object-fit: contain`) to avoid cropping original publication artwork.
- Compact the BOOTH header, search, category navigation, sorting and price filters so the catalog results appear earlier on screen.
- Remove the extra per-card “Detalles” button; the product cover and title already open the in-app detail panel, closer to BOOTH's native listing layout.
- Rename the main navigation and the base catalog heading from “Modelos y Bases” to “Bases”.

## Preserved behavior

- In-app BOOTH catalog, search, categories, popular/new/wishlist/price sorting, offers, free listings, pagination and product detail preview.
- The existing import handoff to the BOOTH/Gemini import flow.
- All-age listing safeguards and exclusion of out-of-scope categories.
- Local library data, downloads, themes, SQLite and the rest of the application.

## Image sourcing

The catalog continues to use original public image URLs returned by BOOTH's page markup. It does not synthesize cover URLs, substitute demo pictures, or store BOOTH images as local product assets. If a valid publication-specific cover cannot be found, the card displays the “Portada no disponible” fallback instead of showing an unrelated image.
