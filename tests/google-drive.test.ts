import { describe, expect, it } from 'vitest'
import { getGoogleDriveFileId } from '../src/shared/google-drive'

describe('Google Drive share links', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz'

  it('extracts IDs from standard file share links', () => {
    expect(getGoogleDriveFileId(`https://drive.google.com/file/d/${id}/view?usp=sharing`)).toBe(id)
  })

  it('extracts IDs from open?id links', () => {
    expect(getGoogleDriveFileId(`https://drive.google.com/open?id=${id}`)).toBe(id)
  })

  it('supports direct uc?id links', () => {
    expect(getGoogleDriveFileId(`https://drive.google.com/uc?id=${id}&export=download`)).toBe(id)
  })

  it('rejects folders, unrelated hosts and malformed IDs', () => {
    expect(getGoogleDriveFileId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz')).toBeNull()
    expect(getGoogleDriveFileId(`https://example.com/file/d/${id}/view`)).toBeNull()
    expect(getGoogleDriveFileId('https://drive.google.com/file/d/short/view')).toBeNull()
  })
})
