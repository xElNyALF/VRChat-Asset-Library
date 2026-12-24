# UI & Performance Update 05

Base: VRChat Asset Library — Refinement Update 04.

## Changes

- Removed the empty `0 compatibles` badge from avatar-base cards. The `Local` indicator remains visible only when a local file exists.
- Removed the redundant `Agregar base` button from the Bases page. Base creation continues through the main Importar flow, while editing existing bases remains available through their detail/context actions.
- Refined the collapsed sidebar control: quieter default appearance, centered alignment in collapsed mode, more restrained hover state, and a visible accessible focus state.
- Forced native select controls and their option popups into the dark color scheme to avoid the bright Windows dropdown shown in the supplied screenshot.
- Optimized simple asset/base edits. The renderer now updates only the saved record in local state instead of calling `getInitialData()` and rebuilding the entire library after every metadata save.
- Optimized database entity retrieval: `getAsset(id)` now filters by ID in SQL rather than loading every asset and finding one in JavaScript; `getBase(id)` selects only the requested base.
- When a base is edited, its updated record is also propagated to the nested base references inside asset objects already held by renderer state.

## Data safety

No catalog data was deleted. The SQLite schema and user-data locations were not changed. The `Local` file status from the currently loaded record is preserved when an asset or base is edited.

## Notes

The database still writes an atomic SQL.js export on each mutation. This update removes the additional full-library reload and full-catalog lookup that ran after metadata saves; it does not replace SQL.js or change the persistence format.
