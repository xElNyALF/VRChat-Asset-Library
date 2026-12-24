# Update 46 — Home Discovery (v0.1.36)

## Inicio
- Replaced the empty-state hero ("Tu biblioteca empieza aquí") and the large Assets/Bases shortcut panel with a BOOTH discovery home.
- Added a real BOOTH "Populares" rail, sourced from the integrated catalog and cached locally for 30 minutes.
- Expanded the "En descuento" rail to up to 12 sale publications (excluding free listings).
- Added horizontal swipe/trackpad scrolling and previous/next arrow controls to both rails.
- Kept real local activity: active download progress, or the three most recent download records.
- Kept recent local assets and favorites as secondary sections; empty local-library messaging is now compact and non-promotional.
- Removed the prominent Bases shortcut from Inicio; Bases remains available in the main navigation.

## Persistence
- The existing BOOTH explorer saved-state implementation from Update 45 was preserved unchanged.
- Home popular/offers snapshots are cached independently in localStorage and refreshed after 30 minutes.

## Validation
- TypeScript/TSX transpilation: passed with zero syntax diagnostics.
- CSS parsing: passed for app.css and stitch-remake.css.
- Full Electron build, semantic typecheck, Vitest and Windows runtime UI validation were not run in this environment.
