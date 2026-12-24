export type AssetCategory = 'Ropa' | 'Zapatos' | 'Accesorios' | 'Cabello' | 'Texturas' | 'Otros'
export type PriceType = 'Gratis' | 'Pago' | 'Desconocido'
export type LocalFileStatus = 'available' | 'drive-offline' | 'missing' | 'not-downloaded' | 'verifying' | 'error'
export type RequirementKind = 'shader' | 'avatar-tool' | 'sdk' | 'framework' | 'unity' | 'plugin' | 'feature' | 'other'
export type RequirementRelation = 'required' | 'recommended' | 'tested-on' | 'feature' | 'mentioned'
export type RequirementAvailability = 'available-local' | 'in-library' | 'missing' | 'external'
export type RequirementConfidence = 'high' | 'medium' | 'manual'
export type GeminiEntityType = 'asset' | 'base' | 'unknown'

/** A dependency mentioned by a product description. required=null means the source did not clarify. */
export interface DetectedRequirement {
  key: string
  name: string
  kind: RequirementKind
  required: boolean | null
  version: string | null
  evidence: string
  confidence: RequirementConfidence
  /** Meaning inferred from the source text: install requirement, recommendation, tested version, feature note or plain mention. */
  relation?: RequirementRelation
}

/** Dependency with a live availability check against this app's library and stored files. */
export interface AssetRequirement extends DetectedRequirement {
  availability: RequirementAvailability
  matchedAssetId: number | null
  matchedAssetName: string | null
  matchedFileName: string | null
}

export interface AvatarBase {
  id: number
  name: string
  originalTitle: string | null
  sortOrder: number
  shortName: string
  color: string
  isDemo: boolean
  creator: string
  description: string
  sourceUrl: string | null
  downloadUrl: string | null
  format: string
  priceType: PriceType
  priceLabel: string
  notes: string
  /** Independent square catalog cover reference; never implicitly part of the detail gallery. */
  previewKey: string
  /** Ordered original-aspect-ratio images shown in the immersive detail gallery. */
  galleryKeys: string[]
  files: StoredFile[]
  requirements: AssetRequirement[]
  coverOffsetX: number
  coverOffsetY: number
  coverScale: number
}

export interface StoredFile {
  id: number
  assetId: number | null
  baseId: number | null
  fileName: string
  extension: string
  sizeBytes: number
  sha256: string
  absolutePath: string
  status: LocalFileStatus
  createdAt: string
}

