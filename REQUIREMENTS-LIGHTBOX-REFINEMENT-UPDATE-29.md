# Update 29 — Requirements and avatar image viewer refinement

Version: 0.1.18
Base: Update 28 (0.1.17)

## Changes
- Increased the typography in the requirements panel: section title, category labels, requirement names, status labels, count badge, and empty state.
- Slightly increased chip height and spacing for readability without changing the information structure.
- Replaced the expanded image viewer's opaque near-black overlay with a translucent, blurred glass layer that reveals the configured application wallpaper.
- Added theme-specific lightbox treatments for Liquid Glass, Midnight, Aurora, Sakura, and Pearl.
- Added a subtle glass frame around the enlarged image while keeping the image itself sharp.

## Scope
Only the visual stylesheet was changed for these refinements. The resource requirement data, image gallery behavior, and application logic were not modified.

## Validation
- Parsed both application stylesheets with tinycss2: no top-level CSS parse errors.
- Package manifest and lockfile versions updated to 0.1.18.
- Full TypeScript typecheck, Vitest, Electron build, and Windows runtime verification were not executed in this environment.
