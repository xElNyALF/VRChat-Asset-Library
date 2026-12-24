# Update 38 — BOOTH Cover Loading Fix

## Problem
The BOOTH catalogue rendered external CDN image URLs directly and explicitly set `referrerPolicy="no-referrer"`. This removed the BOOTH origin from image requests and could cause the image CDN to refuse hotlinked cover requests. It also made image delivery depend entirely on Chromium's external image request behavior.

## Changes
- Added the privileged `booth-image://` Electron protocol.
- The protocol only accepts BOOTH product-image path shapes on the `booth.pximg.net` CDN.
- Main process fetches images with a BOOTH page Referer and a browser-compatible Accept/User-Agent header.
- Redirects are checked to ensure the final host remains `booth.pximg.net`.
- Restricts response MIME types to JPEG, PNG, and WebP and limits image size to 8 MB.
- Adds a 10-minute in-memory cache with request deduplication and a 100-entry cap.
- The renderer converts verified CDN URLs to the local custom protocol and no longer forces `no-referrer`.
- Added `booth-image:` to the image CSP allowlist.

## Security and privacy
- No login cookies or BOOTH account session are sent.
- The proxy cannot fetch arbitrary internet URLs; it only maps verified image paths to `https://booth.pximg.net`.
- Only public product covers are fetched. No product files are downloaded.

## Validation limits
- Source-level syntax and project archive validation are performed for this release.
- A live Electron/Windows test and full dependency-backed build must still be run on the user's machine because npm dependencies are not installed in the preparation environment.
