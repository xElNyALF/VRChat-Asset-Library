# Test report — Update 16

- Archive source: Download Manager Update 15 (0.1.4).
- Added IPC bridge for opening an individual completed installation folder.
- Added path containment validation against the configured download root before opening a folder.
- Added retry actions for failed/cancelled asset and base downloads.
- Added ETA display when total size and current speed are available.
- Added compact wrapping for long destination paths and action buttons.
- Preserved existing history cleanup and download destination settings.
- TypeScript/TSX syntax transpilation: 19 files parsed, 0 syntax errors.
- `npm ci --ignore-scripts --no-audit --no-fund` timed out after 120 seconds.
- Full `tsc --noEmit`, Vitest, Electron build, Windows packaging and live Google Drive download were not completed because dependencies were not installed.

Important: Retry starts a new transfer; it does not resume a partial transfer. Pause/resume is not included in this update.
