# Update 39 — BOOTH Cover Reliability Fix

Version: `0.1.29`

## What was wrong

The previous image parser only inspected the selected product-card fragment and exact product anchor. BOOTH's current listing markup can place a product thumbnail in a sibling/lazy-loading container outside that fragment. As a result, product title and price could parse correctly while `imageUrl` remained `null`, showing “Portada no disponible”.

The previous proxy also used Node's standalone `fetch()` and a generic root-page referrer. This did not reliably use Electron/Chromium's network configuration and could fail on systems that require the browser session's proxy handling.

## Changes

- Added a full-listing image scan as a fallback after inspecting the exact product anchor and card fragment.
- The fallback accepts an image only when its BOOTH CDN path contains the exact item ID (`/i/<item-id>/`), preventing creator avatars and neighboring product images from being selected.
- Reads `data-origin`, original/lazy URL attributes, `src`, `srcset`, `data-srcset`, `<source>` and inline CSS background URLs.
- Keeps the highest-resolution matching candidate where BOOTH provides `srcset` information.
- Switched image retrieval to Electron's `net.fetch()` so requests use Chromium's network stack and the default Electron session.
- Uses the individual public BOOTH product page as the referrer.
- Added a small request queue (3 concurrent requests, spaced starts), request de-duplication, short retries for transient 429/5xx/network failures, and the existing bounded cache.
- Allows the supported AVIF MIME type as well as JPEG, PNG and WebP.
- Keeps a strict host/path allowlist, response size limit, and redirect rejection. No BOOTH login cookies are sent and no product downloads are performed.
- Adds anonymous CORS response headers for the local image protocol.

## Preserved

- BOOTH catalog search, category filters, offers, free products, sorting and pagination.
- All-age and out-of-scope content filters.
- Existing library, SQLite, downloads, imports, themes and other application screens.

## Notes

The change fixes both sides of the failure: finding the cover URL in the listing markup and retrieving the resulting image in Electron. The real Windows/Electron network request still needs a live test on the user's machine because this preparation environment cannot reach `booth.pximg.net` directly.
