# Update 33 — Test report

## Passed

- TypeScript/TSX syntax transpilation: 26 source/test files, zero syntactic errors.
- PostCSS parse: `src/renderer/src/styles/app.css` and `src/renderer/src/styles/stitch-remake.css`.
- BOOTH URL helper assertions: 15 manual assertions passed (official host, VRChat tag, category route, keyword query, free tag, promotional term, invalid category fallback, control-character normalization, HTTPS product URL validation and lookalike domain rejection).
- ZIP archive integrity checked with `unzip -t`.
- Package version and lockfile root version both set to `0.1.22`.

## Not run

- Full TypeScript typecheck (`npm run typecheck`).
- Vitest suite (`npm test`).
- Electron/Vite build (`npm run build`).
- Windows runtime validation.

Reason: `npm ci` timed out while connecting to the npm registry. The partial `node_modules` directory was removed before packaging; no incomplete dependencies are included.

## Functional notes

The BOOTH page builds official category/search URLs and opens them with the existing Electron `shell.openExternal` bridge. It reuses the existing BOOTH page importer when an administrator submits a BOOTH product URL. The BOOTH site's returned listings are not rendered inside the app.
