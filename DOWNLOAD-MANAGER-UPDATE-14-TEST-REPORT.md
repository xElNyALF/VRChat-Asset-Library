# Update 14 — Test report

## Implemented
- Download center redesign: status chip, 1–100% progress, transfer amount, live speed, install state, destination and errors.
- Speed samples are computed from received bytes over elapsed time and rendered in B/s, KB/s, MB/s, etc.
- Unknown content-length responses use an explicitly labelled estimated progress value.
- New persistent `downloadRoot` setting with folder picker and open-folder action.
- Per-download destination folder creation with collision-safe naming.
- ZIP detection by file signature, automatic extraction, primary model file registration, and removal of the temporary ZIP after successful installation.
- Non-ZIP downloads are copied into their own destination folder.
- Failed extraction preserves the ZIP in the item folder for recovery.

## Checks performed
- TypeScript/TSX transpile syntax pass: 19 files, 0 syntax diagnostics.
- Source-level inspection of IPC, preload API, settings, download progress and extraction paths.
- Full `npm ci` could not complete within the available execution window; therefore full TypeScript semantic typecheck, Vitest, Electron build and Windows packaging were not run here.
- No live Google Drive download or Windows PowerShell extraction was available for end-to-end verification. Please run `BUILD_WINDOWS.bat` on the Windows machine before replacing the current build.

## Platform behavior
- Windows: uses PowerShell `Expand-Archive`.
- macOS/Linux: uses the system `unzip` executable.
