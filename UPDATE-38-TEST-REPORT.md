# Update 38 — BOOTH Covers

## Changes validated
- Added the `booth-image://` privileged Electron protocol.
- Renderer now routes BOOTH CDN product-cover URLs through the main process instead of loading them directly.
- Main-process allowlist accepts only BOOTH product-image URL paths (`/<shop-uuid>/i/<item-id>/<image-uuid>[_variant].jpg|png|webp`).
- Requests use `Referer: https://booth.pm/` and a browser-compatible Accept/User-Agent.
- Redirect destinations are checked to remain on `booth.pximg.net`.
- Content-type and 8 MB response-size limits are enforced.
- In-memory 10-minute cache, request deduplication, 100-entry and 64 MB limits added.
- CSP allows the `booth-image:` scheme for images.
- Package and lockfile versions synchronized to 0.1.28.

## Tests performed
- TypeScript/TSX transpilation: 19 source files, 0 syntax diagnostics.
- URL allowlist smoke test: accepts a BOOTH product image URL matching the published pattern; rejects an unrelated URL.
- ZIP integrity: verified with `unzip -t`.

## Not performed
- Full TypeScript typecheck, Vitest, Electron build, and live BOOTH image request from a running Windows app were not performed because project dependencies are not installed in this environment and outbound requests from the container are unavailable.

## Notes
The root cause candidate found in Update 37 was the explicit `referrerPolicy="no-referrer"` on the image element, which stripped the BOOTH origin from the image request. Update 38 routes image retrieval through Electron and supplies a BOOTH Referer directly. A live test in Windows is still required to confirm CDN behavior in the user's environment.