export interface Asset {
  id: number
  name: string
  originalTitle: string | null
  sortOrder: number
  creator: string
  category: AssetCategory
  description: string
  sourceUrl: string | null
  downloadUrl: string | null
  format: string
  priceType: PriceType
  priceLabel: string
  notes: string
  /** Independent square catalog cover reference; never implicitly part of the detail gallery. */
  previewKey: string
  /** Ordered original-aspect-ratio images shown in the immersive detail gallery. */
  galleryKeys: string[]
  coverOffsetX: number
  coverOffsetY: number
  coverScale: number
  bases: AvatarBase[]
  files: StoredFile[]
  requirements: AssetRequirement[]
  isFavorite: boolean
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface DriveInfo {
  id: string
  root: string
  name: string
  label: string
  fileSystem: string
  totalBytes: number
  freeBytes: number
  driveType: 'fixed' | 'removable' | 'network' | 'unknown'
  connected: boolean
}

export interface StorageStatus {
  rootPath: string
  rootExists: boolean
  driveId: string | null
  driveLabel: string
  connected: boolean
  totalBytes: number | null
  freeBytes: number | null
  fileCount: number
}

export interface LibraryMigrationResult {
  rootPath: string
  migratedFiles: number
  migratedPreviews: number
  skippedMissingFiles: number
  skippedMissingPreviews: number
  copiedBytes: number
  previousRootPreserved: boolean
}

export interface DownloadRecord {
  id: number
  assetId: number | null
  baseId: number | null
  assetName: string
  fileName: string
  status: 'queued' | 'downloading' | 'extracting' | 'completed' | 'cancelled' | 'error'
  progress: number
  receivedBytes: number
  totalBytes: number | null
  destination: string
  localAvailable?: boolean
  isCurrentInstallation?: boolean
  error: string | null
  createdAt: string
  updatedAt: string
}

export interface AppSettings {
  libraryRoot: string
  downloadRoot: string
  showDemoAssets: boolean
  /** UI-only maintenance mode. It reveals catalog editing controls. */
  adminMode: boolean
  geminiConfigured: boolean
  geminiModel: string
  geminiSecureStorageAvailable: boolean
  geminiStorageBackend: string
}

export interface InitialAppData {
  assets: Asset[]
  bases: AvatarBase[]
  categories: AssetCategory[]
  downloads: DownloadRecord[]
  storage: StorageStatus
  settings: AppSettings
  appVersion: string
}

export interface AssetPreviewSelection {
  token: string
  fileName: string
  /** Small, local thumbnail generated after the user explicitly selects a file. */
  previewDataUrl: string
}

export interface AssetInput {
  id?: number
  name: string
  originalTitle?: string | null
  creator: string
  category: AssetCategory
  description?: string
  sourceUrl?: string
  downloadUrl?: string
  format?: string
  priceType?: PriceType
  priceLabel?: string
  notes?: string
  baseIds: number[]
}

export interface BaseInput {
  id?: number
  name: string
  originalTitle?: string | null
  creator?: string
  description?: string
  sourceUrl?: string
  downloadUrl?: string
  format?: string
  priceType?: PriceType
  priceLabel?: string
  notes?: string
}

export interface DownloadProgress {
  downloadId: number
  assetId: number | null
  baseId: number | null
  assetName: string
  fileName: string
  receivedBytes: number
  totalBytes: number | null
  progress: number
  speedBytesPerSecond?: number
  phase?: 'downloading' | 'extracting' | 'completed'
  status: DownloadRecord['status']
  error?: string
}


export type BoothCatalogSort = 'popular' | 'new' | 'wish_lists' | 'price_asc' | 'price_desc'
export type BoothCatalogMode = 'catalog' | 'offers' | 'free'

export interface BoothCatalogSearchInput {
  category?: string
  query?: string
  sort?: BoothCatalogSort
  page?: number
  mode?: BoothCatalogMode
  minPrice?: number
  maxPrice?: number
}

export interface BoothCatalogItem {
  id: string
  title: string
  creator: string
  creatorUrl: string | null
  productUrl: string
  imageUrl: string | null
  priceYen: number | null
  originalPriceYen: number | null
  priceLabel: string
  isSale: boolean
  salePercent: number | null
  isFree: boolean
  category: string
  ageRating: 'all-ages'
}

export interface BoothCatalogPage {
  items: BoothCatalogItem[]
  page: number
  hasNextPage: boolean
  totalCount: number | null
  sourceUrl: string
  fetchedAt: string
  notes: string[]
}

export interface BoothImportPreview {
  token: string
  sourceUrl: string
  productId: string
  title: string
  canonicalNameSuggestion: string | null
  creator: string
  creatorUrl: string | null
  description: string
  coverUrl: string | null
  imageUrls: string[]
  categorySuggestion: AssetCategory
  formatSuggestion: string
  requirements: DetectedRequirement[]
  /** Shared page-import token created from the same fetched BOOTH HTML for Gemini analysis. */
  pageImportToken?: string | null
  pageContentCharacters?: number
  pageSectionCount?: number
  pageExtractedImageCount?: number
  pageExtractedLinkCount?: number
  pageContentTruncated?: boolean
  pageReadWarnings?: string[]
}

export interface BoothImportInput {
  token: string
  kind: 'asset' | 'base'
  name: string
  originalTitle?: string | null
  creator: string
  description: string
  category: AssetCategory
  baseIds: number[]
  format: string
  targetBaseId?: number | null
  targetAssetId?: number | null
  requirements: DetectedRequirement[]
  /** Optional subset of the page images selected by the administrator. */
  imageUrls?: string[]
  /** Full original and Spanish AI analysis, retained in the asset/base notes. */
  notes?: string
}

export interface BoothImportResult {
  kind: 'asset' | 'base'
  id: number
  name: string
  imagesImported: number
  imageWarnings: string[]
}

export interface PageImageCandidate {
  url: string
  alt: string
  title: string
  source: 'og:image' | 'img' | 'json-ld'
}

export interface PageLinkCandidate {
  url: string
  label: string
  sameHost: boolean
  likelyDownload: boolean
}

export interface PageImportPreview {
  token: string
  sourceUrl: string
  hostname: string
  platform: string
  title: string
  description: string
  creator: string
  categorySuggestion: AssetCategory
  formatSuggestion: string
  contentCharacters: number
  sectionCount: number
  imageCount: number
  /** Public image candidates extracted from this page; the main process validates them again before import. */
  images: PageImageCandidate[]
  linkCount: number
  contentTruncated: boolean
  warnings: string[]
}


export interface UnityPackagePreview {
  token: string
  fileName: string
  sizeBytes: number
  totalEntries: number
  pathCount: number
  folderCount: number
  detectedRoots: Array<{ name: string; count: number }>
  extensionCounts: Array<{ extension: string; count: number }>
  samplePaths: string[]
  categorySuggestion: AssetCategory
  suggestedCandidate: UnityPackageCandidate
  warnings: string[]
}

export interface UnityPackageCandidate {
  id: string
  entityType: 'asset' | 'base'
  name: string
  creator: string
  description: string
  category: AssetCategory
  compatibleBaseNames: string[]
  requirements: DetectedRequirement[]
  evidence: string[]
  confidence: 'high' | 'medium' | 'low'
}

export interface UnityPackageAnalysis {
  packageSummary: string
  candidates: UnityPackageCandidate[]
  warnings: string[]
  model: string
}

export interface UnityPackageSaveCandidate extends UnityPackageCandidate {
  baseIds: number[]
  baseCandidateIds: string[]
  sourceUrl?: string
  include: boolean
}

export interface UnityPackageSaveResult {
  saved: Array<{ entityType: 'asset' | 'base'; id: number; name: string; compatibleBaseCount: number; requirementsCount: number }>
  skipped: number
}

export interface GeminiModelOption {
  name: string
  displayName: string
  description?: string
  inputTokenLimit?: number
  outputTokenLimit?: number
  /** True when models.list returned this model for the configured API key. */
  apiListed?: boolean
}

export interface GeminiTranslatedSection {
  index: number
  title: string
  originalText: string
  spanishText: string
}

export interface GeminiPageAnalysis {
  name: string
  originalName: string
  description: string
  originalDescription: string
  creator: string
  platform: string
  category: AssetCategory
  tags: string[]
  contentType: string
  /** Gemini's classification of the page as an add-on asset or an avatar base. */
  entityType: GeminiEntityType
  /** Requirements extracted and categorized from the source page. */
  requirements: DetectedRequirement[]
  compatibleBases: string[]
  sourceUrl: string
  downloadUrl: string
  format: string
  compatibility: string
  version: string
  additionalInfo: string
  warnings: string[]
  confidence: number | null
  model: string
  sourceLanguage: string
  originalContent: string
  spanishContent: string
  translatedSections: GeminiTranslatedSection[]
  imageNotes: string[]
  linkNotes: string[]
  processedChunks: number
  totalChunks: number
}

export interface GeminiAnalysisProgress {
  stage: string
  current: number
  total: number
  message: string
}

export interface GeminiSettingsSummary {
  configured: boolean
  model: string
  secureStorageAvailable: boolean
  storageBackend: string
}

export interface GeminiConnectionResult {
  reachable: boolean
  modelCount: number
  message: string
  models: GeminiModelOption[]
}


export type FamilyRole = 'owner' | 'admin' | 'editor' | 'contributor' | 'reader'
export type FamilyItemType = 'asset' | 'base'

export interface FamilyGroupSummary {
  id: string
  name: string
  createdBy: string
  role: FamilyRole
  createdAt: string
}

export interface FamilyMember {
  userId: string
  displayName: string
  role: FamilyRole
  joinedAt: string
}

export interface FamilyActivity {
  id: number
  action: string
  itemTitle: string
  actorId: string | null
  createdAt: string
}

export interface FamilyItem {
  id: string
  itemType: FamilyItemType
  title: string
  creator: string
  category: string
  sourceUrl: string | null
  downloadUrl: string | null
  addedBy: string
  createdAt: string
}

export interface FamilyState {
  configured: boolean
  authenticated: boolean
  email: string | null
  userId: string | null
  group: FamilyGroupSummary | null
  members: FamilyMember[]
  items: FamilyItem[]
  activity: FamilyActivity[]
  autoShareNewItems: boolean
  offline: boolean
  lastSyncedAt: string | null
  message?: string | null
}

export interface FamilyShareInput {
  itemType: FamilyItemType
  sourceItemId: number
  title: string
  creator: string
  category: string
  sourceUrl: string | null
  downloadUrl: string | null
  payload: Record<string, unknown>
}

export interface FamilyApi {
  getState: () => Promise<FamilyState>
  configure: (input: { url: string; anonKey: string }) => Promise<FamilyState>
  resetConfiguration: () => Promise<FamilyState>
  setAutoShare: (enabled: boolean) => Promise<FamilyState>
  signUp: (input: { email: string; password: string; displayName: string }) => Promise<FamilyState>
  signIn: (input: { email: string; password: string }) => Promise<FamilyState>
  signOut: () => Promise<FamilyState>
  createGroup: (name: string) => Promise<FamilyState>
  createInvite: (role: FamilyRole) => Promise<string>
  joinGroup: (code: string) => Promise<FamilyState>
  shareItem: (input: FamilyShareInput) => Promise<FamilyState>
  shareItems: (input: FamilyShareInput[]) => Promise<FamilyState>
  removeItem: (itemId: string) => Promise<FamilyState>
  leaveGroup: () => Promise<FamilyState>
  updateMemberRole: (userId: string, role: FamilyRole) => Promise<FamilyState>
  removeMember: (userId: string) => Promise<FamilyState>
}

export interface LibraryApi {
  getInitialData: () => Promise<InitialAppData>
  listAssets: (filters?: { baseId?: number | null; category?: AssetCategory | null; query?: string; favoritesOnly?: boolean }) => Promise<Asset[]>
  saveAsset: (input: AssetInput) => Promise<Asset>
  createBase: (name: string) => Promise<AvatarBase>
  saveBase: (input: BaseInput) => Promise<AvatarBase>
  previewBoothProduct: (url: string) => Promise<BoothImportPreview>
  searchBoothCatalog: (input: BoothCatalogSearchInput) => Promise<BoothCatalogPage>
  resolveBoothCatalogCover: (itemId: string) => Promise<string | null>
  previewUnityPackage: () => Promise<UnityPackagePreview | null>
  analyzeUnityPackage: (token: string) => Promise<UnityPackageAnalysis>
  saveUnityPackage: (input: { token: string; candidates: UnityPackageSaveCandidate[] }) => Promise<UnityPackageSaveResult>
  discardUnityPackage: (token: string) => Promise<void>
  previewPublicPage: (url: string) => Promise<PageImportPreview>
  previewPageImages: (input: { token: string; imageUrls: string[] }) => Promise<{ images: Array<{ url: string; dataUrl: string }>; warnings: string[] }>
  importPublicPageImages: (input: { token: string; kind: 'asset' | 'base'; id: number; imageUrls: string[] }) => Promise<{ imported: number; warnings: string[] }>
  analyzePageWithGemini: (token: string) => Promise<GeminiPageAnalysis>
  onGeminiAnalysisProgress: (listener: (progress: GeminiAnalysisProgress) => void) => () => void
  saveGeminiConfig: (config: { apiKey?: string; model?: string }) => Promise<GeminiSettingsSummary>
  removeGeminiApiKey: () => Promise<{ configured: false; model: string }>
  listGeminiModels: () => Promise<GeminiModelOption[]>
  testGeminiConnection: () => Promise<GeminiConnectionResult>
  importBoothProduct: (input: BoothImportInput) => Promise<BoothImportResult>
  deleteAsset: (assetId: number) => Promise<void>
  deleteBase: (baseId: number) => Promise<void>
  reorderAssets: (assetIds: number[]) => Promise<void>
  reorderBases: (baseIds: number[]) => Promise<void>
  toggleFavorite: (assetId: number) => Promise<Asset>
  chooseLibraryFolder: () => Promise<LibraryMigrationResult | null>
  chooseDownloadFolder: () => Promise<string | null>
  openDownloadFolder: () => Promise<void>
  openDownloadDestination: (destination: string) => Promise<void>
  refreshStorage: () => Promise<StorageStatus>
  listDrives: () => Promise<DriveInfo[]>
  openLibraryFolder: () => Promise<void>
  revealFile: (fileId: number) => Promise<void>
  importFile: (assetId: number) => Promise<StoredFile | null>
  importBaseFile: (baseId: number) => Promise<StoredFile | null>
  choosePreviewFile: () => Promise<AssetPreviewSelection | null>
  choosePreviewFiles: () => Promise<AssetPreviewSelection[]>
  chooseThemeBackground: () => Promise<string | null>
  clearThemeBackground: () => Promise<void>
  setAssetPreview: (assetId: number, selection: AssetPreviewSelection) => Promise<Asset>
  setBasePreview: (baseId: number, selection: AssetPreviewSelection) => Promise<AvatarBase>
  addAssetGalleryImage: (assetId: number, selection: AssetPreviewSelection) => Promise<Asset>
  addBaseGalleryImage: (baseId: number, selection: AssetPreviewSelection) => Promise<AvatarBase>
  removeAssetGalleryImage: (assetId: number, previewKey: string) => Promise<Asset>
  removeBaseGalleryImage: (baseId: number, previewKey: string) => Promise<AvatarBase>
  setEntityRequirements: (kind: 'asset' | 'base', id: number, requirements: DetectedRequirement[]) => Promise<AssetRequirement[]>
  setAssetCover: (assetId: number, cover: { offsetX: number; offsetY: number; scale: number }) => Promise<Asset>
  setBaseCover: (baseId: number, cover: { offsetX: number; offsetY: number; scale: number }) => Promise<AvatarBase>
  openExternal: (url: string) => Promise<void>
  startDownload: (assetId: number) => Promise<number>
  startBaseDownload: (baseId: number) => Promise<number>
  cancelDownload: (downloadId: number) => Promise<void>
  listDownloads: () => Promise<DownloadRecord[]>
  refreshLocalStatus: () => Promise<{ assets: Asset[]; bases: AvatarBase[]; downloads: DownloadRecord[] }>
  clearDownloadHistory: () => Promise<number>
  updateSettings: (settings: { showDemoAssets?: boolean; adminMode?: boolean }) => Promise<{ showDemoAssets: boolean; adminMode: boolean }>
  windowMinimize: () => void
  windowToggleMaximize: () => void
  windowClose: () => void
  windowIsMaximized: () => Promise<boolean>
  windowSetZoomFactor: (factor: number) => Promise<number>
  onDownloadProgress: (listener: (progress: DownloadProgress) => void) => () => void
  onStorageChanged: (listener: (status: StorageStatus) => void) => () => void
  onFileStatusesChanged: (listener: (payload: { assets: Asset[]; bases: AvatarBase[] }) => void) => () => void
}

declare global {
  interface Window {
    library: LibraryApi
    family: FamilyApi
  }
}

