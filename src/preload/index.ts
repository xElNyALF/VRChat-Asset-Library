import { contextBridge, ipcRenderer } from 'electron'
import type { Asset, AvatarBase, AssetInput, AssetCategory, AssetPreviewSelection, BoothImportInput, BoothImportPreview, BoothImportResult, DownloadProgress, DownloadRecord, DriveInfo, InitialAppData, LibraryApi, StorageStatus, StoredFile, PageImportPreview, GeminiPageAnalysis, GeminiSettingsSummary, GeminiConnectionResult, GeminiModelOption, GeminiAnalysisProgress, LibraryMigrationResult, BoothCatalogSearchInput, BoothCatalogPage, FamilyApi, UnityPackagePreview, UnityPackageAnalysis, UnityPackageSaveCandidate, UnityPackageSaveResult } from '../shared/types'

const api: LibraryApi = {
  getInitialData: () => ipcRenderer.invoke('app:initial') as Promise<InitialAppData>,
  listAssets: (filters) => ipcRenderer.invoke('catalog:list', filters) as Promise<Asset[]>,
  saveAsset: (input: AssetInput) => ipcRenderer.invoke('catalog:save', input) as Promise<Asset>,
  createBase: (name: string) => ipcRenderer.invoke('catalog:create-base', name),
  saveBase: (input) => ipcRenderer.invoke('catalog:save-base', input) as Promise<any>,
  previewBoothProduct: (url: string) => ipcRenderer.invoke('booth:preview', url) as Promise<BoothImportPreview>,
  searchBoothCatalog: (input: BoothCatalogSearchInput) => ipcRenderer.invoke('booth:catalog-search', input) as Promise<BoothCatalogPage>,
  resolveBoothCatalogCover: (itemId: string) => ipcRenderer.invoke('booth:catalog-cover', itemId) as Promise<string | null>,
  previewUnityPackage: () => ipcRenderer.invoke('unitypackage:preview') as Promise<UnityPackagePreview | null>,
  analyzeUnityPackage: (token: string) => ipcRenderer.invoke('unitypackage:analyze', token) as Promise<UnityPackageAnalysis>,
  saveUnityPackage: (input: { token: string; candidates: UnityPackageSaveCandidate[] }) => ipcRenderer.invoke('unitypackage:save', input) as Promise<UnityPackageSaveResult>,
  discardUnityPackage: (token: string) => ipcRenderer.invoke('unitypackage:discard', token) as Promise<void>,
  previewPublicPage: (url: string) => ipcRenderer.invoke('page:preview', url) as Promise<PageImportPreview>,
  previewPageImages: (input: { token: string; imageUrls: string[] }) => ipcRenderer.invoke('page:preview-images', input) as Promise<{ images: Array<{ url: string; dataUrl: string }>; warnings: string[] }>,
  importPublicPageImages: (input: { token: string; kind: 'asset' | 'base'; id: number; imageUrls: string[] }) => ipcRenderer.invoke('page:import-images', input) as Promise<{ imported: number; warnings: string[] }>,
  analyzePageWithGemini: (token: string) => ipcRenderer.invoke('gemini:analyze-page', token) as Promise<GeminiPageAnalysis>,
  onGeminiAnalysisProgress: (listener: (progress: GeminiAnalysisProgress) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: GeminiAnalysisProgress) => listener(payload)
    ipcRenderer.on('gemini:analysis-progress', handler)
    return () => ipcRenderer.removeListener('gemini:analysis-progress', handler)
  },
  saveGeminiConfig: (config) => ipcRenderer.invoke('gemini:config', config) as Promise<GeminiSettingsSummary>,
  removeGeminiApiKey: () => ipcRenderer.invoke('gemini:remove-key') as Promise<{ configured: false; model: string }>,
  listGeminiModels: () => ipcRenderer.invoke('gemini:models') as Promise<GeminiModelOption[]>,
  testGeminiConnection: () => ipcRenderer.invoke('gemini:test') as Promise<GeminiConnectionResult>,
  importBoothProduct: (input: BoothImportInput) => ipcRenderer.invoke('booth:import', input) as Promise<BoothImportResult>,
  setBasePreview: (baseId: number, selection) => ipcRenderer.invoke('catalog:set-base-preview', baseId, selection) as Promise<any>,
  setAssetCover: (assetId: number, cover: { offsetX: number; offsetY: number; scale: number }) => ipcRenderer.invoke('catalog:set-asset-cover', assetId, cover) as Promise<any>,
  setBaseCover: (baseId: number, cover: { offsetX: number; offsetY: number; scale: number }) => ipcRenderer.invoke('catalog:set-base-cover', baseId, cover) as Promise<any>,
  deleteAsset: (assetId: number) => ipcRenderer.invoke('catalog:delete', assetId) as Promise<void>,
  deleteBase: (baseId: number) => ipcRenderer.invoke('catalog:delete-base', baseId) as Promise<void>,
  reorderAssets: (assetIds: number[]) => ipcRenderer.invoke('catalog:reorder-assets', assetIds) as Promise<void>,
  reorderBases: (baseIds: number[]) => ipcRenderer.invoke('catalog:reorder-bases', baseIds) as Promise<void>,
  toggleFavorite: (assetId: number) => ipcRenderer.invoke('catalog:favorite', assetId) as Promise<Asset>,
  chooseLibraryFolder: () => ipcRenderer.invoke('storage:choose-root') as Promise<LibraryMigrationResult | null>,
  chooseDownloadFolder: () => ipcRenderer.invoke('storage:choose-download-root') as Promise<string | null>,
  openDownloadFolder: () => ipcRenderer.invoke('storage:open-download-root') as Promise<void>,
  openDownloadDestination: (destination: string) => ipcRenderer.invoke('downloads:open-destination', destination) as Promise<void>,
  refreshStorage: () => ipcRenderer.invoke('storage:status') as Promise<StorageStatus>,
  listDrives: () => ipcRenderer.invoke('storage:drives') as Promise<DriveInfo[]>,
  openLibraryFolder: () => ipcRenderer.invoke('storage:open-root') as Promise<void>,
  revealFile: (fileId: number) => ipcRenderer.invoke('storage:reveal-file', fileId) as Promise<void>,
  importFile: (assetId: number) => ipcRenderer.invoke('storage:import-file', assetId) as Promise<StoredFile | null>,
  importBaseFile: (baseId: number) => ipcRenderer.invoke('storage:import-base-file', baseId) as Promise<StoredFile | null>,
  choosePreviewFile: () => ipcRenderer.invoke('storage:choose-preview') as Promise<AssetPreviewSelection | null>,
  choosePreviewFiles: () => ipcRenderer.invoke('storage:choose-previews') as Promise<AssetPreviewSelection[]>,
  chooseThemeBackground: () => ipcRenderer.invoke('appearance:choose-background') as Promise<string | null>,
  clearThemeBackground: () => ipcRenderer.invoke('appearance:clear-background') as Promise<void>,
  setAssetPreview: (assetId: number, selection: AssetPreviewSelection) => ipcRenderer.invoke('catalog:set-preview', assetId, selection) as Promise<Asset>,
  addAssetGalleryImage: (assetId: number, selection: AssetPreviewSelection) => ipcRenderer.invoke('catalog:add-asset-gallery-image', assetId, selection) as Promise<Asset>,
  addBaseGalleryImage: (baseId: number, selection: AssetPreviewSelection) => ipcRenderer.invoke('catalog:add-base-gallery-image', baseId, selection) as Promise<AvatarBase>,
  removeAssetGalleryImage: (assetId: number, previewKey: string) => ipcRenderer.invoke('catalog:remove-asset-gallery-image', assetId, previewKey) as Promise<Asset>,
  removeBaseGalleryImage: (baseId: number, previewKey: string) => ipcRenderer.invoke('catalog:remove-base-gallery-image', baseId, previewKey) as Promise<AvatarBase>,
  setEntityRequirements: (kind, id, requirements) => ipcRenderer.invoke('catalog:set-requirements', kind, id, requirements),
  openExternal: (url: string) => ipcRenderer.invoke('external:open', url) as Promise<void>,
  startDownload: (assetId: number) => ipcRenderer.invoke('downloads:start', assetId) as Promise<number>,
  startBaseDownload: (baseId: number) => ipcRenderer.invoke('downloads:start-base', baseId) as Promise<number>,
  cancelDownload: (downloadId: number) => ipcRenderer.invoke('downloads:cancel', downloadId) as Promise<void>,
  listDownloads: () => ipcRenderer.invoke('downloads:list') as Promise<DownloadRecord[]>,
  refreshLocalStatus: () => ipcRenderer.invoke('catalog:refresh-local-status') as Promise<{ assets: Asset[]; bases: AvatarBase[]; downloads: DownloadRecord[] }>,
  clearDownloadHistory: () => ipcRenderer.invoke('downloads:clear-history') as Promise<number>,
  updateSettings: (settings) => ipcRenderer.invoke('settings:update', settings),
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  windowClose: () => ipcRenderer.send('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:is-maximized') as Promise<boolean>,
  windowSetZoomFactor: (factor: number) => ipcRenderer.invoke('window:set-zoom-factor', factor) as Promise<number>,
  onDownloadProgress: (listener: (progress: DownloadProgress) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: DownloadProgress) => listener(payload)
    ipcRenderer.on('download:progress', handler)
    return () => ipcRenderer.removeListener('download:progress', handler)
  },
  onStorageChanged: (listener: (status: StorageStatus) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: StorageStatus) => listener(payload)
    ipcRenderer.on('storage:changed', handler)
    return () => ipcRenderer.removeListener('storage:changed', handler)
  },
  onFileStatusesChanged: (listener: (payload: { assets: Asset[]; bases: AvatarBase[] }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { assets: Asset[]; bases: AvatarBase[] }) => listener(payload)
    ipcRenderer.on('catalog:file-statuses-changed', handler)
    return () => ipcRenderer.removeListener('catalog:file-statuses-changed', handler)
  }
}

