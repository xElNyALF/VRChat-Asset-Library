/**
 * Normalize only detail-gallery references. The catalog cover is a separate
 * field; when provided, its key is excluded without deleting the DB reference.
 */
export function normalizeGalleryKeys(imageKeys: string[], catalogCoverKey?: string | null): string[] {
  const unique: string[] = []
  const seen = new Set<string>()
  const coverKey = String(catalogCoverKey ?? '').trim()
  for (const candidate of imageKeys) {
    const key = String(candidate ?? '').trim()
    if (!key || key.toLowerCase() === 'placeholder' || key === coverKey || seen.has(key)) continue
    seen.add(key)
    unique.push(key)
  }
  return unique
}
