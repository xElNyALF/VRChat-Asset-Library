# Update 14 — Download manager and automatic installation

## Changes
- Redesigned the download center with separate status, progress, transferred bytes, live speed, and installation destination.
- Download progress is displayed from 1–100. When the server does not provide a content length, the UI marks progress as estimated.
- Download speed is calculated from bytes received over time and displayed in B/s, KB/s, MB/s, etc.
- Every download creates its own folder under the configurable download destination.
- ZIP archives are extracted automatically into that folder. The temporary downloaded ZIP is removed only after successful extraction and registration of a primary model file.
- For extracted archives, the app registers a primary model file (preferring FBX, VRM, Blend, GLB, GLTF, OBJ, PMX, Unitypackage, and VRCA) in its local library index, while the complete extracted folder remains in the chosen destination.
- Non-ZIP files are copied into their own per-item folder.
- If extraction fails, the ZIP is retained in the item folder for manual recovery.
- Added Settings controls to choose and open the download destination. Default: Documents/VRChatDownloads.

## Notes
- The ZIP extractor uses PowerShell `Expand-Archive` on Windows and the system `unzip` utility on macOS/Linux.
- The selected folder is used for future downloads; existing folders are not moved.
- The app keeps its internal library copy of the primary registered model file so existing catalogue availability and file-management features continue to work. The temporary downloaded ZIP is removed after a successful install.