contextBridge.exposeInMainWorld('library', api)

contextBridge.exposeInMainWorld('backup', {
  export: () => ipcRenderer.invoke('backup:export'),
  restore: () => ipcRenderer.invoke('backup:restore')
})

const familyApi: FamilyApi = {
  getState: () => ipcRenderer.invoke('family:state'),
  configure: (input) => ipcRenderer.invoke('family:configure', input),
  resetConfiguration: () => ipcRenderer.invoke('family:reset-configuration'),
  setAutoShare: (enabled) => ipcRenderer.invoke('family:set-auto-share', enabled),
  signUp: (input) => ipcRenderer.invoke('family:signup', input),
  signIn: (input) => ipcRenderer.invoke('family:signin', input),
  signOut: () => ipcRenderer.invoke('family:signout'),
  createGroup: (name) => ipcRenderer.invoke('family:create-group', name),
  createInvite: (role) => ipcRenderer.invoke('family:create-invite', role),
  joinGroup: (code) => ipcRenderer.invoke('family:join', code),
  shareItem: (input) => ipcRenderer.invoke('family:share-item', input),
  shareItems: (input) => ipcRenderer.invoke('family:share-items', input),
  removeItem: (itemId) => ipcRenderer.invoke('family:remove-item', itemId),
  leaveGroup: () => ipcRenderer.invoke('family:leave'),
  updateMemberRole: (userId, role) => ipcRenderer.invoke('family:update-role', userId, role),
  removeMember: (userId) => ipcRenderer.invoke('family:remove-member', userId)
}
contextBridge.exposeInMainWorld('family', familyApi)
