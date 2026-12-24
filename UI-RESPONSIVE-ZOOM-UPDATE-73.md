# Update 73 — Responsive window and user-controlled UI zoom

## Included
- First-run Electron window dimensions are calculated from the primary display's usable work area (taskbar excluded), capped to a comfortable maximum.
- Minimum window dimensions are reduced so the app can be used on smaller displays.
- Removed the fixed 92% Electron zoom. The default is now 100%.
- Added native Electron page zoom through a validated IPC endpoint, so text, controls, layout and media queries scale together.
- `Ctrl + mouse wheel` changes zoom in 5% increments, from 75% to 150%.
- `Ctrl + 0` resets zoom to 100%; `Ctrl + +` / `Ctrl + -` are also supported.
- Last zoom level persists locally between launches.
- Added a brief zoom percentage indicator when changing zoom.
- Removed the fixed 980px/1120px minimum widths that prevented the app from adapting to narrower windows.
- Existing library data, Assets/Bases separation and family-sharing logic are unchanged.

## Controls
- Zoom in: `Ctrl` + wheel up.
- Zoom out: `Ctrl` + wheel down.
- Reset: `Ctrl + 0`.
- Allowed range: 75%–150%.

## Verification notes
- Source-level review and static checks are performed in this update.
- A full Electron build/test requires installing the project's dependencies with `npm ci` on the target environment.
