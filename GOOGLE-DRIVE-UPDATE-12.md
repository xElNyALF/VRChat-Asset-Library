# VRChat Asset Library — Google Drive Download Update 12

## Implemented

- Asset and base download URL fields accept standard Google Drive file share links.
- The download service extracts the Drive file ID from `/file/d/…/view`, `open?id=…`, and equivalent document-style URLs.
- Public Drive downloads are resolved through Google’s file download endpoint.
- A confirmation-form retry is attempted for large files that trigger Drive’s virus-scan interstitial.
- `Content-Disposition` filenames are used when Google provides them; otherwise the asset/base name is used.
- The existing in-app download center continues to show live progress and supports cancellation.
- Download link editing remains inside existing administrator-only catalog forms and IPC write handlers continue to enforce administrator mode.

## Admin setup

1. Upload the asset/base archive to Google Drive.
2. In Google Drive, choose Share → General access → Anyone with the link → Viewer.
3. Copy the share link and paste it into the asset/base `Enlace de descarga` field in VRChat Asset Library while administrator mode is active.
4. Save the item. Users can now press `Descargar` in the application; they do not need to open Drive or sign in.

## Important limitations

- This update uses per-item public share links, as selected for this iteration. It does not add Google OAuth account connection or private Drive file browsing/uploading inside the app.
- Anyone who obtains a public share link may access that Drive file outside the app. Do not use this method for private files.
- Google may throttle high-volume public downloads or change confirmation behavior.
- Google Drive folders are not valid download targets; link a single archive/file.
- The existing download center displays percentage progress when Google supplies a content length.

## Security

No Google password, OAuth client secret, or privileged API key is embedded in the application. Existing administrator-only forms and main-process IPC checks remain in place.
