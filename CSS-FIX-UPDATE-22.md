# Update 22 — CSS hotfix

Fixed a malformed CSS rule in `src/renderer/src/styles/app.css` near line 870.

The `.link-row` selector was missing before its background and border declarations, leaving declarations at the stylesheet root and causing Vite/PostCSS to fail with `Unexpected }`.

Validation performed:
- Parsed every CSS file in the project with PostCSS successfully.
- The ZIP archive was re-created and integrity-checked.

Not performed in this environment:
- Full TypeScript typecheck.
- Vitest suite.
- Electron production build or Windows runtime test.
