# Update 41 — BOOTH all-ages content filter

## Scope

This update does not add a section for browsing adult or sexually explicit listings. It adds a visible, always-on content-safety filter to the BOOTH integration.

## Changes

- Added a shared BOOTH age-rating classifier for listing cards and product pages.
- Excludes listings whose visible text, title, card attributes, metadata or product structured data clearly marks them as age-restricted (for example R-18, 18+, 18禁, adult or NSFW).
- Prevents a directly pasted BOOTH product URL from entering the BOOTH import preview when the product has a clear restricted-age marker.
- Keeps the all-ages filter active in the BOOTH catalogue and displays its status in the catalogue and Settings.
- Does not use account cookies, age-gate bypasses or private BOOTH endpoints.
- Does not change SQLite schema, local assets, downloads, themes or the other catalogue screens.

## Behavior and limitations

The filter is conservative and relies on the public labels and metadata BOOTH exposes. If a listing does not expose an age rating or any clear restricted-content signal, the app cannot guarantee its classification solely from public catalogue HTML. The app does not attempt to reveal, search for or open age-restricted content.
