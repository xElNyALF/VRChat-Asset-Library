# VRChat Asset Library — Phase 2 / Update 09

## Delivered

- Unified asset/base detail sizing with the Premium Library home scale.
- Kept Electron's shared window zoom at 92% across home, catalogue, details, importers and settings.
- Reduced the large asset/base detail gallery to `clamp(230px, 42vh, 465px)` with responsive height limits.
- Added a central content root with `objects/`, `previews/`, `.incoming/`, `backups/`, `exports/` and `library-manifest.json`.
- Moving the library copies stored originals and previews and verifies SHA-256 before accepting destination files.
- The database updates stored-file paths, download-history destinations and storage-location settings in one transaction.
- Missing originals and previews are reported separately; their previous references are retained rather than silently discarded.
- The old folder is retained as a backup and is never deleted by the migration.
- A location change is blocked while downloads are actively writing into `.incoming/`.
- BOOTH image imports now ensure the chosen library root is available before saving previews and galleries.
- If a removable drive is unavailable during startup and later returns, the app migrates any fallback previews to the selected `previews/` folder when storage status is refreshed or content is saved.

## Storage boundary

The selected library folder stores binary content: original files for assets/bases, downloaded files, covers and gallery images. The SQLite catalogue (`library.sqlite`) and API credentials encrypted with Electron `safeStorage` remain in the local Windows user profile. This is intentional: the catalogue remains available offline when the external content drive is disconnected, and machine-bound credentials are not moved to removable storage.

`backups/` and `exports/` are provisioned folders for future local backup/export workflows; they do not claim that full-library backup/export is already implemented in this update.

## Checks executed

- TypeScript/TSX syntax transpilation: **16 files, zero syntax diagnostics**.
- CSS brace balance: **2,175 opening / 2,175 closing braces**.
- 11 static implementation checks passed: shared zoom, detail sizing, folder structure, SHA-256 verification, missing-source destination verification, download-history relocation, drive-letter relocation, active-download migration guard, missing-preview reporting, BOOTH image storage-root validation and Phase 2 documentation.
- Source package contains no `node_modules`, local SQLite databases or actual `.env` files (only `.env.example`).
- ZIP archive integrity checked with `unzip -t`.

## Not executed / limitations

- Full `npm run typecheck`, Vitest and Electron build were not executable in this environment because project dependencies are not installed. The available typecheck stops because type definitions for `node` and `vite/client` are missing.
- No Windows runtime test was possible here. Before official release, test an actual folder migration on Windows with a small library first, then repeat with the real catalogue after backing it up.
- The catalogue database and encrypted credentials are intentionally local; they are not stored in the selected content folder.
- The previous library folder must be kept until the user checks images, files and download history in the new location. It can be deleted manually only after a successful verification/backup.
