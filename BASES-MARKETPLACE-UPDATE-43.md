# Update 43 — BOOTH Compact Toolbar & Bases Marketplace Layout

- Application version: `0.1.33`
- Base: Update 42 (`0.1.32`)

## Changes

### BOOTH
- Reduced vertical padding and gaps in the BOOTH page header, all-ages notice, search toolbar, category navigation, sort controls, and discovery tabs.
- Preserved the existing product grid, cover sizing, sale/free filters, category behavior, pagination, details and import flow.

### Bases
- Reworked the existing Bases screen to use the same compact marketplace presentation as BOOTH.
- Added an in-page search field, synchronized with the existing global library search.
- Added status filters: All, Installed, and Not installed.
- Added sorting: original/manual order, newest, name, and creator.
- Changed base covers to square, image-led tiles with compact title, creator and installation status.
- Kept base details, context actions, edit/delete, cover management and manual drag ordering. Drag ordering is enabled only when the catalogue is unfiltered and uses the original order.

## Data and compatibility
- No database schema or migration changes.
- No changes to downloads, BOOTH scraping, content-safety filtering, UnityPackage import, Gemini, or local storage.
- Search uses the existing library query state; base filters and sorting are view-only.
