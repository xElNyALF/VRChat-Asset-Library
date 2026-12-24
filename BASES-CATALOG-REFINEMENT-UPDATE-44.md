# Update 44 — Bases catalogue refinement

- Application version: `0.1.34`
- Base: Update 43 (`0.1.33`)

## Changes

- Removed the redundant “Base de avatar” category label from each Bases catalogue card.
- Removed the download-style action presentation from catalogue cards. Cards now show a compact state label: `Instalada`, `Sin instalar`, `Descargando`, `En cola`, `Archivos faltantes`, `Unidad desconectada`, or `Error de descarga`.
- Removed the short-name overlay from cover images to keep avatar artwork unobstructed.
- Simplified card content to cover, name, creator, and installation state.
- Improved card surfaces, spacing, text hierarchy, hover/focus feedback, and light-theme appearance while preserving Liquid Glass styling.
- Removed the redundant “Base de avatar VRChat” chip from the base detail summary. The actual download/open-folder action remains available inside the detail page, not on catalogue cards.

## Compatibility

- No database schema or migration changes.
- Download behavior, installation detection, filters, sorting, manual drag ordering, context menu, editing, and base detail navigation remain unchanged.
- BOOTH, assets, settings, and other screens are untouched.
