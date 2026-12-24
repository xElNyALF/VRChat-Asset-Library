/** Extracts a Google Drive file ID from common public file-share URL formats. */
export function getGoogleDriveFileId(value: string): string | null {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (host !== 'drive.google.com') return null
    const pathMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)
    const id = pathMatch?.[1] ?? url.searchParams.get('id')
    return id && /^[a-zA-Z0-9_-]{10,}$/.test(id) ? id : null
  } catch { return null }
}
