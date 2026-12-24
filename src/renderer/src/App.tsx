import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from 'react'
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Download, ExternalLink, Home, Users,
  FileArchive, FolderOpen, HardDrive, Heart, Image, ImagePlus, LayoutGrid, LoaderCircle, Minus, Package, Plus,
  RefreshCw, Search, Settings, ShieldCheck, Shirt, Sparkles, Square, Trash2, Upload, User, X, XCircle, Palette, Sun, Moon, Check, GripVertical, ShoppingBag, Tag, SlidersHorizontal, ArrowUpRight
} from 'lucide-react'
import type { Asset, AssetCategory, AssetInput, AvatarBase, BaseInput, BoothImportInput, BoothImportPreview, BoothImportResult, BoothCatalogItem, BoothCatalogMode, BoothCatalogPage, BoothCatalogSearchInput, BoothCatalogSort, DownloadRecord, InitialAppData, StorageStatus, AssetPreviewSelection, DetectedRequirement, AssetRequirement, RequirementKind, GeminiConnectionResult, GeminiModelOption, GeminiPageAnalysis, GeminiAnalysisProgress, PageImportPreview, UnityPackageCandidate, UnityPackagePreview, UnityPackageSaveCandidate, UnityPackageAnalysis, UnityPackageSaveResult } from '../../shared/types'
import { categoryDisplayName, filterCatalog, getAvatarAssetScope, getAvatarAssetsForBase } from '../../shared/catalog-logic'
import { normalizeGalleryKeys } from '../../shared/gallery-logic'
import { DEFAULT_GEMINI_INTERACTIONS_MODEL } from '../../shared/gemini-interactions'
import { BOOTH_CATALOG_CATEGORIES, type BoothCatalogCategory } from '../../shared/booth-explorer'
import FamilyLibrary from './FamilyLibrary'
import appIcon from './assets/atlas-app-icon.png'

type Screen = 'dashboard' | 'home' | 'category' | 'favorites' | 'settings' | 'bases' | 'downloads' | 'booth' | 'family'
type SortMode = 'recent' | 'name' | 'creator' | 'manual'
type BaseAvailabilityFilter = 'all' | 'installed' | 'pending'
type BaseSortMode = 'manual' | 'recent' | 'name' | 'creator'
type Notice = { tone: 'success' | 'error' | 'info'; message: string }
type DetailView = { kind: 'asset'; id: number } | { kind: 'base'; id: number } | null
type NavSnapshot = {
  screen: Screen
  activeBase: number | null
  includeBaseRequirements: boolean
  activeCategory: AssetCategory | null
  categoryFilter: AssetCategory | 'all'
  creatorFilter: string
  query: string
  sort: SortMode
}
type DetailEntry = {
  view: Exclude<DetailView, null>
  origin: NavSnapshot
  originLabel: string
  title: string
}

type ThemePreset = 'liquid-glass' | 'midnight' | 'aurora' | 'sakura' | 'pearl'
type AppearancePreferences = {
  theme: 'dark' | 'light'
  preset: ThemePreset
  accent: 'red' | 'gold' | 'violet' | 'blue' | 'green'
  density: 'comfortable' | 'compact'
  radius: 'small' | 'medium' | 'large'
  animations: boolean
  backgroundImage: string | null
  backgroundBlur: number
  backgroundDim: number
}

type ThemeOption = { id: ThemePreset; label: string; description: string; mode: 'dark' | 'light'; accent: AppearancePreferences['accent'] }
const THEME_OPTIONS: ThemeOption[] = [
  { id: 'liquid-glass', label: 'Liquid Glass', description: 'Cristal translúcido, desenfoque y profundidad.', mode: 'dark', accent: 'violet' },
  { id: 'midnight', label: 'Midnight', description: 'Oscuro profundo y superficies sobrias.', mode: 'dark', accent: 'blue' },
  { id: 'aurora', label: 'Aurora', description: 'Tonos teal y azul con luz ambiental.', mode: 'dark', accent: 'green' },
  { id: 'sakura', label: 'Sakura', description: 'Lavanda y rosa con un acabado suave.', mode: 'dark', accent: 'red' },
  { id: 'pearl', label: 'Pearl', description: 'Claro, luminoso y minimalista.', mode: 'light', accent: 'violet' }
]

const DEFAULT_APPEARANCE: AppearancePreferences = {
  theme: 'dark', preset: 'liquid-glass', accent: 'violet', density: 'comfortable', radius: 'medium', animations: true, backgroundImage: null, backgroundBlur: 18, backgroundDim: 34
}

const ACCENT_PRESETS: Record<AppearancePreferences['accent'], { label: string; color: string; rgb: string; onAccent: string }> = {
  red: { label: 'Rojo Atlas', color: '#c83b43', rgb: '200,59,67', onAccent: '#fff8f8' },
  gold: { label: 'Dorado cálido', color: '#b99a58', rgb: '185,154,88', onAccent: '#201704' },
  violet: { label: 'Violeta', color: '#9474d6', rgb: '148,116,214', onAccent: '#170d25' },
  blue: { label: 'Azul hielo', color: '#B7C4FF', rgb: '183,196,255', onAccent: '#101936' },
  green: { label: 'Verde salvia', color: '#4d9b7a', rgb: '77,155,122', onAccent: '#082016' }
}

function readAppearancePreferences(): AppearancePreferences {
  try {
    const raw = window.localStorage.getItem('vrchat-library.appearance.v1')
    if (!raw) return DEFAULT_APPEARANCE
    const value = JSON.parse(raw) as Partial<AppearancePreferences>
    const preset = THEME_OPTIONS.some((option) => option.id === value.preset)
      ? value.preset as ThemePreset
      : value.theme === 'light' ? 'pearl' : 'liquid-glass'
    const themeOption = THEME_OPTIONS.find((option) => option.id === preset) ?? THEME_OPTIONS[0]
    const backgroundImage = typeof value.backgroundImage === 'string' && value.backgroundImage.startsWith('theme-background://') ? value.backgroundImage : null
    const clamp = (number: unknown, min: number, max: number, fallback: number) => typeof number === 'number' && Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback
    return {
      theme: themeOption.mode,
      preset,
      accent: value.accent && value.accent in ACCENT_PRESETS ? value.accent : themeOption.accent,
      density: value.density === 'compact' ? 'compact' : 'comfortable',
      radius: value.radius === 'small' || value.radius === 'large' ? value.radius : 'medium',
      animations: value.animations !== false,
      backgroundImage,
      backgroundBlur: clamp(value.backgroundBlur, 0, 30, DEFAULT_APPEARANCE.backgroundBlur),
      backgroundDim: clamp(value.backgroundDim, 0, 80, DEFAULT_APPEARANCE.backgroundDim)
    }
  } catch { return DEFAULT_APPEARANCE }
}

const EMPTY_PREVIEW = 'linear-gradient(145deg,#25272c 0%,#17191d 56%,#111316 100%)'

const ASSET_CATEGORY_OPTIONS: AssetCategory[] = ['Ropa', 'Zapatos', 'Accesorios', 'Cabello', 'Texturas', 'Otros']

function formatSpeed(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Calculando…'
  return `${formatBytes(bytes)}/s`
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1 }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}
type PrimaryScreen = 'dashboard' | 'home' | 'bases' | 'favorites' | 'booth' | 'family'

function TitleBar({ screen, query, searchRef, onSearchChange, onNavigate, onOpenSettings, onOpenDownloads, onOpenImport, onRefresh, downloadsCount, downloadsActive, downloadsOpen, adminMode }: {
  screen: Screen
  query: string
  searchRef: RefObject<HTMLInputElement | null>
  onSearchChange: (value: string) => void
  onNavigate: (screen: PrimaryScreen) => void
  onOpenSettings: () => void
  onOpenDownloads: () => void
  onOpenImport: () => void
  onRefresh: () => void
  downloadsCount: number
  downloadsActive: boolean
  downloadsOpen: boolean
  adminMode: boolean
}) {
  const isAssetsActive = screen === 'home' || screen === 'category' || screen === 'bases'
  return <header className="titlebar stitch-topbar">
    <div className="titlebar-left stitch-brand">
      <div className="brand-mark atlas-brand-mark"><img src={appIcon} alt="" draggable={false} /></div>
      <span className="brand-mini-name">VRChat Asset Library</span>
    </div>
    <label className="stitch-global-search" aria-label="Buscar en tu biblioteca">
      <Search size={15} />
      <input ref={searchRef} type="search" value={query} onChange={(event) => onSearchChange(event.target.value)} placeholder="Buscar en tu biblioteca..." />
      {query && <button type="button" onClick={() => onSearchChange('')} aria-label="Limpiar búsqueda"><X size={13}/></button>}
    </label>
    <nav className="stitch-primary-nav" aria-label="Navegación principal">
      <button type="button" title="Inicio" aria-label="Inicio" className={screen === 'dashboard' ? 'active' : ''} onClick={() => onNavigate('dashboard')}><Home size={14}/> <span>Inicio</span></button>
      <button type="button" title="Biblioteca" aria-label="Biblioteca" className={isAssetsActive ? 'active' : ''} onClick={() => onNavigate('home')}><LayoutGrid size={14}/> <span>Biblioteca</span></button>
      <button type="button" title="BOOTH" aria-label="BOOTH" className={screen === 'booth' ? 'active' : ''} onClick={() => onNavigate('booth')}><ShoppingBag size={14}/> <span>BOOTH</span></button>
      <button type="button" title="Favoritos" aria-label="Favoritos" className={screen === 'favorites' ? 'active' : ''} onClick={() => onNavigate('favorites')}><Heart size={14}/> <span>Favoritos</span></button>
      <button type="button" title="Biblioteca Familiar" aria-label="Biblioteca Familiar" className={screen === 'family' ? 'active' : ''} onClick={() => onNavigate('family')}><Users size={14}/> <span>Familiar</span></button>
      <button type="button" title="Descargas" aria-label="Descargas" className={downloadsOpen ? 'active' : ''} onClick={onOpenDownloads}><ArrowDownToLine size={14}/> <span>Descargas</span>{downloadsCount > 0 && <b>{downloadsCount}</b>}{downloadsActive && <i className="nav-live-dot"/>}</button>
      {adminMode && <button type="button" title="Importar" aria-label="Importar" className="stitch-import-nav" onClick={onOpenImport}><Upload size={14}/> <span>Importar</span></button>}
    </nav>
    <div className="titlebar-right stitch-top-actions">
      <button type="button" className="stitch-utility-pill" onClick={onRefresh} title="Actualizar biblioteca (F5)"><RefreshCw size={14}/> <span>F5</span></button>
      {adminMode && <span className="admin-shield-indicator" title="Modo administrador activo" aria-label="Modo administrador activo"><ShieldCheck size={15}/></span>}
      <button className={`titlebar-icon-btn stitch-settings-btn ${screen === 'settings' ? 'active' : ''}`} onClick={onOpenSettings} title="Configuración" aria-label="Configuración"><Settings size={17}/></button>
      <div className="window-controls stitch-window-controls">
        <button onClick={() => window.library.windowMinimize()} aria-label="Minimizar"><Minus size={13}/></button>
        <button onClick={() => window.library.windowToggleMaximize()} aria-label="Maximizar"><Square size={11}/></button>
        <button className="close" onClick={() => window.library.windowClose()} aria-label="Cerrar"><X size={13}/></button>
      </div>
    </div>
  </header>
}


const BOOTH_SORT_OPTIONS: Array<{ value: BoothCatalogSort; label: string }> = [
  { value: 'popular', label: 'Más populares' },
  { value: 'new', label: 'Más recientes' },
  { value: 'wish_lists', label: 'Más favoritos en BOOTH' },
  { value: 'price_asc', label: 'Precio: menor a mayor' },
  { value: 'price_desc', label: 'Precio: mayor a menor' }
]

const BOOTH_MODE_OPTIONS: Array<{ value: BoothCatalogMode; label: string; description: string }> = [
  { value: 'catalog', label: 'Todo el catálogo', description: 'Publicaciones digitales de las categorías 3D que BOOTH muestra con la etiqueta VRChat.' },
  { value: 'offers', label: 'En descuento', description: 'Publicaciones etiquetadas como Sale en BOOTH. Comprueba el precio y la vigencia en su ficha.' },
  { value: 'free', label: 'Gratuitos', description: 'Publicaciones marcadas como gratuitas y filtradas por precio cero.' }
]

type BoothExplorerSavedState = {
  search: string
  selectedCategory: BoothCatalogCategory
  mode: BoothCatalogMode
  sort: BoothCatalogSort
  minPrice: string
  maxPrice: string
  showFilters: boolean
  items: BoothCatalogItem[]
  page: number
  hasNextPage: boolean
  totalCount: number | null
  lastUpdated: string | null
}

const BOOTH_EXPLORER_STATE_KEY = 'vrchat-library.booth-explorer.v1'
const DEFAULT_BOOTH_EXPLORER_STATE: BoothExplorerSavedState = {
  search: '', selectedCategory: '3D Models', mode: 'catalog', sort: 'popular', minPrice: '', maxPrice: '',
  showFilters: false, items: [], page: 0, hasNextPage: false, totalCount: null, lastUpdated: null
}

function readBoothExplorerSavedState(): BoothExplorerSavedState {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOTH_EXPLORER_STATE_KEY) || 'null') as Partial<BoothExplorerSavedState> | null
    if (!parsed || typeof parsed !== 'object') return DEFAULT_BOOTH_EXPLORER_STATE
    const categories = BOOTH_CATALOG_CATEGORIES.map((category) => category.value) as readonly string[]
    const modes: BoothCatalogMode[] = ['catalog', 'offers', 'free']
    const sorts: BoothCatalogSort[] = ['popular', 'new', 'wish_lists', 'price_asc', 'price_desc']
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      selectedCategory: categories.includes(parsed.selectedCategory ?? '') ? parsed.selectedCategory as BoothCatalogCategory : '3D Models',
      mode: modes.includes(parsed.mode as BoothCatalogMode) ? parsed.mode as BoothCatalogMode : 'catalog',
      sort: sorts.includes(parsed.sort as BoothCatalogSort) ? parsed.sort as BoothCatalogSort : 'popular',
      minPrice: typeof parsed.minPrice === 'string' ? parsed.minPrice : '',
      maxPrice: typeof parsed.maxPrice === 'string' ? parsed.maxPrice : '',
      showFilters: parsed.showFilters === true,
      items: Array.isArray(parsed.items) ? parsed.items.filter((item): item is BoothCatalogItem => Boolean(item && typeof item.id === 'string' && typeof item.productUrl === 'string' && typeof item.title === 'string')) : [],
      page: typeof parsed.page === 'number' && Number.isFinite(parsed.page) ? parsed.page : 0,
      hasNextPage: parsed.hasNextPage === true,
      totalCount: typeof parsed.totalCount === 'number' ? parsed.totalCount : null,
      lastUpdated: typeof parsed.lastUpdated === 'string' ? parsed.lastUpdated : null
    }
  } catch { return DEFAULT_BOOTH_EXPLORER_STATE }
}

const BOOTH_HOME_OFFERS_KEY = 'vrchat-library.booth-home-offers.v1'
type BoothHomeOffersSnapshot = { items: BoothCatalogItem[]; fetchedAt: string | null }
function readBoothHomeOffers(): BoothHomeOffersSnapshot {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOTH_HOME_OFFERS_KEY) || 'null') as Partial<BoothHomeOffersSnapshot> | null
    return {
      items: Array.isArray(parsed?.items) ? parsed.items.filter((item): item is BoothCatalogItem => Boolean(item && typeof item.id === 'string' && typeof item.productUrl === 'string' && item.isSale === true && item.isFree !== true)).slice(0, 12) : [],
      fetchedAt: typeof parsed?.fetchedAt === 'string' ? parsed.fetchedAt : null
    }
  } catch { return { items: [], fetchedAt: null } }
}

function toBoothImageSource(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const remote = new URL(value)
    if (remote.protocol !== 'https:' || remote.hostname.toLowerCase() !== 'booth.pximg.net') return null
    // Route image requests through Electron so it can send BOOTH's expected Referer,
    // enforce a strict CDN allowlist, and cache resized covers for the session.
    return `booth-image://cdn${remote.pathname}`
  } catch { return null }
}

function BoothProductCover({ item, detail = false }: { item: BoothCatalogItem; detail?: boolean }) {
  const coverRef = useRef<HTMLSpanElement | null>(null)
  const imageSource = toBoothImageSource(item.imageUrl)
  const [listingFailed, setListingFailed] = useState(!imageSource)
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null)
  const [fallbackFailed, setFallbackFailed] = useState(false)
  const [useDirectImage, setUseDirectImage] = useState(false)
  const [fallbackRequested, setFallbackRequested] = useState(false)
  const [fallbackLoading, setFallbackLoading] = useState(false)
  const resolvedSource = toBoothImageSource(resolvedUrl)
  const directSource = resolvedUrl || item.imageUrl
  const currentSource = useDirectImage ? directSource : (resolvedSource || (!listingFailed ? imageSource : null))

  useEffect(() => {
    setListingFailed(!imageSource)
    setResolvedUrl(null)
    setFallbackFailed(false)
    setUseDirectImage(false)
    setFallbackRequested(false)
    setFallbackLoading(false)
  }, [item.id, item.imageUrl, imageSource])

  useEffect(() => {
    if ((!listingFailed && imageSource) || fallbackRequested || fallbackFailed) return
    let cancelled = false
    let observer: IntersectionObserver | null = null

    const resolveCover = async () => {
      if (cancelled) return
      setFallbackRequested(true)
      setFallbackLoading(true)
      try {
        const url = await window.library.resolveBoothCatalogCover(item.id)
        if (cancelled) return
        if (url && toBoothImageSource(url)) setResolvedUrl(url)
        else setFallbackFailed(true)
      } catch {
        if (!cancelled) setFallbackFailed(true)
      } finally {
        if (!cancelled) setFallbackLoading(false)
      }
    }

    if (detail || typeof IntersectionObserver === 'undefined' || !coverRef.current) {
      void resolveCover()
    } else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect()
          void resolveCover()
        }
      }, { rootMargin: '420px 0px' })
      observer.observe(coverRef.current)
    }

    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [detail, fallbackFailed, fallbackRequested, imageSource, item.id, listingFailed])

  const handleImageError = () => {
    if (useDirectImage) setFallbackFailed(true)
    else if (resolvedSource || (listingFailed && resolvedUrl)) setUseDirectImage(true)
    else setListingFailed(true)
  }

  return <span ref={coverRef} className={`booth-product-image-shell ${detail ? 'is-detail' : ''}`}>
    {currentSource && !fallbackFailed
      ? <img src={currentSource} alt={item.title} loading={detail ? 'eager' : 'lazy'} decoding="async" crossOrigin={useDirectImage ? undefined : 'anonymous'} onError={handleImageError}/>
      : fallbackLoading
        ? <span className="booth-product-image-loading"><LoaderCircle size={detail ? 27 : 21} className="spin"/><small>Buscando portada original…</small></span>
        : <span className="booth-product-image-fallback"><Image size={detail ? 38 : 27}/><small>Portada no disponible</small></span>}
  </span>
}

function BoothExplorerPage({ adminMode, onOpenExternal, onImportProduct }: {
  adminMode: boolean
  onOpenExternal: (url: string) => void
  onImportProduct: (url: string) => void
}) {
  const [restoredState] = useState<BoothExplorerSavedState>(readBoothExplorerSavedState)
  const [search, setSearch] = useState(restoredState.search)
  const [selectedCategory, setSelectedCategory] = useState<BoothCatalogCategory>(restoredState.selectedCategory)
  const [mode, setMode] = useState<BoothCatalogMode>(restoredState.mode)
  const [sort, setSort] = useState<BoothCatalogSort>(restoredState.sort)
  const [minPrice, setMinPrice] = useState(restoredState.minPrice)
  const [maxPrice, setMaxPrice] = useState(restoredState.maxPrice)
  const [showFilters, setShowFilters] = useState(restoredState.showFilters)
  const [items, setItems] = useState<BoothCatalogItem[]>(restoredState.items)
  const [selectedItem, setSelectedItem] = useState<BoothCatalogItem | null>(null)
  const [page, setPage] = useState(restoredState.page)
  const [hasNextPage, setHasNextPage] = useState(restoredState.hasNextPage)
  const [totalCount, setTotalCount] = useState<number | null>(restoredState.totalCount)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string | null>(restoredState.lastUpdated)
  const requestSequence = useRef(0)

  useEffect(() => {
    try {
      window.localStorage.setItem(BOOTH_EXPLORER_STATE_KEY, JSON.stringify({
        search, selectedCategory, mode, sort, minPrice, maxPrice, showFilters, items, page, hasNextPage, totalCount, lastUpdated
      } satisfies BoothExplorerSavedState))
    } catch { /* BOOTH view restoration is best-effort if browser storage is unavailable. */ }
  }, [search, selectedCategory, mode, sort, minPrice, maxPrice, showFilters, items, page, hasNextPage, totalCount, lastUpdated])

  const loadCatalog = useCallback(async (requestedPage = 1, append = false, overrides: Partial<BoothCatalogSearchInput> = {}) => {
    const sequence = ++requestSequence.current
    const effective: BoothCatalogSearchInput = {
      category: selectedCategory,
      query: search,
      sort,
      page: requestedPage,
      mode,
      minPrice: minPrice.trim() ? Number(minPrice) : undefined,
      maxPrice: maxPrice.trim() ? Number(maxPrice) : undefined,
      ...overrides
    }
    if (append) setLoadingMore(true)
    else { setLoading(true); setError(null); setSelectedItem(null); setLastUpdated(null) }
    try {
      const result: BoothCatalogPage = await window.library.searchBoothCatalog(effective)
      if (sequence !== requestSequence.current) return
      let visible = result.items
      if (effective.mode === 'offers') visible = visible.filter((item) => item.isSale)
      if (effective.mode === 'free') visible = visible.filter((item) => item.isFree)
      if (effective.minPrice !== undefined) visible = visible.filter((item) => item.priceYen !== null && item.priceYen >= Number(effective.minPrice))
      if (effective.maxPrice !== undefined) visible = visible.filter((item) => item.priceYen !== null && item.priceYen <= Number(effective.maxPrice))
      setItems((current) => {
        if (!append) return visible
        const merged = new Map(current.map((item) => [item.id, item]))
        for (const item of visible) merged.set(item.id, item)
        return [...merged.values()]
      })
      setPage(result.page)
      setHasNextPage(result.hasNextPage)
      setTotalCount(result.totalCount)
      setLastUpdated(result.fetchedAt)
      setError(null)
    } catch (reason) {
      if (sequence !== requestSequence.current) return
      setError(reason instanceof Error ? reason.message : 'No se pudo consultar el catálogo público de BOOTH.')
      if (!append) setItems([])
    } finally {
      if (sequence === requestSequence.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [selectedCategory, search, sort, mode, minPrice, maxPrice])

  useEffect(() => {
    const reload = (event: KeyboardEvent) => { if (event.key === 'F5' && !event.ctrlKey && !event.altKey && !event.metaKey) void loadCatalog(1) }
    window.addEventListener('keydown', reload)
    return () => window.removeEventListener('keydown', reload)
  }, [loadCatalog])

  useEffect(() => { if (!restoredState.lastUpdated) void loadCatalog(1, false) }, [])

  const changeMode = (nextMode: BoothCatalogMode) => {
    setMode(nextMode)
    void loadCatalog(1, false, { mode: nextMode })
  }
  const changeCategory = (nextCategory: BoothCatalogCategory) => {
    setSelectedCategory(nextCategory)
    void loadCatalog(1, false, { category: nextCategory })
  }
  const changeSort = (nextSort: BoothCatalogSort) => {
    setSort(nextSort)
    void loadCatalog(1, false, { sort: nextSort })
  }
  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    void loadCatalog(1, false)
  }
  const submitPriceFilters = (event: FormEvent) => {
    event.preventDefault()
    void loadCatalog(1, false)
  }
  const countLabel = totalCount !== null ? `${totalCount.toLocaleString('es-ES')} publicaciones` : `${items.length} resultados cargados`
  const activeMode = BOOTH_MODE_OPTIONS.find((option) => option.value === mode) ?? BOOTH_MODE_OPTIONS[0]

  return <section className="booth-explorer-page booth-catalog-integrated booth-marketplace-layout">
    <header className="main-header booth-explorer-header">
      <div>
        <div className="eyebrow">MARKETPLACE · PUBLICACIONES DIGITALES</div>
        <h1>BOOTH</h1>
        <p className="header-sub">Explora publicaciones de BOOTH relacionadas con VRChat. Consulta sus portadas, creadores y precios sin salir de tu biblioteca.</p>
      </div>
      <div className="header-actions">
        <button type="button" className="secondary-button booth-open-site" onClick={() => onOpenExternal('https://booth.pm/en')}><ExternalLink size={14}/> Abrir BOOTH</button>
        <button type="button" className="secondary-button" onClick={() => void loadCatalog(1, false)} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''}/> Actualizar</button>
      </div>
    </header>


    <section className="booth-catalog-toolbar glass-panel">
      <form className="booth-catalog-search-form" onSubmit={submitSearch}>
        <label className="booth-explorer-search-field booth-catalog-search-field">
          <Search size={17}/>
          <input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} placeholder="Buscar publicaciones, ropa, avatares o creadores…" aria-label="Buscar en BOOTH" />
          {search && <button type="button" onClick={() => { setSearch(''); void loadCatalog(1, false, { query: '' }) }} aria-label="Limpiar búsqueda"><X size={14}/></button>}
        </label>
        <button type="submit" className="primary-button booth-search-submit" disabled={loading}><Search size={15}/> Buscar</button>
      </form>

      <nav className="booth-category-nav" aria-label="Categorías de BOOTH">
        {BOOTH_CATALOG_CATEGORIES.map((category) => <button
          key={category.value}
          type="button"
          className={selectedCategory === category.value ? 'active' : ''}
          onClick={() => changeCategory(category.value)}
          title={category.description}
          aria-pressed={selectedCategory === category.value}
        >{category.shortLabel}</button>)}
      </nav>

      <div className="booth-catalog-controls booth-native-controls">
        <label className="booth-explorer-select booth-sort-select"><span>Ordenar</span><select value={sort} onChange={(event) => changeSort(event.target.value as BoothCatalogSort)}>{BOOTH_SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        <button type="button" className={`secondary-button booth-filter-toggle ${showFilters ? 'active' : ''}`} onClick={() => setShowFilters((value) => !value)}><SlidersHorizontal size={14}/> Filtros de precio</button>
        {showFilters && <button type="button" className="text-link-button booth-clear-price" onClick={() => { setMinPrice(''); setMaxPrice(''); void loadCatalog(1, false, { minPrice: undefined, maxPrice: undefined }) }}>Limpiar filtros</button>}
      </div>
      {showFilters && <form className="booth-price-filters" onSubmit={submitPriceFilters}>
        <label className="booth-explorer-select"><span>Precio mínimo (JPY)</span><input type="number" min="0" max="10000000" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="Sin mínimo" /></label>
        <label className="booth-explorer-select"><span>Precio máximo (JPY)</span><input type="number" min="0" max="10000000" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="Sin máximo" /></label>
        <button type="submit" className="primary-button" disabled={loading}>Aplicar filtros</button>
      </form>}
    </section>

    <nav className="booth-catalog-tabs booth-discovery-tabs" aria-label="Descubrimiento BOOTH">
      {BOOTH_MODE_OPTIONS.map((option) => <button key={option.value} type="button" className={mode === option.value ? 'active' : ''} onClick={() => changeMode(option.value)} aria-pressed={mode === option.value}>
        {option.value === 'offers' ? <Tag size={15}/> : option.value === 'free' ? <CheckCircle2 size={15}/> : <ShoppingBag size={15}/>}
        <span>{option.value === 'catalog' ? 'Todo' : option.value === 'offers' ? 'En descuento' : 'Gratis'}</span>
      </button>)}
      <span className="booth-default-sort-note">{sort === 'popular' ? 'Ordenado por popularidad' : BOOTH_SORT_OPTIONS.find((option) => option.value === sort)?.label}</span>
    </nav>

    <section className="booth-explorer-section booth-catalog-results-section">
      <div className="booth-explorer-section-heading booth-results-heading">
        <div><span className="eyebrow">{activeMode.label.toUpperCase()}</span><h2>{activeMode.label}</h2><p>{activeMode.description}</p></div>
        <div className="booth-results-meta"><strong>{countLabel}</strong><span>{items.length} mostrados · Página {page || 1}</span></div>
      </div>

      {error && <div className="booth-catalog-error"><AlertCircle size={16}/><div><strong>No se pudo cargar BOOTH</strong><p>{error}</p><small>Se consultan páginas públicas y no se sustituyen los resultados por productos de ejemplo.</small></div><button type="button" className="secondary-button" onClick={() => void loadCatalog(1, false)}>Reintentar</button></div>}
      {loading && items.length === 0 && <div className="booth-catalog-loading"><LoaderCircle size={24} className="spin"/><strong>Consultando publicaciones de BOOTH…</strong><span>Las portadas, títulos y precios se leen de los resultados públicos. La carga se realiza página por página.</span></div>}
      {!loading && !error && items.length === 0 && <div className="booth-catalog-empty"><ShoppingBag size={28}/><strong>No hay publicaciones para estos filtros.</strong><span>Prueba otra categoría, modifica la búsqueda o limpia los filtros de precio.</span></div>}

      {items.length > 0 && <div className="booth-explorer-workbench">
      <div className="booth-product-grid booth-listing-grid">
        {items.map((item) => <article className={`booth-product-card booth-listing-card ${selectedItem?.id === item.id ? 'is-previewed' : ''}`} key={item.id}>
          <button type="button" className="booth-product-image-button" onClick={() => setSelectedItem(item)} aria-label={`Ver publicación ${item.title}`}>
            <BoothProductCover item={item}/>
            {item.isSale && <span className="booth-product-sale-badge">{item.salePercent !== null ? `${item.salePercent}% OFF` : 'SALE'}</span>}
            {item.isFree && <span className="booth-product-free-badge">GRATIS</span>}
          </button>
          <div className="booth-product-info booth-listing-info">
            <button type="button" className="booth-product-title" onClick={() => setSelectedItem(item)} title={item.title}>{item.title}</button>
            {item.creatorUrl ? <button type="button" className="booth-product-creator booth-creator-link" onClick={() => onOpenExternal(item.creatorUrl!)}>{item.creator}</button> : <span className="booth-product-creator">{item.creator}</span>}
            <div className="booth-product-bottom">
              <div className="booth-product-price"><strong>{item.priceLabel}</strong>{item.originalPriceYen !== null && item.priceYen !== null && item.originalPriceYen > item.priceYen && <del>¥{item.originalPriceYen.toLocaleString('ja-JP')}</del>}</div>

            </div>
          </div>
        </article>)}
      </div>
      <aside className="booth-explorer-preview" aria-label="Vista previa de publicación">
        {selectedItem ? <>
          <div className="booth-explorer-preview-cover"><BoothProductCover item={selectedItem} detail/></div>
          <div className="booth-explorer-preview-copy">
            <span className="eyebrow">VISTA PREVIA · {selectedItem.category}</span>
            <h3>{selectedItem.title}</h3>
            <p>{selectedItem.creator}</p>
            <div className="booth-product-detail-price"><strong>{selectedItem.priceLabel}</strong>{selectedItem.originalPriceYen !== null && selectedItem.priceYen !== null && selectedItem.originalPriceYen > selectedItem.priceYen && <del>¥{selectedItem.originalPriceYen.toLocaleString('ja-JP')}</del>}</div>
            <div className="booth-explorer-preview-actions">
              <button type="button" className="secondary-button" onClick={() => onOpenExternal(selectedItem.productUrl)}><ExternalLink size={14}/> Abrir publicación</button>
              {adminMode && <button type="button" className="primary-button" onClick={() => onImportProduct(selectedItem.productUrl)}><Plus size={14}/> Importar</button>}
            </div>
          </div>
        </> : <div className="booth-explorer-preview-empty"><Search size={24}/><strong>Selecciona una publicación</strong><span>La vista previa aparecerá aquí sin abrir otra ventana.</span></div>}
      </aside>
      </div>}

      {loading && items.length > 0 && <div className="booth-catalog-inline-loading"><LoaderCircle size={16} className="spin"/> Actualizando resultados…</div>}
      {hasNextPage && !loading && <div className="booth-catalog-load-more"><button type="button" className="secondary-button" onClick={() => void loadCatalog(page + 1, true)} disabled={loadingMore}>{loadingMore ? <><LoaderCircle size={14} className="spin"/> Cargando…</> : <><ChevronDown size={15}/> Ver más publicaciones</>}</button><span>Se carga una página cada vez para evitar consultas masivas.</span></div>}
      {lastUpdated && <div className="booth-catalog-updated">Última consulta: {new Date(lastUpdated).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · Resultados temporales en caché.</div>}
    </section>

    <div className="booth-explorer-footer-note"><CheckCircle2 size={14}/><span>Catálogo público de BOOTH · Portadas y datos pertenecen a sus publicaciones originales. La compra, las variantes, las condiciones y la disponibilidad se verifican en BOOTH.</span></div>

    {selectedItem && <div className="booth-product-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedItem(null) }}>
      <section className="booth-product-detail glass-panel" role="dialog" aria-modal="true" aria-labelledby="booth-product-detail-title">
        <button type="button" className="booth-product-detail-close" onClick={() => setSelectedItem(null)} aria-label="Cerrar"><X size={17}/></button>
        <div className="booth-product-detail-image"><BoothProductCover item={selectedItem} detail/></div>
        <div className="booth-product-detail-copy">
          <span className="eyebrow">PUBLICACIÓN DE BOOTH · {selectedItem.category}</span>
          <h2 id="booth-product-detail-title">{selectedItem.title}</h2>
          <p className="booth-product-detail-creator">{selectedItem.creator}</p>
          <div className="booth-product-detail-price"><strong>{selectedItem.priceLabel}</strong>{selectedItem.originalPriceYen !== null && selectedItem.priceYen !== null && selectedItem.originalPriceYen > selectedItem.priceYen && <del>¥{selectedItem.originalPriceYen.toLocaleString('ja-JP')}</del>}{selectedItem.isSale && selectedItem.salePercent === null && <small className="booth-sale-tag-note">Etiqueta Sale en BOOTH; confirma el precio en la publicación.</small>}</div>
          <p>Vista previa de la publicación. Consulta en BOOTH la descripción completa, las variantes, las condiciones de uso y la disponibilidad.</p>
          <div className="booth-product-detail-actions">
            <button type="button" className="secondary-button" onClick={() => onOpenExternal(selectedItem.productUrl)}><ExternalLink size={14}/> Ver en BOOTH</button>
            {adminMode && <button type="button" className="primary-button" onClick={() => { const url = selectedItem.productUrl; setSelectedItem(null); onImportProduct(url) }}><Plus size={14}/> Analizar e importar</button>}
          </div>
          {!adminMode && <small>La importación a la biblioteca está disponible en modo administrador.</small>}
        </div>
      </section>
    </div>}
  </section>
}

const BOOTH_HOME_POPULAR_KEY = 'vrchat-library.booth-home-popular.v1'
type BoothHomePopularSnapshot = { items: BoothCatalogItem[]; fetchedAt: string | null }
function readBoothHomePopular(): BoothHomePopularSnapshot {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOTH_HOME_POPULAR_KEY) || 'null') as Partial<BoothHomePopularSnapshot> | null
    return {
      items: Array.isArray(parsed?.items) ? parsed.items.filter((item): item is BoothCatalogItem => Boolean(item && typeof item.id === 'string' && typeof item.productUrl === 'string' && item.isSale !== true && item.isFree !== true)).slice(0, 8) : [],
      fetchedAt: typeof parsed?.fetchedAt === 'string' ? parsed.fetchedAt : null
    }
  } catch { return { items: [], fetchedAt: null } }
}

function BoothHomeCarousel({ title, eyebrow, description, items, loading, failed, empty, onOpenBooth, onOpenExternal, variant = 'popular' }: {
  title: string; eyebrow: string; description: string; items: BoothCatalogItem[]; loading: boolean; failed: boolean; empty: string
  onOpenBooth: () => void; onOpenExternal: (url: string) => void; variant?: 'popular' | 'offers'
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const move = (direction: -1 | 1) => {
    const track = trackRef.current
    if (!track) return
    track.scrollBy({ left: direction * Math.max(260, track.clientWidth * 0.78), behavior: 'smooth' })
  }
  return <section className={`stitch-home-section booth-home-section booth-home-${variant}`}>
    <div className="stitch-home-section-heading booth-home-heading">
      <div><span>{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>
      <div className="booth-home-heading-actions">
        <button type="button" className="booth-home-view-all" onClick={onOpenBooth}>Explorar BOOTH <ChevronRight size={15}/></button>
        <button type="button" className="booth-home-arrow" onClick={() => move(-1)} aria-label={`Anterior: ${title}`}><ChevronLeft size={17}/></button>
        <button type="button" className="booth-home-arrow" onClick={() => move(1)} aria-label={`Siguiente: ${title}`}><ChevronRight size={17}/></button>
      </div>
    </div>
    {items.length > 0 ? <div className="booth-home-carousel" ref={trackRef}>
      {items.map((item) => <button type="button" className="booth-home-offer-card" key={item.id} onClick={() => onOpenExternal(item.productUrl)} title={`Abrir ${item.title} en BOOTH`}>
        <span className="booth-home-offer-cover"><BoothProductCover item={item}/>{variant === 'offers' && <i>{item.salePercent !== null ? `${item.salePercent}% OFF` : 'SALE'}</i>}</span>
        <span className="booth-home-offer-copy"><strong>{item.title}</strong><small>{item.creator || 'Creador no indicado'}</small><span className="booth-home-offer-price"><b>{item.priceLabel}</b>{item.originalPriceYen !== null && item.priceYen !== null && item.originalPriceYen > item.priceYen && <del>¥{item.originalPriceYen.toLocaleString('ja-JP')}</del>}</span></span>
      </button>)}
    </div> : <div className="booth-home-offers-empty">{loading ? <><LoaderCircle size={17} className="spin"/> Consultando publicaciones de BOOTH…</> : failed ? 'No se pudo consultar BOOTH ahora mismo.' : empty}</div>}
  </section>
}

function HomeBoothPopular({ onOpenBooth, onOpenExternal }: { onOpenBooth: () => void; onOpenExternal: (url: string) => void }) {
  const [snapshot, setSnapshot] = useState<BoothHomePopularSnapshot>(readBoothHomePopular)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (snapshot.fetchedAt && Date.now() - new Date(snapshot.fetchedAt).getTime() < 30 * 60 * 1000) return
    let active = true
    setLoading(true); setFailed(false)
    void window.library.searchBoothCatalog({ category: '3D Models', sort: 'popular', page: 1, mode: 'catalog' })
      .then((result) => {
        if (!active) return
        const popular = result.items.filter((item) => !item.isSale && !item.isFree).slice(0, 8)
        const next = { items: popular, fetchedAt: result.fetchedAt || new Date().toISOString() }
        setSnapshot(next)
        try { window.localStorage.setItem(BOOTH_HOME_POPULAR_KEY, JSON.stringify(next)) } catch { /* Optional cache. */ }
      })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return <BoothHomeCarousel title="Populares" eyebrow="BOOTH · MÁS EXPLORADOS" description="Publicaciones populares de la comunidad en BOOTH." items={snapshot.items} loading={loading} failed={failed} empty="No hay publicaciones populares disponibles para mostrar." onOpenBooth={onOpenBooth} onOpenExternal={onOpenExternal}/>
}

function HomeBoothOffers({ onOpenBooth, onOpenExternal }: { onOpenBooth: () => void; onOpenExternal: (url: string) => void }) {
  const [snapshot, setSnapshot] = useState<BoothHomeOffersSnapshot>(readBoothHomeOffers)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const fresh = snapshot.fetchedAt !== null && Date.now() - new Date(snapshot.fetchedAt).getTime() < 30 * 60 * 1000
    if (fresh) return
    let active = true
    setLoading(true); setFailed(false)
    void window.library.searchBoothCatalog({ category: '3D Models', sort: 'popular', page: 1, mode: 'offers' })
      .then((result) => {
        if (!active) return
        const offers = result.items.filter((item) => item.isSale && !item.isFree).slice(0, 12)
        const next = { items: offers, fetchedAt: result.fetchedAt || new Date().toISOString() }
        setSnapshot(next)
        try { window.localStorage.setItem(BOOTH_HOME_OFFERS_KEY, JSON.stringify(next)) } catch { /* Cache is optional. */ }
      })
      .catch(() => { if (active) setFailed(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return <BoothHomeCarousel title="En descuento" eyebrow="BOOTH · PUBLICACIONES EN OFERTA" description="Ofertas activas en publicaciones de BOOTH. Desliza para ver más." items={snapshot.items} loading={loading} failed={failed} empty="No hay ofertas disponibles para mostrar en este momento." onOpenBooth={onOpenBooth} onOpenExternal={onOpenExternal} variant="offers"/>
}

function coverStyle(asset: { coverOffsetX?: number; coverOffsetY?: number; coverScale?: number }) {
  const x = asset.coverOffsetX ?? 0
  const y = asset.coverOffsetY ?? 0
  const scale = asset.coverScale ?? 1
  return { objectPosition: `${50 + x / 2}% ${50 + y / 2}%`, transform: `scale(${scale})` } as CSSProperties
}

function AssetCardView({ asset, selected, onOpen, onToggleFavorite, draggable = false, dragging = false, onDragStart, onDragEnd, onDrop, onContextMenu, onMenu, storage, downloads }: {
  asset: Asset
  selected: boolean
  onOpen: () => void
  onToggleFavorite: () => void
  draggable?: boolean
  dragging?: boolean
  onDrop?: (targetId: number, sourceId: number) => void
  onDragStart?: (id: number) => void
  onDragEnd?: () => void
  onContextMenu?: (event: any, id: number) => void
  onMenu?: (event: any, id: number) => void
  storage: StorageStatus | null
  downloads: DownloadRecord[]
}) {
  const preview = sourceForKey(asset.previewKey)
  const localState = availability(asset, storage, downloads)
  return <article
    className={`asset-card ${selected ? 'selected' : ''} ${dragging ? 'is-dragging' : ''} ${draggable ? 'admin-draggable' : ''}`}
    draggable={draggable}
    onContextMenu={(event) => onContextMenu?.(event, asset.id)}
    onDragStart={(event) => { if (!draggable) return; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(asset.id)); onDragStart?.(asset.id) }}
    onDragEnd={() => onDragEnd?.()}
    onDragOver={(event) => { if (draggable) event.preventDefault() }}
    onDrop={(event) => { if (!draggable) return; event.preventDefault(); const sourceId = Number(event.dataTransfer.getData('text/plain')); if (sourceId && sourceId !== asset.id) onDrop?.(asset.id, sourceId) }}
  >
    <button className="asset-card-main" onClick={onOpen} aria-label={`Abrir ${asset.name}`}>
      <div className="asset-card-image square-cover" style={preview.kind === 'gradient' ? { background: preview.value } : undefined}>
        {preview.kind === 'image' ? <img src={preview.value} alt={asset.name} style={coverStyle(asset)} loading="lazy" decoding="async" /> : <div className="asset-image-fallback"><Image size={34} /></div>}
        <div className="asset-image-overlay" />
        <div className="asset-base-badges">{asset.bases.slice(0,2).map((b)=><span key={b.id} className="base-chip" style={{ borderColor: b.color + '88' }}>{b.shortName}</span>)}{asset.bases.length>2 && <span className="base-chip">+{asset.bases.length-2}</span>}</div>
      </div>
      <div className="asset-card-body">
        <div className="asset-card-title">{asset.name}</div>
        <div className="asset-card-creator">{asset.creator || 'Sin creador'}</div>
        <div className="asset-card-meta">
          <span className="asset-category-pill">{categoryDisplayName(asset.category)}</span>
          <InstallationPill state={installationState(localState.label, localState.tone)} compact />
        </div>
      </div>
    </button>
    {onMenu && <button type="button" className="card-actions-button" onClick={(event) => { event.stopPropagation(); onMenu(event, asset.id) }} aria-label={`Acciones para ${asset.name}`} aria-haspopup="menu" title="Abrir, editar, portada o eliminar"><span aria-hidden="true">•••</span></button>}
    <button type="button" className={`asset-favorite ${asset.isFavorite ? 'active' : ''}`} onClick={onToggleFavorite} aria-label={asset.isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'} aria-pressed={asset.isFavorite}>
      <Heart size={14} fill={asset.isFavorite ? 'currentColor' : 'none'} />
    </button>
    {draggable && <span className="asset-drag-hint" title="Arrastra para cambiar el orden"><GripVertical size={14} /></span>}
  </article>
}
const AssetCard = memo(AssetCardView, (previous, next) => previous.asset === next.asset && previous.selected === next.selected && previous.draggable === next.draggable && previous.dragging === next.dragging && previous.onDrop === next.onDrop && previous.onDragStart === next.onDragStart && previous.onDragEnd === next.onDragEnd && previous.onContextMenu === next.onContextMenu && previous.onMenu === next.onMenu && previous.storage === next.storage && previous.downloads === next.downloads)

type InstallationKey = 'installed' | 'not-downloaded' | 'downloading' | 'queued' | 'missing' | 'drive-offline' | 'error'
type InstallationState = {
  key: InstallationKey
  label: string
  short: string
  tone: 'ok' | 'warn' | 'muted'
  progress?: number
}

function installationState(label: string, tone: 'ok' | 'warn' | 'muted'): InstallationState {
  const lower = label.toLocaleLowerCase()
  const progressMatch = label.match(/(\d{1,3})%/)
  const progress = progressMatch ? Math.min(100, Number(progressMatch[1])) : undefined
  if (lower.includes('proceso') || lower.includes('extrayendo')) return { key: 'downloading', label: progress === undefined ? 'Descargando' : `Descargando ${progress}%`, short: 'Descargando', tone: 'warn', progress }
  if (lower.includes('cola')) return { key: 'queued', label: 'En cola', short: 'En cola', tone: 'warn' }
  if (lower.includes('eliminado') || lower.includes('modificada') || lower.includes('incompleta') || lower.includes('no encontrado') || lower.includes('cambiado')) return { key: 'missing', label: 'Falta la carpeta extraída', short: 'Volver a descargar', tone: 'warn' }
  if (lower.includes('desconectado')) return { key: 'drive-offline', label: 'Unidad desconectada', short: 'Unidad desconectada', tone: 'warn' }
  if (lower.includes('error') || lower.includes('interrumpida') || lower.includes('cancelada')) return { key: 'error', label: 'Error de descarga', short: 'Error', tone: 'warn' }
  if (lower.includes('instalado') || lower.includes('disponible localmente') || lower.includes('archivo disponible')) return { key: 'installed', label: 'Instalado', short: 'Instalado', tone: 'ok' }
  return { key: 'not-downloaded', label: 'No descargado', short: 'Descargar', tone: 'muted' }
}

function availabilityShortLabel(label: string): string {
  return installationState(label, 'muted').short
}

function InstallationPill({ state, compact = false }: { state: InstallationState; compact?: boolean }) {
  const Icon = state.key === 'installed' ? FolderOpen
    : state.key === 'not-downloaded' ? Download
    : state.key === 'drive-offline' ? HardDrive
    : state.key === 'downloading' || state.key === 'queued' ? ArrowDownToLine
    : RefreshCw
  return <span className={`installation-pill ${state.key} ${state.tone} ${compact ? 'compact' : ''}`} title={state.label}><Icon size={compact ? 12 : 14} /><span>{compact ? state.short : state.label}</span></span>
}

function useModalA11y<T extends HTMLElement = HTMLElement>(onClose: () => void, dirty = false) {
  const dialogRef = useRef<T | null>(null)
  const onCloseRef = useRef(onClose)
  const dirtyRef = useRef(dirty)
  const [confirmDirty, setConfirmDirty] = useState(false)
  onCloseRef.current = onClose
  dirtyRef.current = dirty
  const requestClose = useCallback(() => {
    if (dirtyRef.current) setConfirmDirty(true)
    else onCloseRef.current()
  }, [])
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previous = document.activeElement as HTMLElement | null
    const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const focusables = () => Array.from(dialog.querySelectorAll<HTMLElement>(selector)).filter((element) => element.getClientRects().length > 0)
    const isTopDialog = () => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'))
      return dialogs[dialogs.length - 1] === dialog
    }
    focusables()[0]?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog()) return
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); requestClose(); return }
      if (event.key !== 'Tab') return
      const items = focusables()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      else if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      if (previous && previous.isConnected) previous.focus()
    }
  }, [requestClose])
  return { dialogRef, requestClose, confirmDirty, setConfirmDirty }
}

function DirtyCloseConfirmModal({ onCancel, onDiscard }: { onCancel: () => void; onDiscard: () => void }) {
  const { dialogRef, requestClose } = useModalA11y(onCancel)
  return <div className="modal-backdrop confirm-action-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <section ref={dialogRef} className="modal-card confirm-action-modal" role="dialog" aria-modal="true" aria-labelledby="dirty-close-title">
      <div className="confirm-action-icon danger"><AlertCircle size={21} /></div>
      <div className="confirm-action-copy"><span className="eyebrow">CAMBIOS SIN GUARDAR</span><h2 id="dirty-close-title">Descartar cambios</h2><p>Hay datos en este formulario que todavía no se han guardado. Si cierras ahora, se perderán.</p></div>
      <div className="confirm-action-footer"><button type="button" className="ghost-button" onClick={requestClose}>Seguir editando</button><button type="button" className="danger-confirm-button" onClick={onDiscard}><Trash2 size={14} /> Descartar</button></div>
    </section>
  </div>
}

function ConfirmPromptModal({ title, message, confirmLabel, onCancel, onConfirm }: { title: string; message: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void }) {
  const { dialogRef, requestClose } = useModalA11y(onCancel)
  return <div className="modal-backdrop confirm-action-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <section ref={dialogRef} className="modal-card confirm-action-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-prompt-title">
      <div className="confirm-action-icon danger"><AlertCircle size={21} /></div>
      <div className="confirm-action-copy"><span className="eyebrow">CONFIRMACIÓN</span><h2 id="confirm-prompt-title">{title}</h2><p>{message}</p></div>
      <div className="confirm-action-footer"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="button" className="danger-confirm-button" onClick={onConfirm}><Trash2 size={14} /> {confirmLabel}</button></div>
    </section>
  </div>
}

function sourceForKey(key?: string | null): { kind: 'image' | 'gradient'; value: string } {
  if (key?.startsWith('custom/')) return { kind: 'image', value: `asset-preview://preview/${key.slice('custom/'.length)}` }
  return { kind: 'gradient', value: EMPTY_PREVIEW }
}
function shortLabel(name: string): string { const parts = name.trim().split(/\s+/).filter(Boolean); return (parts.slice(0,2).map(p=>p[0]).join('') || name.slice(0,2)).toUpperCase() }
function availability(asset: Asset, storage: StorageStatus | null, downloads: DownloadRecord[]) {
  const active = downloads.find((d) => d.assetId === asset.id && (d.status === 'downloading' || d.status === 'extracting' || d.status === 'queued'))
  if (active) return { label: active.status === 'queued' ? 'Descarga en cola' : `Descarga en proceso (${active.progress}%)`, tone: 'warn' as const }
  const latestCompleted = downloads.find((d) => d.assetId === asset.id && d.status === 'completed')
  if (latestCompleted && latestCompleted.localAvailable === false) return { label: 'Instalación modificada o incompleta · Descargar de nuevo', tone: 'warn' as const }
  if (latestCompleted?.localAvailable === true) return { label: 'Instalado', tone: 'ok' as const }
  const failed = downloads.find((d) => d.assetId === asset.id && (d.status === 'error' || d.status === 'cancelled'))
  const file = asset.files.find((item) => item.status === 'available') ?? asset.files[0]
  if (!file) {
    if (failed) return { label: failed.status === 'cancelled' ? 'Descarga cancelada / no descargado' : 'Descarga interrumpida / con error', tone: 'warn' as const }
    return { label: 'No descargado', tone: 'muted' as const }
  }
  if (file.status === 'available') return { label: storage?.connected === false ? 'Disponible en disco externo desconectado' : 'Disponible localmente', tone: storage?.connected === false ? 'warn' as const : 'ok' as const }
  if (file.status === 'drive-offline') return { label: 'Disco externo desconectado', tone: 'warn' as const }
  if (file.status === 'missing') return { label: 'Archivo no encontrado', tone: 'warn' as const }
  if (failed) return { label: 'Descarga interrumpida / con error', tone: 'warn' as const }
  return { label: 'No descargado', tone: 'muted' as const }
}
function baseAvailability(base: AvatarBase, storage: StorageStatus | null, downloads: DownloadRecord[]) {
  const active = downloads.find((d) => d.baseId === base.id && (d.status === 'downloading' || d.status === 'extracting' || d.status === 'queued'))
  if (active) return { label: active.status === 'queued' ? 'Descarga en cola' : `Descarga en proceso (${active.progress}%)`, tone: 'warn' as const }
  const latestCompleted = downloads.find((d) => d.baseId === base.id && d.status === 'completed')
  if (latestCompleted && latestCompleted.localAvailable === false) return { label: 'Instalación modificada o incompleta · Descargar de nuevo', tone: 'warn' as const }
  if (latestCompleted?.localAvailable === true) return { label: 'Instalado', tone: 'ok' as const }
  const failed = downloads.find((d) => d.baseId === base.id && (d.status === 'error' || d.status === 'cancelled'))
  const file = base.files.find((item) => item.status === 'available') ?? base.files[0]
  if (!file) {
    if (failed) return { label: failed.status === 'cancelled' ? 'Descarga cancelada' : 'Descarga interrumpida', tone: 'warn' as const }
    return { label: 'Base registrada; archivo no descargado', tone: 'muted' as const }
  }
  if (file.status === 'available') return { label: storage?.connected === false ? 'Archivo disponible; unidad desconectada' : 'Archivo disponible localmente', tone: storage?.connected === false ? 'warn' as const : 'ok' as const }
  if (file.status === 'drive-offline') return { label: 'Disco externo desconectado', tone: 'warn' as const }
  if (file.status === 'missing') return { label: 'Archivo no encontrado', tone: 'warn' as const }
  return { label: 'Archivo no disponible', tone: 'warn' as const }
}

function getBaseCardStatus(base: AvatarBase, storage: StorageStatus | null, downloads: DownloadRecord[]) {
  const raw = baseAvailability(base, storage, downloads)
  const state = installationState(raw.label, raw.tone)
  switch (state.key) {
    case 'installed': return { key: 'installed', label: 'Instalada', title: 'Los archivos de esta base están disponibles localmente.' }
    case 'downloading': return { key: 'downloading', label: state.progress === undefined ? 'Descargando' : `Descargando ${state.progress}%`, title: raw.label }
    case 'queued': return { key: 'queued', label: 'En cola', title: raw.label }
    case 'drive-offline': return { key: 'offline', label: 'Unidad desconectada', title: raw.label }
    case 'missing': return { key: 'missing', label: 'Archivos faltantes', title: raw.label }
    case 'error': return { key: 'error', label: 'Error de descarga', title: raw.label }
    default: return { key: 'not-installed', label: 'Sin instalar', title: 'Esta base todavía no está instalada en este ordenador.' }
  }
}

function CoverEditorModal({ title, src, initial, onClose, onSave }: { title: string; src: {kind:'image'|'gradient'; value:string}; initial: { offsetX:number; offsetY:number; scale:number }; onClose: ()=>void; onSave: (v:{offsetX:number;offsetY:number;scale:number})=>Promise<void> }) {
  const [offsetX,setOffsetX]=useState(initial.offsetX||0)
  const [offsetY,setOffsetY]=useState(initial.offsetY||0)
  const [scale,setScale]=useState(initial.scale||1)
  const [saving,setSaving]=useState(false)
  const [err,setErr]=useState<string|null>(null)
  const reset=()=>{ setOffsetX(0); setOffsetY(0); setScale(1) }
  const save=async()=>{ setSaving(true); setErr(null); try{ await onSave({offsetX,offsetY,scale}); onClose() } catch(e){ setErr(e instanceof Error?e.message:'No se pudo guardar.') } finally{ setSaving(false) } }
  const style = { objectPosition: `${50 + offsetX/2}% ${50 + offsetY/2}%`, transform: `scale(${scale})` } as CSSProperties
  const dirty = offsetX !== (initial.offsetX || 0) || offsetY !== (initial.offsetY || 0) || scale !== (initial.scale || 1)
  const { dialogRef, requestClose, confirmDirty, setConfirmDirty } = useModalA11y<HTMLDivElement>(onClose, dirty)
  return <>
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card cover-editor-modal" role="dialog" aria-modal="true" aria-labelledby="cover-editor-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-header"><div><div className="eyebrow">PORTADA</div><h2 id="cover-editor-title">Ajustar portada</h2><p className="muted-inline" style={{marginTop:6}}>{title}. El recorte solo afecta la miniatura cuadrada del catálogo.</p></div></div>
      <div className="cover-editor-layout">
        <div className="cover-editor-preview" style={src.kind==='gradient'?{background:src.value}:undefined}>
          {src.kind==='image' ? <img src={src.value} alt={title} style={style} /> : <div className="asset-image-fallback"><Image size={42} /></div>}
        </div>
        <div className="cover-editor-controls">
          <label className="field"><span>Posición horizontal</span><input type="range" min={-100} max={100} value={offsetX} onChange={(e)=>setOffsetX(Number(e.target.value))} /></label>
          <label className="field"><span>Posición vertical</span><input type="range" min={-100} max={100} value={offsetY} onChange={(e)=>setOffsetY(Number(e.target.value))} /></label>
          <label className="field"><span>Zoom</span><input type="range" min={100} max={300} value={Math.round(scale*100)} onChange={(e)=>setScale(Number(e.target.value)/100)} /></label>
          <div className="settings-hint">Consejo: para fotos verticales, ajusta el encuadre para que la parte importante quede visible en la tarjeta cuadrada.</div>
          {err && <div className="form-error">{err}</div>}
          <div className="modal-actions"><button className="ghost-button" onClick={requestClose}>Cancelar</button><button className="ghost-button" onClick={reset}>Restablecer</button><button className="primary-button" onClick={()=>void save()} disabled={saving}>{saving?'Guardando...':'Guardar encuadre'}</button></div>
        </div>
      </div>
    </div>
    </div>
    {confirmDirty && <DirtyCloseConfirmModal onCancel={() => setConfirmDirty(false)} onDiscard={() => { setConfirmDirty(false); onClose() }} />}
  </>
}

function BaseCardView({ base, onOpen, draggable = false, dragging = false, onDragStart, onDragEnd, onDrop, onContextMenu, onMenu, storage, downloads }: {
  base: AvatarBase
  onOpen: () => void
  draggable?: boolean
  dragging?: boolean
  onDrop?: (targetId: number, sourceId: number) => void
  onDragStart?: (id: number) => void
  onDragEnd?: () => void
  onContextMenu?: (event: any, id: number) => void
  onMenu?: (event: any, id: number) => void
  storage: StorageStatus | null
  downloads: DownloadRecord[]
}) {
  const preview = sourceForKey(base.previewKey)
  const status = getBaseCardStatus(base, storage, downloads)
  return <article
    className={`base-sortable-card ${dragging ? 'is-dragging' : ''} ${draggable ? 'admin-draggable' : ''}`}
    draggable={draggable}
    onContextMenu={(event) => onContextMenu?.(event, base.id)}
    onDragStart={(event) => { if (!draggable) return; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(base.id)); onDragStart?.(base.id) }}
    onDragEnd={() => onDragEnd?.()}
    onDragOver={(event) => { if (draggable) event.preventDefault() }}
    onDrop={(event) => { if (!draggable) return; event.preventDefault(); const sourceId = Number(event.dataTransfer.getData('text/plain')); if (sourceId && sourceId !== base.id) onDrop?.(base.id, sourceId) }}
  >
    <button type="button" className="base-catalog-card" onClick={onOpen} aria-label={`Abrir ficha de ${base.name}`}>
      <div className="asset-card-image square-cover" style={preview.kind === 'gradient' ? { background: preview.value } : undefined}>
        {preview.kind === 'image' ? <img src={preview.value} alt={base.name} style={coverStyle(base)} loading="lazy" decoding="async" /> : <div className="asset-image-fallback"><Package size={34} /></div>}
        <div className="asset-image-overlay" />
      </div>
      <div className="base-card-copy">
        <div className="base-card-name" title={base.name}>{base.name}</div>
        <div className="base-card-creator" title={base.creator || 'Creador no especificado'}>{base.creator || 'Creador no especificado'}</div>
        <div className={`base-card-install-state ${status.key}`} title={status.title} aria-label={`Estado de ${base.name}: ${status.label}`}>
          <span className="base-card-status-dot" aria-hidden="true" />
          <span>{status.label}</span>
        </div>
      </div>
    </button>
    {onMenu && <button type="button" className="card-actions-button" onClick={(event) => { event.stopPropagation(); onMenu(event, base.id) }} aria-label={`Acciones para ${base.name}`} aria-haspopup="menu" title="Administrar base"><span aria-hidden="true">•••</span></button>}
    {draggable && <span className="base-drag-hint" title="Arrastra para cambiar el orden"><GripVertical size={14} /></span>}
  </article>
}

const BaseCard = memo(BaseCardView, (previous, next) => previous.base === next.base && previous.draggable === next.draggable && previous.dragging === next.dragging && previous.onDrop === next.onDrop && previous.onDragStart === next.onDragStart && previous.onDragEnd === next.onDragEnd && previous.onContextMenu === next.onContextMenu && previous.onMenu === next.onMenu && previous.storage === next.storage && previous.downloads === next.downloads)

function AppearanceSettingsPanel({ value, onChange, sidebarCollapsed, onToggleSidebar, onChooseBackground, onClearBackground }: {
  value: AppearancePreferences
  onChange: (next: AppearancePreferences) => void
  sidebarCollapsed: boolean
  onToggleSidebar: () => void
  onChooseBackground: () => void
  onClearBackground: () => void
}) {
  const set = (patch: Partial<AppearancePreferences>) => onChange({ ...value, ...patch })
  const applyTheme = (option: ThemeOption) => onChange({ ...value, preset: option.id, theme: option.mode, accent: option.accent })
  return <section className="settings-card appearance-settings-card themes-settings-card">
    <div className="settings-card-header"><Palette size={19} /><div><h3>Temas y fondos</h3><p>Elige una identidad visual y personaliza el fondo de tu biblioteca. Los cambios se guardan en este equipo.</p></div></div>
    <div className="theme-options-grid" role="group" aria-label="Seleccionar tema visual">
      {THEME_OPTIONS.map((option) => <button type="button" key={option.id} className={`theme-option-card theme-option-${option.id} ${value.preset === option.id ? 'active' : ''}`} onClick={() => applyTheme(option)} aria-pressed={value.preset === option.id}>
        <span className="theme-option-preview" aria-hidden="true"><i/><i/><i/><b/></span>
        <span className="theme-option-copy"><strong>{option.label}</strong><small>{option.description}</small></span>
        <span className="theme-option-check">{value.preset === option.id && <Check size={14}/>}</span>
      </button>)}
    </div>
    <div className="theme-background-section">
      <div className="theme-background-title"><div><strong>Fondo personalizado</strong><small>Elige una imagen de tu ordenador. Se mostrará detrás de los paneles con desenfoque Liquid Glass.</small></div><span className="theme-background-tag">JPG · PNG · WEBP</span></div>
      <div className={`theme-background-preview ${value.backgroundImage ? 'has-image' : ''}`} style={value.backgroundImage ? { backgroundImage: `linear-gradient(rgba(10,12,22,.26),rgba(10,12,22,.26)), url("${value.backgroundImage}")` } : undefined}>
        <div><strong>{value.backgroundImage ? 'Fondo personalizado activo' : 'Tu biblioteca, tu ambiente'}</strong><small>{value.backgroundImage ? 'La imagen se guarda localmente en este equipo.' : 'Selecciona una imagen para darle personalidad a la aplicación.'}</small></div>
        <div className="theme-background-actions"><button type="button" className="secondary-button" onClick={onChooseBackground}><ImagePlus size={14}/>{value.backgroundImage ? 'Cambiar fondo' : 'Elegir imagen'}</button>{value.backgroundImage && <button type="button" className="ghost-button" onClick={onClearBackground}><X size={14}/> Quitar</button>}</div>
      </div>
      <div className="theme-background-sliders">
        <label className="theme-range-control"><span><strong>Desenfoque</strong><small>{value.backgroundBlur}px</small></span><input type="range" min="0" max="30" step="1" value={value.backgroundBlur} onChange={(event) => set({ backgroundBlur: Number(event.target.value) })}/></label>
        <label className="theme-range-control"><span><strong>Oscurecimiento</strong><small>{value.backgroundDim}%</small></span><input type="range" min="0" max="80" step="1" value={value.backgroundDim} onChange={(event) => set({ backgroundDim: Number(event.target.value) })}/></label>
      </div>
    </div>
    <div className="appearance-settings-grid theme-extra-settings">
      <LayoutPicker />
      <div className="appearance-setting-block"><span className="appearance-setting-label">Color de acento</span><div className="appearance-accent-list">{(Object.keys(ACCENT_PRESETS) as Array<AppearancePreferences['accent']>).map((accent) => <button type="button" key={accent} className={`appearance-accent-swatch ${value.accent === accent ? 'active' : ''}`} style={{ '--swatch': ACCENT_PRESETS[accent].color } as CSSProperties} onClick={() => set({ accent })} title={ACCENT_PRESETS[accent].label} aria-label={`Usar acento ${ACCENT_PRESETS[accent].label}`}>{value.accent === accent && <Check size={13} />}</button>)}</div></div>
      <label className="appearance-setting-block"><span className="appearance-setting-label">Densidad</span><select value={value.density} onChange={(event) => set({ density: event.target.value as AppearancePreferences['density'] })}><option value="comfortable">Cómoda</option><option value="compact">Compacta</option></select></label>
      <label className="appearance-setting-block"><span className="appearance-setting-label">Esquinas</span><select value={value.radius} onChange={(event) => set({ radius: event.target.value as AppearancePreferences['radius'] })}><option value="small">Pequeñas</option><option value="medium">Medianas</option><option value="large">Amplias</option></select></label>
      <div className="appearance-setting-block appearance-setting-inline"><span><strong>Animaciones</strong><small>Transiciones discretas de interfaz</small></span><button type="button" role="switch" aria-checked={value.animations} className={`appearance-switch ${value.animations ? 'active' : ''}`} onClick={() => set({ animations: !value.animations })}><span /></button></div>
      <div className="appearance-setting-block appearance-setting-inline"><span><strong>Barra lateral</strong><small>{sidebarCollapsed ? 'Contraída' : 'Expandida'}</small></span><button type="button" className="secondary-button" onClick={onToggleSidebar}>{sidebarCollapsed ? 'Expandir' : 'Contraer'}</button></div>
    </div>
  </section>
}

function Gallery({ keys, name, fallbackKey, adminMode = false, onRequestRemoveImage }: { keys: string[]; name: string; fallbackKey?: string | null; adminMode?: boolean; onRequestRemoveImage?: (previewKey: string) => void }) {
  const keySignature = keys.join('|')
  const safeKeys = useMemo(() => {
    const galleryKeys = normalizeGalleryKeys(keys, fallbackKey)
    // The catalog cover is displayed once at the beginning of the detail gallery.
    // BOOTH imports reuse the same stored key for its first image, so it cannot appear twice.
    if (fallbackKey && sourceForKey(fallbackKey).kind === 'image') return [fallbackKey, ...galleryKeys]
    return galleryKeys
  }, [keySignature, fallbackKey])
  const [index, setIndex] = useState(0)
  const [lightbox, setLightbox] = useState(false)
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set())
  const [ratio, setRatio] = useState<number | null>(null)

  useEffect(() => {
    setIndex(0)
    setFailedKeys(new Set())
    setLightbox(false)
    setRatio(null)
  }, [name, safeKeys.join('|')])

  const currentIndex = safeKeys.length ? Math.min(index, safeKeys.length - 1) : -1
  const currentKey = currentIndex >= 0 ? safeKeys[currentIndex] : null
  const current = currentKey ? sourceForKey(currentKey) : null
  const currentFailed = currentKey ? failedKeys.has(currentKey) : false
  const isPortrait = ratio !== null && ratio < 0.95

  const move = (direction: -1 | 1) => {
    if (!safeKeys.length) return
    setIndex((currentValue) => (currentValue + direction + safeKeys.length) % safeKeys.length)
  }
  const markFailed = (key: string) => {
    setFailedKeys((previous) => new Set(previous).add(key))
    setRatio(null)
    const nextValid = safeKeys.findIndex((candidate, candidateIndex) => candidateIndex !== currentIndex && !failedKeys.has(candidate) && sourceForKey(candidate).kind === 'image')
    if (nextValid >= 0) setIndex(nextValid)
    else setLightbox(false)
  }

  useEffect(() => {
    if (!lightbox || safeKeys.length < 2) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(false)
      if (event.key === 'ArrowRight') move(1)
      if (event.key === 'ArrowLeft') move(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, safeKeys.length, index, failedKeys])

  const hasImageReferences = safeKeys.some((key) => sourceForKey(key).kind === 'image')
  return <div className="gallery">
    <div className={`gallery-main ${current?.kind === 'image' && !currentFailed ? 'has-image' : ''} ${isPortrait ? 'portrait' : ''}`} style={current?.kind === 'gradient' ? { background: current.value } : undefined}>
      {current?.kind === 'image' && !currentFailed ? <img
        src={current.value}
        alt={name}
        className="gallery-main-image"
        decoding="async"
        onLoad={(event) => {
          const image = event.currentTarget
          if (image.naturalWidth > 0 && image.naturalHeight > 0) setRatio(image.naturalWidth / image.naturalHeight)
        }}
        onError={() => currentKey && markFailed(currentKey)}
      /> : <div className="gallery-empty">
        <Image size={54} />
        <span>{current?.kind === 'gradient' ? 'Vista previa ilustrativa' : hasImageReferences ? 'No se pudo cargar esta imagen' : 'Sin imágenes disponibles'}</span>
        <small>{current?.kind === 'gradient' ? 'Agrega una imagen real para personalizar esta presentación.' : hasImageReferences ? 'La imagen no se pudo leer. Selecciona otra miniatura o vuelve a importarla.' : 'Este elemento todavía no tiene imágenes guardadas.'}</small>
      </div>}
      {safeKeys.length > 1 && <>
        <button className="gallery-nav prev" aria-label="Imagen anterior" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
        <button className="gallery-nav next" aria-label="Imagen siguiente" onClick={() => move(1)}><ChevronRight size={20} /></button>
      </>}
      {current?.kind === 'image' && !currentFailed && <button className="gallery-zoom-hint" onClick={() => setLightbox(true)}>Click para ampliar</button>}
      {safeKeys.length > 1 && <div className="gallery-counter">{currentIndex + 1} / {safeKeys.length}</div>}
    </div>
    {safeKeys.length > 0 && <div className="gallery-thumbs">
      {safeKeys.map((key, i) => {
        const preview = sourceForKey(key)
        const failed = failedKeys.has(key)
        return <div key={key} className="gallery-thumb-wrap">
          <button className={`gallery-thumb ${i === currentIndex ? 'active' : ''} ${failed ? 'failed' : ''}`} onClick={() => { setIndex(i); setRatio(null) }} style={preview.kind === 'gradient' ? { background: preview.value } : undefined} aria-label={`Ver imagen ${i + 1}`}>
            {preview.kind === 'image' && !failed ? <img src={preview.value} alt="" loading="lazy" decoding="async" onError={() => setFailedKeys((previous) => new Set(previous).add(key))} /> : <Image size={16} />}
          </button>
          {adminMode && onRequestRemoveImage && preview.kind === 'image' && <button type="button" className="gallery-thumb-remove" title="Quitar esta imagen" aria-label={`Quitar imagen ${i + 1}`} onClick={(event) => { event.stopPropagation(); onRequestRemoveImage(key) }}><X size={11} /></button>}
        </div>
      })}
    </div>}
    {lightbox && current?.kind === 'image' && !currentFailed && <div className="lightbox" onClick={() => setLightbox(false)}>
      <button className="lightbox-close" onClick={() => setLightbox(false)} aria-label="Cerrar"><X size={18} /></button>
      <button className="gallery-nav prev" aria-label="Imagen anterior" onClick={(event) => { event.stopPropagation(); move(-1) }}><ChevronLeft size={24} /></button>
      <img src={current.value} alt={name} onClick={(event) => event.stopPropagation()} onError={() => currentKey && markFailed(currentKey)} />
      <button className="gallery-nav next" aria-label="Imagen siguiente" onClick={(event) => { event.stopPropagation(); move(1) }}><ChevronRight size={24} /></button>
    </div>}
  </div>
}


function requirementKindLabel(kind: RequirementKind): string {
  return ({ shader: 'Shader', 'avatar-tool': 'Herramienta de avatar', sdk: 'SDK', framework: 'Framework', unity: 'Unity', plugin: 'Plugin', feature: 'Característica utilizada', other: 'Otro' })[kind]
}

function requirementRelationLabel(requirement: DetectedRequirement): string {
  const relation = requirement.relation ?? (requirement.required === true ? 'required' : requirement.required === false ? 'recommended' : 'mentioned')
  return ({ required: 'Obligatorio', recommended: 'Opcional / recomendado', 'tested-on': 'Entorno probado', feature: 'Tecnología utilizada · no es una dependencia separada', mentioned: 'Mención detectada; confirmar' })[relation]
}

function requirementAvailabilityLabel(requirement: AssetRequirement): string {
  if (requirement.relation === 'feature' || requirement.kind === 'feature') return 'Componente utilizado por el asset; no requiere instalarse por separado'
  if (requirement.relation === 'tested-on') return 'Versión de Unity indicada por el creador; no implica que sea la única compatible'
  return ({
    'available-local': 'Disponible localmente',
    'in-library': 'Registrado en la biblioteca, sin archivo local',
    missing: 'No está registrado en la biblioteca',
    external: 'Verificar en el entorno Unity'
  })[requirement.availability]
}

function requirementStatusTone(requirement: AssetRequirement): string {
  if (requirement.relation === 'feature' || requirement.kind === 'feature' || requirement.relation === 'tested-on') return 'catalog'
  return requirement.availability === 'available-local'
    ? 'ready'
    : requirement.availability === 'in-library'
      ? 'catalog'
      : 'missing'
}

function requirementRelationShort(requirement: AssetRequirement): string {
  const relation = requirement.relation ?? (requirement.required === true ? 'required' : requirement.required === false ? 'recommended' : 'mentioned')
  return relation === 'required' ? 'Obligatorio' : relation === 'recommended' ? 'Recomendado' : relation === 'tested-on' ? 'Probado' : relation === 'feature' ? 'Tecnología' : 'Confirmar'
}

function RequirementsSection({ requirements, onOpenAsset, heading = 'REQUISITOS', showEmpty = false, compact = false }: { requirements: AssetRequirement[]; onOpenAsset?: (id: number) => void; heading?: string; showEmpty?: boolean; compact?: boolean }) {
  if (!requirements.length && !showEmpty) return null
  const groups: Array<{ key: RequirementKind; label: string }> = [
    { key: 'shader', label: 'Shaders' }, { key: 'avatar-tool', label: 'Herramientas' }, { key: 'sdk', label: 'SDK' },
    { key: 'framework', label: 'Frameworks' }, { key: 'unity', label: 'Unity' }, { key: 'plugin', label: 'Plugins' },
    { key: 'feature', label: 'Tecnologías' }, { key: 'other', label: 'Otros' }
  ]
  return <section className={`product-block requirement-categories-block ${compact ? 'requirements-compact' : ''}`}>
    <div className="block-label">{heading}<span className="requirements-total">{requirements.length}</span></div>
    {!requirements.length ? <div className="requirements-empty-state"><CheckCircle2 size={15}/><span>No se han registrado requisitos para este recurso.</span></div> : <div className="requirement-category-grid">
      {groups.map((group) => {
        const items = requirements.filter((item) => item.kind === group.key)
        if (!items.length) return null
        return <div className="requirement-category" key={group.key}>
          <span>{group.label}</span>
          <div>{items.map((item) => {
            const label = item.version ? `${item.name} ${item.version}` : item.name
            const title = `${requirementRelationLabel(item)} · ${requirementAvailabilityLabel(item)}${item.evidence ? ` · ${item.evidence}` : ''}`
            const content = <><span className="requirement-chip-name">{label}</span><small className={`requirement-chip-state ${requirementStatusTone(item)}`}>{requirementRelationShort(item)}</small>{item.matchedAssetId && <ChevronRight size={11}/>}</>
            return item.matchedAssetId && onOpenAsset
              ? <button key={item.key} type="button" className={`requirement-chip ${item.required === true ? 'required' : ''}`} title={title} onClick={() => onOpenAsset(item.matchedAssetId!)}>{content}</button>
              : <span key={item.key} className={`requirement-chip ${item.required === true ? 'required' : ''}`} title={title}>{content}</span>
          })}</div>
        </div>
      })}
    </div>}
  </section>
}

function AssetDetailPage({ asset, storage, downloads, busy, adminMode, onBack, backLabel, breadcrumbLabel, onToggleFavorite, onEdit, onEditCover, onDelete, onAddGalleryImage, onChooseCover, onStartDownload, onImportFile, onOpenExternal, onOpenBase, onOpenAsset, onFilterCreator, onRevealFile, onOpenDestination, onRequestRemoveImage }: {
  asset: Asset; storage: StorageStatus | null; downloads: DownloadRecord[]; busy: string | null; adminMode: boolean; onBack: () => void; backLabel: string; breadcrumbLabel: string; onToggleFavorite: () => void; onEdit: () => void; onEditCover: () => void; onDelete: () => void;
  onAddGalleryImage: () => void; onChooseCover: () => void; onStartDownload: () => void; onImportFile: () => void; onOpenExternal: (url:string)=>void; onOpenBase: (id:number)=>void; onOpenAsset: (id:number)=>void; onFilterCreator: (name:string)=>void; onRevealFile: (fileId:number)=>void; onOpenDestination: (destination:string)=>void; onRequestRemoveImage: (previewKey:string)=>void;
}) {
  const rawState = availability(asset, storage, downloads)
  const state = installationState(rawState.label, rawState.tone)
  const latestInstallation = downloads.find((item) => item.assetId === asset.id && item.status === 'completed')
  const installationMissing = latestInstallation?.localAvailable === false
  const localFiles = asset.files.filter((file) => file.status === 'available')
  const localFile = installationMissing ? undefined : localFiles[0] ?? asset.files[0]
  const busyDownload = busy === `download:${asset.id}`
  const canDownload = Boolean(asset.downloadUrl) && storage?.connected !== false
  const action = state.key === 'installed' && latestInstallation?.destination
    ? { label: 'Abrir carpeta', icon: <FolderOpen size={16} />, action: () => onOpenDestination(latestInstallation.destination!), disabled: false }
    : state.key === 'installed' && localFile?.status === 'available'
      ? { label: 'Abrir ubicación', icon: <FolderOpen size={16} />, action: () => onRevealFile(localFile.id), disabled: false }
      : state.key === 'downloading' || busyDownload
        ? { label: state.progress ? `Descargando ${state.progress}%` : 'Descargando', icon: <ArrowDownToLine size={16} />, action: () => {}, disabled: true }
        : state.key === 'queued'
          ? { label: 'En cola', icon: <ArrowDownToLine size={16} />, action: () => {}, disabled: true }
          : state.key === 'drive-offline'
            ? { label: 'Unidad desconectada', icon: <HardDrive size={16} />, action: () => {}, disabled: true }
            : state.key === 'missing'
              ? canDownload
                ? { label: 'Volver a descargar', icon: <RefreshCw size={16} />, action: onStartDownload, disabled: false }
                : asset.sourceUrl
                  ? { label: 'Abrir publicación original', icon: <ExternalLink size={16} />, action: () => onOpenExternal(asset.sourceUrl!), disabled: false }
                  : { label: 'Enlace de descarga no disponible', icon: <Download size={16} />, action: () => {}, disabled: true }
              : state.key === 'error'
                ? canDownload
                  ? { label: 'Reintentar descarga', icon: <RefreshCw size={16} />, action: onStartDownload, disabled: false }
                  : asset.sourceUrl
                    ? { label: 'Abrir publicación original', icon: <ExternalLink size={16} />, action: () => onOpenExternal(asset.sourceUrl!), disabled: false }
                    : { label: 'Enlace de descarga no disponible', icon: <Download size={16} />, action: () => {}, disabled: true }
                : asset.downloadUrl
                  ? { label: 'Descargar', icon: <Download size={16} />, action: onStartDownload, disabled: !canDownload }
                  : asset.sourceUrl
                    ? { label: 'Abrir publicación', icon: <ExternalLink size={16} />, action: () => onOpenExternal(asset.sourceUrl!), disabled: false }
                    : { label: 'Sin origen de descarga', icon: <Download size={16} />, action: () => {}, disabled: true }
  const totalBytes = asset.files.reduce((sum, file) => sum + (file.sizeBytes || 0), 0)
  const previewFiles = asset.files.slice(0, 12)

  return <div className="detail-page resource-detail-editorial asset-detail-editorial">
    <div className="detail-page-top resource-detail-top">
      <button className="detail-back-link" onClick={onBack}><ArrowLeft size={15} /><span>{backLabel}</span></button>
      <div className="breadcrumbs"><span>{breadcrumbLabel}</span><span>/</span><span>{categoryDisplayName(asset.category)}</span><span>/</span><strong>{asset.name}</strong></div>
      <button type="button" className={`resource-favorite-button ${asset.isFavorite ? 'active' : ''}`} onClick={onToggleFavorite}><Heart size={14} fill={asset.isFavorite ? 'currentColor' : 'none'}/>{asset.isFavorite ? 'En favoritos' : 'Añadir favoritos'}</button>
    </div>

    <section className="resource-detail-hero-grid">
      <div className="resource-gallery-panel glass-panel">
        <Gallery keys={asset.galleryKeys ?? []} name={asset.name} fallbackKey={asset.previewKey} adminMode={adminMode} onRequestRemoveImage={onRequestRemoveImage} />
      </div>
      <aside className="resource-summary-panel glass-panel">
        <div className="resource-summary-kickers"><span className="category-pill">{categoryDisplayName(asset.category)}</span><InstallationPill state={state}/></div>
        <div className="resource-summary-heading"><h1>{asset.name}</h1><p className="resource-summary-creator"><span className="creator-avatar">{shortLabel(asset.creator || '?')}</span><span><small>Creado por</small><button className="creator-link" onClick={() => asset.creator && onFilterCreator(asset.creator)} disabled={!asset.creator}>{asset.creator || 'Creador no especificado'}</button></span></p></div>
        <div className="resource-stat-grid">
          <div><span>Formato</span><strong>{asset.format || 'Sin especificar'}</strong></div>
          <div><span>Compatibilidad</span><strong>{asset.bases.length ? `${asset.bases.length} base(s)` : 'No indicada'}</strong></div>
          <div><span>Requisitos</span><strong>{asset.requirements.length}</strong></div>
          <div><span>Tamaño vinculado</span><strong>{totalBytes ? formatBytes(totalBytes) : '—'}</strong></div>
        </div>
        <div className="resource-summary-requirements"><RequirementsSection requirements={asset.requirements ?? []} onOpenAsset={onOpenAsset} heading="REQUISITOS DEL ASSET" showEmpty compact/></div>
        <div className="resource-summary-action">
          <div className="resource-state-caption"><span className={`resource-state-dot ${state.key === 'installed' ? 'installed' : state.key === 'error' || state.key === 'missing' ? 'warning' : ''}`}/><span>{state.label}</span></div>
          <button className="primary-button big resource-primary-action" disabled={!!action.disabled} onClick={action.action}>{action.icon}{action.label}</button>
          {latestInstallation?.destination && state.key === 'installed' && <small className="resource-installed-path" title={latestInstallation.destination}><FolderOpen size={12}/>{latestInstallation.destination}</small>}
        </div>
      </aside>
    </section>

    <section className="resource-detail-lower-grid">
      <div className="resource-detail-main-column">
        <section className="resource-info-panel glass-panel">
          <div className="resource-panel-heading"><div><span>DETALLES DEL RECURSO</span><h2>Acerca de este asset</h2></div><span className="resource-panel-count">{categoryDisplayName(asset.category)}</span></div>
          <p className="resource-long-description">{asset.description || 'No se ha proporcionado una descripción para este asset.'}</p>
          <div className="resource-subsection">
            <div className="resource-subsection-heading"><h3>Compatibilidad</h3><span>{asset.bases.length} base(s)</span></div>
            {asset.bases.length ? <div className="resource-compatible-list">{asset.bases.map((base) => <button type="button" className="resource-compatible-chip" key={base.id} onClick={() => onOpenBase(base.id)}><span className="resource-compatible-dot" style={{background:base.color}}/>{base.name}<ChevronRight size={13}/></button>)}</div> : <p className="resource-muted-copy">No se han indicado bases compatibles.</p>}
          </div>
          <div className="resource-subsection">
            <div className="resource-subsection-heading"><h3>Publicación original</h3></div>
            {asset.sourceUrl ? <button className="resource-origin-link" onClick={() => onOpenExternal(asset.sourceUrl!)}><ExternalLink size={14}/><span>Abrir página del creador</span><ExternalLink size={12}/></button> : <p className="resource-muted-copy">No hay una publicación original configurada.</p>}
            {adminMode && asset.downloadUrl && <button className="resource-origin-link" onClick={() => onOpenExternal(asset.downloadUrl!)}><Download size={14}/><span>Ver enlace de descarga configurado</span><ExternalLink size={12}/></button>}
          </div>
        </section>
      </div>
      <aside className="resource-detail-side-column">
        <section className="resource-info-panel glass-panel">
          <div className="resource-panel-heading"><div><span>ARCHIVOS DEL RECURSO</span><h2>Archivos vinculados</h2></div><span className="resource-panel-count">{asset.files.length}</span></div>
          {previewFiles.length ? <div className="resource-file-list">{previewFiles.map((file) => <article className="resource-file-item" key={file.id}><div className="resource-file-icon"><FileArchive size={17}/></div><div className="resource-file-copy"><strong title={file.fileName}>{file.fileName}</strong><small>{file.extension || 'Archivo'} · {formatBytes(file.sizeBytes)} · {file.status === 'available' ? 'Disponible' : file.status === 'missing' ? 'No encontrado' : file.status === 'drive-offline' ? 'Unidad desconectada' : file.status}</small></div><button type="button" className="resource-file-open" title="Mostrar archivo" disabled={file.status !== 'available'} onClick={() => onRevealFile(file.id)}><FolderOpen size={14}/></button></article>)}</div> : <div className="resource-empty-files"><FileArchive size={22}/><strong>No hay archivos locales vinculados</strong><span>El recurso puede descargarse cuando tenga un enlace disponible.</span></div>}
          {asset.files.length > previewFiles.length && <p className="resource-muted-copy">Se muestran {previewFiles.length} de {asset.files.length} archivos.</p>}
        </section>
        <section className="resource-info-panel glass-panel resource-management-panel">
          <div className="resource-panel-heading"><div><span>GESTIÓN</span><h2>Acciones del recurso</h2></div></div>
          {adminMode ? <div className="resource-admin-action-grid"><button className="secondary-button" onClick={onAddGalleryImage}><ImagePlus size={14}/>Añadir imagen</button><button className="secondary-button" onClick={onChooseCover}><Image size={14}/>Cambiar portada</button><button className="secondary-button" onClick={onEditCover}><Image size={14}/>Ajustar portada</button><button className="secondary-button" onClick={onImportFile} disabled={!storage?.connected}><FolderOpen size={14}/>Importar archivo</button><button className="ghost-button" onClick={onEdit}>Editar asset</button><button className="ghost-button danger" onClick={onDelete}><Trash2 size={14}/>Eliminar</button></div> : <p className="resource-muted-copy">Las opciones de administración están ocultas en modo usuario.</p>}
        </section>
      </aside>
    </section>
  </div>
}

function BaseDetailPage({ base, assets, storage, downloads, busy, adminMode, onBack, backLabel, breadcrumbLabel, onEdit, onEditCover, onAddGalleryImage, onChooseCover, onOpenExternal, onOpenAsset, onExploreAssets, onStartDownload, onImportFile, onRevealFile, onOpenDestination, onRequestRemoveImage }: {
  base: AvatarBase; assets: Asset[]; storage: StorageStatus | null; downloads: DownloadRecord[]; busy: string | null; adminMode: boolean; onBack: () => void; backLabel: string; breadcrumbLabel: string; onEdit: () => void; onEditCover: () => void; onAddGalleryImage: () => void; onChooseCover: () => void; onOpenExternal: (url:string)=>void; onOpenAsset: (id:number)=>void; onExploreAssets: () => void;
  onStartDownload: () => void; onImportFile: () => void; onRevealFile: (fileId:number)=>void; onOpenDestination: (destination:string)=>void; onRequestRemoveImage: (previewKey:string)=>void;
}) {
  const avatarAssetScope = useMemo(() => getAvatarAssetScope(assets, base), [assets, base])
  const compatible = avatarAssetScope.compatibleAssets
  const requiredAssetCount = avatarAssetScope.requiredAssets.length
  const rawState = baseAvailability(base, storage, downloads)
  const state = installationState(rawState.label, rawState.tone)
  const latestInstallation = downloads.find((item) => item.baseId === base.id && item.status === 'completed')
  const installationMissing = latestInstallation?.localAvailable === false
  const localFiles = base.files.filter((file) => file.status === 'available')
  const localFile = installationMissing ? undefined : localFiles[0] ?? base.files[0]
  const busyDownload = busy === `base-download:${base.id}`
  const canDownload = Boolean(base.downloadUrl) && storage?.connected !== false
  const action = state.key === 'installed' && latestInstallation?.destination
    ? { label: 'Abrir carpeta', icon: <FolderOpen size={17} />, onClick: () => onOpenDestination(latestInstallation.destination!), disabled: false }
    : state.key === 'installed' && localFile?.status === 'available'
      ? { label: 'Abrir ubicación', icon: <FolderOpen size={17} />, onClick: () => onRevealFile(localFile.id), disabled: false }
      : state.key === 'downloading' || busyDownload
        ? { label: state.progress ? `Descargando ${state.progress}%` : 'Descargando', icon: <ArrowDownToLine size={17} />, onClick: () => {}, disabled: true }
        : state.key === 'queued'
          ? { label: 'En cola', icon: <ArrowDownToLine size={17} />, onClick: () => {}, disabled: true }
          : state.key === 'drive-offline'
            ? { label: 'Unidad desconectada', icon: <HardDrive size={17} />, onClick: () => {}, disabled: true }
            : state.key === 'missing'
              ? canDownload
                ? { label: 'Volver a descargar', icon: <RefreshCw size={17} />, onClick: onStartDownload, disabled: false }
                : base.sourceUrl
                  ? { label: 'Abrir publicación original', icon: <ExternalLink size={17} />, onClick: () => onOpenExternal(base.sourceUrl!), disabled: false }
                  : { label: 'Enlace de descarga no disponible', icon: <Download size={17} />, onClick: () => {}, disabled: true }
              : state.key === 'error'
                ? canDownload
                  ? { label: 'Reintentar descarga', icon: <RefreshCw size={17} />, onClick: onStartDownload, disabled: false }
                  : base.sourceUrl
                    ? { label: 'Abrir publicación original', icon: <ExternalLink size={17} />, onClick: () => onOpenExternal(base.sourceUrl!), disabled: false }
                    : { label: 'Enlace de descarga no disponible', icon: <Download size={17} />, onClick: () => {}, disabled: true }
                : base.downloadUrl
                  ? { label: 'Descargar', icon: <Download size={17} />, onClick: onStartDownload, disabled: !canDownload }
                  : base.sourceUrl
                    ? { label: 'Abrir publicación', icon: <ExternalLink size={17} />, onClick: () => onOpenExternal(base.sourceUrl!), disabled: false }
                    : { label: 'Descarga no configurada', icon: <Download size={17} />, onClick: () => {}, disabled: true }
  const totalBytes = base.files.reduce((sum, file) => sum + (file.sizeBytes || 0), 0)
  const previewFiles = base.files.slice(0, 12)

  return <div className="detail-page resource-detail-editorial base-detail-editorial">
    <div className="detail-page-top resource-detail-top">
      <button className="detail-back-link" onClick={onBack}><ArrowLeft size={15}/><span>{backLabel}</span></button>
      <div className="breadcrumbs"><span>{breadcrumbLabel}</span><span>/</span><strong>{base.name}</strong></div>
      <span className="resource-detail-context">MODELO / BASE</span>
    </div>

    <section className="resource-detail-hero-grid">
      <div className="resource-gallery-panel glass-panel">
        <Gallery keys={base.galleryKeys ?? []} name={base.name} fallbackKey={base.previewKey} adminMode={adminMode} onRequestRemoveImage={onRequestRemoveImage}/>
      </div>
      <aside className="resource-summary-panel glass-panel">
        <div className="resource-summary-kickers"><span className="resource-short-chip">{base.shortName}</span><InstallationPill state={state}/></div>
        <div className="resource-summary-heading"><h1>{base.name}</h1><p className="resource-summary-creator"><span className="creator-avatar atlas-creator-avatar"><img src={appIcon} alt="" draggable={false}/></span><span><small>Creado por</small><strong>{base.creator || 'Creador no especificado'}</strong></span></p></div>
        <div className="resource-stat-grid">
          <div><span>Formato</span><strong>{base.format || 'Sin especificar'}</strong></div>
          <div><span>Assets compatibles</span><strong>{compatible.length}</strong></div>
          <div><span>Requisitos</span><strong>{base.requirements.length}</strong></div>
          <div><span>Tamaño total</span><strong>{totalBytes ? formatBytes(totalBytes) : '—'}</strong></div>
        </div>
        <div className="resource-summary-requirements"><RequirementsSection requirements={base.requirements ?? []} onOpenAsset={onOpenAsset} heading="REQUISITOS DE LA BASE" showEmpty compact/></div>
        <div className="resource-summary-action">
          <div className="resource-state-caption"><span className={`resource-state-dot ${state.key === 'installed' ? 'installed' : state.key === 'error' || state.key === 'missing' ? 'warning' : ''}`}/><span>{state.label}</span><small>{base.files.length} archivo(s) vinculado(s)</small></div>
          <button className="primary-button big resource-primary-action" disabled={!!action.disabled} onClick={action.onClick}>{action.icon}{action.label}</button>
          {latestInstallation?.destination && state.key === 'installed' && <small className="resource-installed-path" title={latestInstallation.destination}><FolderOpen size={12}/>{latestInstallation.destination}</small>}
        </div>
      </aside>
    </section>

    <section className="resource-detail-lower-grid">
      <div className="resource-detail-main-column">
        <section className="resource-info-panel glass-panel">
          <div className="resource-panel-heading"><div><span>DETALLES DEL MODELO</span><h2>Acerca de esta base</h2></div><span className="resource-panel-count">{base.shortName}</span></div>
          <p className="resource-long-description">{base.description || `Base de avatar para VRChat. Consulta los archivos y recursos compatibles con ${base.name} en esta biblioteca.`}</p>
          <div className="resource-subsection">
            <div className="resource-subsection-heading"><h3>Publicación original</h3></div>
            {base.sourceUrl ? <button className="resource-origin-link" onClick={() => onOpenExternal(base.sourceUrl!)}><ExternalLink size={14}/><span>Abrir publicación del creador</span><ExternalLink size={12}/></button> : <p className="resource-muted-copy">No hay publicación original configurada.</p>}
          </div>
          <div className="resource-subsection base-compatible-section">
            <div className="resource-subsection-heading base-compatible-heading"><div><h3>Assets compatibles</h3><span>{compatible.length} complemento(s)</span></div><button type="button" className="base-explore-assets-button" onClick={onExploreAssets}><LayoutGrid size={14}/> Explorar assets <ChevronRight size={13}/></button></div>
            {requiredAssetCount > 0 && <p className="base-requirements-separation-note">{requiredAssetCount} recurso(s) identificado(s) como dependencias obligatorias se mantienen separados de los complementos.</p>}
            {compatible.length ? <div className="resource-compatible-assets">{compatible.slice(0,8).map((asset) => { const preview = sourceForKey(asset.previewKey); return <button key={asset.id} type="button" className="resource-compatible-asset" onClick={() => onOpenAsset(asset.id)}><span className="resource-compatible-asset-image" style={preview.kind === 'gradient' ? {background:preview.value} : undefined}>{preview.kind === 'image' ? <img src={preview.value} alt="" loading="lazy"/> : <Package size={18}/>}</span><span><strong>{asset.name}</strong><small>{categoryDisplayName(asset.category)} · {asset.creator || 'Sin creador'}</small></span><ChevronRight size={14}/></button>})}</div> : <p className="resource-muted-copy">Todavía no hay complementos vinculados a esta base. Puedes explorar la biblioteca filtrada para añadirlos.</p>}
            {compatible.length > 8 && <small className="base-compatible-more">Se muestran 8 de {compatible.length}. Abre la biblioteca para verlos todos.</small>}
          </div>
        </section>
      </div>
      <aside className="resource-detail-side-column">
        <section className="resource-info-panel glass-panel">
          <div className="resource-panel-heading"><div><span>ARCHIVOS DEL MODELO</span><h2>Archivos vinculados</h2></div><span className="resource-panel-count">{base.files.length}</span></div>
          {previewFiles.length ? <div className="resource-file-list">{previewFiles.map((file) => <article className="resource-file-item" key={file.id}><div className="resource-file-icon"><FileArchive size={17}/></div><div className="resource-file-copy"><strong title={file.fileName}>{file.fileName}</strong><small>{file.extension || 'Archivo'} · {formatBytes(file.sizeBytes)} · {file.status === 'available' ? 'Disponible' : file.status === 'missing' ? 'No encontrado' : file.status === 'drive-offline' ? 'Unidad desconectada' : file.status}</small></div><button type="button" className="resource-file-open" title="Mostrar archivo" disabled={file.status !== 'available'} onClick={() => onRevealFile(file.id)}><FolderOpen size={14}/></button></article>)}</div> : <div className="resource-empty-files"><FileArchive size={22}/><strong>No hay archivos vinculados</strong><span>El modelo puede descargarse cuando tenga un enlace configurado.</span></div>}
          {adminMode && <button className="secondary-button resource-import-file" onClick={onImportFile} disabled={!storage?.connected}><FolderOpen size={14}/> Importar archivo local</button>}
        </section>
        {adminMode && <section className="resource-info-panel glass-panel resource-management-panel"><div className="resource-panel-heading"><div><span>GESTIÓN</span><h2>Acciones de la base</h2></div></div><div className="resource-admin-action-grid"><button className="secondary-button" onClick={onAddGalleryImage}><ImagePlus size={14}/>Añadir imagen</button><button className="secondary-button" onClick={onChooseCover}><Image size={14}/>Cambiar portada</button><button className="secondary-button" onClick={onEditCover}><Image size={14}/>Ajustar portada</button><button className="ghost-button" onClick={onEdit}>Editar base</button></div></section>}
      </aside>
    </section>
  </div>
}

function ImportMethodModal({ onClose, onManual, onWeb, onUnityPackage }: { onClose: () => void; onManual: () => void; onWeb: () => void; onUnityPackage: () => void }) {
  const { dialogRef, requestClose } = useModalA11y<HTMLDivElement>(onClose)
  return <div className="modal-backdrop import-method-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card import-method-modal" role="dialog" aria-modal="true" aria-labelledby="import-method-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-header"><div><div className="eyebrow">MÉTODO</div><h2 id="import-method-title">¿Cómo quieres importar?</h2><p>Elige cómo deseas registrar el asset. Ambos métodos utilizan la misma biblioteca.</p></div></div>
      <div className="import-method-grid unity-import-method-grid">
        <button type="button" className="import-method-card" onClick={onManual}><span className="import-method-icon"><FileArchive size={24} /></span><strong>Manual</strong><small>Completa nombre, descripción, creador, categoría y compatibilidad por tu cuenta.</small><span className="import-method-action">Abrir formulario <ChevronRight size={14} /></span></button>
        <button type="button" className="import-method-card web" onClick={onWeb}><span className="import-method-icon"><Sparkles size={24} /></span><strong>Por WEB</strong><small>Lee una publicación pública, extrae sus datos y analiza el contenido con Gemini AI.</small><span className="import-method-action">Analizar una página <ChevronRight size={14} /></span></button>
        <button type="button" className="import-method-card unitypackage" onClick={onUnityPackage}><span className="import-method-icon"><Package size={24} /></span><strong>UnityPackage inteligente</strong><small>Inspecciona un .unitypackage, identifica recursos, bases compatibles y dependencias antes de registrarlos.</small><span className="import-method-action">Analizar paquete <ChevronRight size={14} /></span></button>
      </div>
    </div>
  </div>
}

type UnityPackageDraft = UnityPackageSaveCandidate

function normalizeUnityName(value: string): string {
  return value.toLocaleLowerCase('es').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '')
}

function getSuggestedBaseCandidateIds(candidate: UnityPackageCandidate, packageCandidates: UnityPackageDraft[]): string[] {
  const suggestions = candidate.compatibleBaseNames.map(normalizeUnityName).filter(Boolean)
  return packageCandidates.filter((item) => item.entityType === 'base' && suggestions.some((suggestion) => {
    const baseName = normalizeUnityName(item.name)
    return baseName === suggestion || baseName.includes(suggestion) || suggestion.includes(baseName)
  })).map((item) => item.id)
}

function getSuggestedBaseIds(candidate: UnityPackageCandidate, bases: AvatarBase[]): number[] {
  const suggestions = candidate.compatibleBaseNames.map(normalizeUnityName).filter(Boolean)
  return bases.filter((base) => {
    const baseName = normalizeUnityName(base.name)
    return suggestions.some((suggestion) => baseName === suggestion || baseName.includes(suggestion) || suggestion.includes(baseName))
  }).map((base) => base.id)
}

function UnityPackageImportModal({ bases, geminiConfigured, onClose, onSaved }: {
  bases: AvatarBase[]
  geminiConfigured: boolean
  onClose: () => void
  onSaved: (result: UnityPackageSaveResult) => void
}) {
  const [preview, setPreview] = useState<UnityPackagePreview | null>(null)
  const { dialogRef, requestClose } = useModalA11y<HTMLDivElement>(() => { if (preview?.token) void window.library.discardUnityPackage(preview.token).catch(() => undefined); onClose() })
  const [candidates, setCandidates] = useState<UnityPackageDraft[]>([])
  const [analysis, setAnalysis] = useState<UnityPackageAnalysis | null>(null)
  const [busy, setBusy] = useState<'preview' | 'analyze' | 'save' | null>(null)
  const [error, setError] = useState('')
  const [showPaths, setShowPaths] = useState(false)

  const createDraft = (candidate: UnityPackageCandidate, packageCandidates: UnityPackageCandidate[] = []): UnityPackageDraft => ({
    ...candidate,
    baseIds: getSuggestedBaseIds(candidate, bases),
    baseCandidateIds: getSuggestedBaseCandidateIds(candidate, packageCandidates as UnityPackageDraft[]),
    include: true
  })

  const selectPackage = async () => {
    setBusy('preview'); setError(''); setAnalysis(null)
    const previousToken = preview?.token
    if (previousToken) void window.library.discardUnityPackage(previousToken).catch(() => undefined)
    setPreview(null); setCandidates([])
    try {
      const result = await window.library.previewUnityPackage()
      if (!result) return
      setPreview(result)
      setCandidates([createDraft(result.suggestedCandidate)])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo inspeccionar el UnityPackage.')
    } finally { setBusy(null) }
  }

  const analyze = async () => {
    if (!preview) return
    setBusy('analyze'); setError('')
    try {
      const result = await window.library.analyzeUnityPackage(preview.token)
      setAnalysis(result)
      setCandidates(result.candidates.map((candidate) => createDraft(candidate, result.candidates)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Gemini no pudo analizar el paquete.')
    } finally { setBusy(null) }
  }

  const updateCandidate = (id: string, patch: Partial<UnityPackageDraft>) => {
    setCandidates((current) => {
      const target = current.find((candidate) => candidate.id === id)
      const updated = current.map((candidate) => candidate.id === id ? { ...candidate, ...patch } : candidate)
      if (target?.entityType === 'base' && patch.include === false) {
        return updated.map((candidate) => candidate.entityType === 'asset' ? { ...candidate, baseCandidateIds: candidate.baseCandidateIds.filter((baseId) => baseId !== id) } : candidate)
      }
      return updated
    })
  }

  const addManualCandidate = () => {
    const id = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setCandidates((current) => [...current, {
      id, entityType: 'asset', name: 'Nuevo recurso', creator: '', description: '', category: 'Otros',
      compatibleBaseNames: [], requirements: [], evidence: ['Añadido manualmente durante la revisión.'], confidence: 'low', baseIds: [], baseCandidateIds: [], include: true
    }])
  }

  const save = async () => {
    if (!preview) return
    const selected = candidates.filter((candidate) => candidate.include)
    if (!selected.length) { setError('Selecciona al menos un recurso para guardar.'); return }
    const includedBaseCandidates = new Set(selected.filter((candidate) => candidate.entityType === 'base').map((candidate) => candidate.id))
    const missingBase = selected.find((candidate) => candidate.entityType === 'asset' && candidate.baseIds.length === 0 && candidate.baseCandidateIds.length === 0)
    const staleBase = selected.find((candidate) => candidate.entityType === 'asset' && candidate.baseCandidateIds.some((id) => !includedBaseCandidates.has(id)))
    if (missingBase) { setError(`Selecciona una o más bases compatibles para «${missingBase.name}».`); return }
    if (staleBase) { setError(`La base incluida para «${staleBase.name}» está excluida. Inclúyela o selecciona otra base.`); return }
    setBusy('save'); setError('')
    try {
      const result = await window.library.saveUnityPackage({ token: preview.token, candidates: selected })
      onSaved(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron guardar los recursos del paquete.')
    } finally { setBusy(null) }
  }

  const close = () => {
    if (preview?.token) void window.library.discardUnityPackage(preview.token).catch(() => undefined)
    onClose()
  }

  return <div className="modal-backdrop booth-import-backdrop unitypackage-import-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card booth-import-modal unitypackage-import-modal" role="dialog" aria-modal="true" aria-labelledby="unitypackage-import-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-header unitypackage-import-header">
        <div><div className="eyebrow">IMPORTACIÓN INTELIGENTE · UNITY</div><h2 id="unitypackage-import-title">Analizar UnityPackage</h2><p>Inspecciona el contenido del paquete, propone recursos y relaciona una misma prenda con varias bases cuando exista evidencia.</p></div>
        <button className="icon-button" type="button" onClick={requestClose} aria-label="Cerrar"><X size={17}/></button>
      </div>

      {!preview ? <div className="unitypackage-dropzone">
        <div className="unitypackage-drop-icon"><FileArchive size={30}/></div>
        <strong>Selecciona un archivo .unitypackage</strong>
        <span>Se analizarán rutas, nombres, metadatos y documentación. El contenido no se ejecuta ni se importa automáticamente en Unity.</span>
        <button type="button" className="primary-button" onClick={() => void selectPackage()} disabled={busy !== null}>{busy === 'preview' ? <><LoaderCircle size={15} className="spin"/> Inspeccionando…</> : <><FolderOpen size={15}/> Elegir UnityPackage</>}</button>
        <small>Límite del análisis inicial: 300 MB comprimidos y 900 MB descomprimidos.</small>
      </div> : <>
        <section className="unitypackage-file-summary">
          <div className="unitypackage-file-icon"><Package size={22}/></div>
          <div className="unitypackage-file-info"><strong>{preview.fileName}</strong><span>{formatBytes(preview.sizeBytes)} · {preview.pathCount.toLocaleString('es')} rutas · {preview.totalEntries.toLocaleString('es')} entradas</span></div>
          <button className="secondary-button" type="button" onClick={() => void selectPackage()} disabled={busy !== null}>Cambiar archivo</button>
        </section>

        <div className="unitypackage-stat-grid">
          <div><span>Rutas de contenido</span><strong>{preview.pathCount.toLocaleString('es')}</strong></div>
          <div><span>Carpetas detectadas</span><strong>{preview.folderCount.toLocaleString('es')}</strong></div>
          <div><span>Formato sugerido</span><strong>UnityPackage</strong></div>
        </div>

        <div className="unitypackage-analysis-toolbar">
          <div><strong>Contenido detectado</strong><small>Resumen técnico previo a la clasificación</small></div>
          <button type="button" className="secondary-button" onClick={() => void analyze()} disabled={!geminiConfigured || busy !== null}>{busy === 'analyze' ? <><LoaderCircle size={14} className="spin"/> Analizando con Gemini…</> : <><Sparkles size={14}/> Analizar con Gemini AI</>}</button>
        </div>
        {!geminiConfigured && <div className="unitypackage-ai-hint"><AlertCircle size={15}/> Configura tu API Key en Ajustes → Gemini AI para obtener una clasificación asistida. También puedes revisar y completar los datos manualmente.</div>}
        {analysis && <div className="unitypackage-ai-result"><Sparkles size={15}/><div><strong>Análisis de Gemini completado · {analysis.model}</strong><span>{analysis.packageSummary || 'Gemini identificó posibles recursos, categorías, bases y dependencias.'}</span></div></div>}

        <div className="unitypackage-summary-columns">
          <div className="unitypackage-summary-panel"><strong>Carpetas principales</strong>{preview.detectedRoots.length ? preview.detectedRoots.slice(0, 7).map((root) => <div key={root.name}><span>{root.name}</span><em>{root.count}</em></div>) : <small>No se detectaron carpetas principales.</small>}</div>
          <div className="unitypackage-summary-panel"><strong>Tipos de archivo</strong>{preview.extensionCounts.slice(0, 7).map((entry) => <div key={entry.extension}><span>{entry.extension}</span><em>{entry.count}</em></div>)}</div>
        </div>

        <button type="button" className="unitypackage-path-toggle" onClick={() => setShowPaths((value) => !value)}>{showPaths ? 'Ocultar rutas de ejemplo' : 'Ver rutas de ejemplo'} <ChevronDown size={14}/></button>
        {showPaths && <div className="unitypackage-path-list">{preview.samplePaths.slice(0, 80).map((entry) => <code key={entry}>{entry}</code>)}</div>}

        <div className="unitypackage-candidates-heading"><div><strong>Recursos que se guardarán</strong><small>Revisa nombre, tipo, categoría y bases antes de confirmar.</small></div><button type="button" className="ghost-button" onClick={addManualCandidate} disabled={busy !== null}><Plus size={14}/> Añadir otro recurso</button></div>
        <div className="unitypackage-candidates">
          {candidates.map((candidate, index) => <section className={`unitypackage-candidate ${candidate.include ? '' : 'is-excluded'}`} key={candidate.id}>
            <div className="unitypackage-candidate-heading"><div><span className="unitypackage-candidate-index">{String(index + 1).padStart(2, '0')}</span><strong>Recurso {index + 1}</strong><span className={`unitypackage-confidence ${candidate.confidence}`}>{candidate.confidence === 'high' ? 'Alta confianza' : candidate.confidence === 'medium' ? 'Confianza media' : 'Revisar'}</span></div><label className="unitypackage-include-toggle"><input type="checkbox" checked={candidate.include} onChange={(event) => updateCandidate(candidate.id, { include: event.target.checked })}/> Incluir</label></div>
            <div className="unitypackage-candidate-fields">
              <label><span>Tipo</span><select value={candidate.entityType} onChange={(event) => updateCandidate(candidate.id, { entityType: event.target.value as 'asset' | 'base' })}><option value="asset">Asset / complemento</option><option value="base">Modelo / base de avatar</option></select></label>
              <label className="wide"><span>Nombre</span><input value={candidate.name} onChange={(event) => updateCandidate(candidate.id, { name: event.target.value })} maxLength={candidate.entityType === 'base' ? 48 : 180}/></label>
              <label><span>Creador</span><input value={candidate.creator} onChange={(event) => updateCandidate(candidate.id, { creator: event.target.value })} placeholder="No identificado" maxLength={120}/></label>
              {candidate.entityType === 'asset' && <label><span>Categoría</span><select value={candidate.category} onChange={(event) => updateCandidate(candidate.id, { category: event.target.value as AssetCategory })}>{ASSET_CATEGORY_OPTIONS.map((category) => <option key={category} value={category}>{categoryDisplayName(category)}</option>)}</select></label>}
              <label className="wide"><span>Descripción</span><textarea value={candidate.description} onChange={(event) => updateCandidate(candidate.id, { description: event.target.value })} rows={2} maxLength={12000}/></label>
            </div>
            {candidate.entityType === 'asset' && <div className="unitypackage-compatible-bases"><div><strong>Bases compatibles</strong><small>Selecciona todas las bases a las que corresponde este recurso. Puedes combinar bases existentes y bases detectadas en el mismo paquete.</small></div>{(bases.length > 0 || candidates.some((item) => item.entityType === 'base' && item.include)) ? <>
              {bases.length > 0 && <><small className="unitypackage-base-group-label">Ya están en tu biblioteca</small><div className="unitypackage-base-options">{bases.map((base) => <label key={base.id}><input type="checkbox" checked={candidate.baseIds.includes(base.id)} onChange={(event) => updateCandidate(candidate.id, { baseIds: event.target.checked ? [...candidate.baseIds, base.id] : candidate.baseIds.filter((id) => id !== base.id) })}/><span>{base.name}</span></label>)}</div></>}
              {candidates.some((item) => item.entityType === 'base' && item.include) && <><small className="unitypackage-base-group-label">Bases incluidas en este UnityPackage</small><div className="unitypackage-base-options">{candidates.filter((item) => item.entityType === 'base' && item.include).map((baseCandidate) => <label key={baseCandidate.id}><input type="checkbox" checked={candidate.baseCandidateIds.includes(baseCandidate.id)} onChange={(event) => updateCandidate(candidate.id, { baseCandidateIds: event.target.checked ? [...candidate.baseCandidateIds, baseCandidate.id] : candidate.baseCandidateIds.filter((id) => id !== baseCandidate.id) })}/><span>{baseCandidate.name}</span></label>)}</div></>}
            </> : <small>Primero registra al menos una base en la biblioteca o incluye una base detectada en este paquete.</small>}</div>}
            {candidate.compatibleBaseNames.length > 0 && <div className="unitypackage-ai-base-hints"><span>IA encontró menciones:</span>{candidate.compatibleBaseNames.map((name) => <em key={name}>{name}</em>)}</div>}
            {candidate.requirements.length > 0 && <div className="unitypackage-requirements"><strong>Dependencias detectadas ({candidate.requirements.length})</strong><div>{candidate.requirements.map((requirement) => <span key={requirement.key}>{requirement.name}{requirement.version ? ` ${requirement.version}` : ''}<small>{requirement.relation === 'required' ? 'Obligatorio' : requirement.relation === 'recommended' ? 'Recomendado' : requirement.relation === 'tested-on' ? 'Probado en' : 'Mención'}</small></span>)}</div></div>}
            {candidate.evidence.length > 0 && <details className="unitypackage-evidence"><summary>Ver evidencia utilizada</summary>{candidate.evidence.slice(0, 10).map((entry, evidenceIndex) => <code key={`${candidate.id}-${evidenceIndex}`}>{entry}</code>)}</details>}
            <div className="unitypackage-candidate-footer"><span>{candidate.entityType === 'asset' ? `${candidate.baseIds.length + candidate.baseCandidateIds.length} base(s) seleccionada(s)` : 'Se registrará como modelo/base'}</span><button type="button" className="ghost-button danger" onClick={() => setCandidates((current) => current.filter((item) => item.id !== candidate.id))}><Trash2 size={13}/> Quitar</button></div>
          </section>)}
        </div>
        <div className="unitypackage-warning"><AlertCircle size={15}/><span>La IA clasifica a partir de nombres, rutas y documentación limitada del paquete. No puede confirmar por sí sola que una prenda funcione en un avatar. Revisa las bases y dependencias antes de guardar. El archivo original se conserva en la biblioteca y se vincula a cada recurso generado.</span></div>
      </>}

      {error && <div className="form-error unitypackage-error">{error}</div>}
      <div className="modal-actions unitypackage-footer">
        <button type="button" className="ghost-button" onClick={close}>Cancelar</button>
        {preview && <button type="button" className="primary-button" onClick={() => void save()} disabled={busy !== null || candidates.filter((candidate) => candidate.include).length === 0}>{busy === 'save' ? <><LoaderCircle size={14} className="spin"/> Guardando recursos…</> : <><CheckCircle2 size={14}/> Guardar en biblioteca</>}</button>}
      </div>
    </div>
  </div>
}

function BoothImportModal({ bases, assets, geminiConfigured, initialUrl = '', onClose, onImport }: { bases: AvatarBase[]; assets: Asset[]; geminiConfigured: boolean; initialUrl?: string; onClose: () => void; onImport: (input: BoothImportInput) => Promise<BoothImportResult> }) {
  const [url, setUrl] = useState(initialUrl)
  const [showBoothUrlInput, setShowBoothUrlInput] = useState(!initialUrl)
  const [preview, setPreview] = useState<BoothImportPreview | null>(null)
  const [selectedImageUrls, setSelectedImageUrls] = useState<string[]>([])
  const [kind, setKind] = useState<'asset' | 'base'>('asset')
  const [name, setName] = useState('')
  const [creator, setCreator] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<AssetCategory>('Ropa')
  const [format, setFormat] = useState('Sin especificar')
  const [requirements, setRequirements] = useState<DetectedRequirement[]>([])
  const [customRequirement, setCustomRequirement] = useState('')
  const [customRequirementKind, setCustomRequirementKind] = useState<RequirementKind>('other')
  const [baseIds, setBaseIds] = useState<number[]>([])
  const [showBasePicker, setShowBasePicker] = useState(false)
  const [pageToken, setPageToken] = useState<string | null>(null)
  const [pageReadWarning, setPageReadWarning] = useState('')
  const [geminiAnalysis, setGeminiAnalysis] = useState<GeminiPageAnalysis | null>(null)
  const [analysisProgress, setAnalysisProgress] = useState<GeminiAnalysisProgress | null>(null)
  const [targetBaseId, setTargetBaseId] = useState<number | null>(null)
  const [targetAssetId, setTargetAssetId] = useState<number | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleBase = (id: number) => setBaseIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  const updateRequirement = (key: string, patch: Partial<DetectedRequirement>) => setRequirements((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item))
  const addManualRequirement = () => {
    const clean = customRequirement.trim()
    if (!clean) return
    const slug = clean.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55)
    const key = `manual-${slug || Date.now()}`
    if (requirements.some((item) => item.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) return
    setRequirements((current) => [...current, { key, name: clean.slice(0, 120), kind: customRequirementKind, required: null, relation: 'mentioned', version: null, evidence: 'Añadido manualmente por el administrador.', confidence: 'manual' }])
    setCustomRequirement('')
  }
  useEffect(() => {
    if (!preview || kind !== 'base') { setTargetBaseId(null); return }
    const match = bases.find((base) => base.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase())
    setTargetBaseId(match?.id ?? null)
  }, [preview, kind, bases, name])
  const analyze = async (urlOverride = url) => {
    const requestedUrl = urlOverride.trim()
    if (!requestedUrl) return
    setUrl(requestedUrl)
    setAnalyzing(true)
    setError(null)
    setPreview(null)
    setPageToken(null)
    setPageReadWarning('')
    setGeminiAnalysis(null)
    setAnalysisProgress(null)
    try {
      const result = await window.library.previewBoothProduct(requestedUrl)
      setPreview(result)
      setSelectedImageUrls(result.imageUrls)
      setPageToken(result.pageImportToken ?? null)
      if (result.pageContentTruncated) setPageReadWarning('La página supera el límite de extracción; Gemini recibirá y analizará solamente el contenido conservado. Revisa las advertencias.')
      else if (result.pageReadWarnings?.length) setPageReadWarning(result.pageReadWarnings.join(' '))
      else if (!result.pageImportToken) setPageReadWarning('BOOTH se pudo importar, pero no se obtuvo suficiente texto público para iniciar el análisis de Gemini.')
      setName(kind === 'base' ? (result.canonicalNameSuggestion ?? result.title) : result.title)
      setCreator(result.creator)
      setDescription(result.description)
      setCategory(result.categorySuggestion)
      setFormat(result.formatSuggestion)
      setRequirements(result.requirements ?? [])
      const existingAsset = assets.find((asset) => asset.sourceUrl === result.sourceUrl) ?? null
      setTargetAssetId(existingAsset?.id ?? null)
      const searchable = `${result.title} ${result.canonicalNameSuggestion ?? ''} ${result.description}`.toLocaleLowerCase()
      const japaneseAliases: Record<string, string[]> = { Shinano: ['しなの', 'シナノ', '信濃'], Miltina: ['ミルティナ', 'ミルテイナ', 'ミルティーナ'] }
      const suggestedBases = bases.filter((base) => [base.name, ...(japaneseAliases[base.name] ?? [])].some((alias) => searchable.includes(alias.toLocaleLowerCase()))).map((base) => base.id)
      setBaseIds(existingAsset?.bases.map((base) => base.id) ?? suggestedBases)
      if (existingAsset) { setCategory(existingAsset.category); setFormat(existingAsset.format || result.formatSuggestion) }
      if (result.imageUrls.length === 0) setError('La ficha se analizó, pero BOOTH no expuso imágenes públicas reconocibles. Puedes continuar y añadirlas manualmente después.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo analizar el enlace.')
    } finally {
      setAnalyzing(false)
    }
  }
  useEffect(() => window.library.onGeminiAnalysisProgress((progress) => setAnalysisProgress(progress)), [])
  useEffect(() => { if (initialUrl.trim()) void analyze(initialUrl.trim()) }, [])
  const analyzeWithGemini = async () => {
    if (!pageToken) return
    setAnalyzing(true)
    setError(null)
    setGeminiAnalysis(null)
    try {
      const result = await window.library.analyzePageWithGemini(pageToken)
      setGeminiAnalysis(result)
      if (result.name) setName(result.name)
      if (result.creator && result.creator !== 'No encontrado') setCreator(result.creator)
      if (result.description) setDescription(result.description)
      setCategory(result.category || preview?.categorySuggestion || 'Otros')
      if (result.format) setFormat(result.format)
      if (result.requirements?.length) setRequirements(result.requirements)
      if (result.entityType === 'asset' || result.entityType === 'base') setKind(result.entityType)
      if (result.entityType === 'base') {
        const normalizedName = (result.name || result.originalName || '').trim().toLocaleLowerCase()
        const matchingBase = bases.find((base) => base.name.trim().toLocaleLowerCase() === normalizedName)
        setTargetBaseId(matchingBase?.id ?? null)
      } else if (result.entityType === 'asset' && result.compatibleBases?.length) {
        const detected = new Set(result.compatibleBases.map((value) => value.trim().toLocaleLowerCase()).filter(Boolean))
        const matchedIds = bases.filter((base) => detected.has(base.name.trim().toLocaleLowerCase())).map((base) => base.id)
        if (matchedIds.length) setBaseIds(matchedIds)
      }
      setError(null)
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : 'Gemini no pudo completar el análisis. La ficha BOOTH sigue disponible.')
    } finally { setAnalyzing(false) }
  }
  const submit = async () => {
    if (!preview) return
    if (kind === 'asset' && baseIds.length === 0) { setError('Selecciona al menos una base compatible para este asset.'); return }
    if (!name.trim()) { setError('El nombre es obligatorio.'); return }
    setSaving(true)
    setError(null)
    try {
      const aiNotes = geminiAnalysis ? [
        `VRCHAT ASSET INTELLIGENCE · ${geminiAnalysis.model}`,
        `Idioma de origen: ${geminiAnalysis.sourceLanguage}`,
        '===== TEXTO ORIGINAL RECUPERADO =====', geminiAnalysis.originalContent,
        '===== TRADUCCIÓN COMPLETA AL ESPAÑOL =====', geminiAnalysis.spanishContent,
        '===== OBSERVACIONES DE IMÁGENES =====', ...geminiAnalysis.imageNotes,
        '===== OBSERVACIONES DE ENLACES =====', ...geminiAnalysis.linkNotes,
        '===== ADVERTENCIAS =====', ...geminiAnalysis.warnings
      ].join('\n\n').slice(0, 500_000) : ''
      await onImport({ token: preview.token, kind, name: name.trim(), originalTitle: preview.title, creator: creator.trim(), description, category, baseIds, format, targetBaseId: kind === 'base' ? targetBaseId : null, targetAssetId: kind === 'asset' ? targetAssetId : null, requirements, imageUrls: selectedImageUrls, notes: aiNotes })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la ficha importada.')
    } finally {
      setSaving(false)
    }
  }

  const dirty = Boolean(url.trim() && url !== initialUrl) || Boolean(preview) || Boolean(name.trim()) || Boolean(creator.trim()) || Boolean(description.trim()) || selectedImageUrls.length > 0 || baseIds.length > 0 || Boolean(customRequirement.trim()) || Boolean(geminiAnalysis)
  const { dialogRef, requestClose, confirmDirty, setConfirmDirty } = useModalA11y<HTMLDivElement>(onClose, dirty)
  return <>
    <div className="modal-backdrop booth-import-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card booth-import-modal" role="dialog" aria-modal="true" aria-labelledby="booth-import-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-header">
        <div><h2 id="booth-import-title">Importar ficha desde BOOTH</h2><p>Pega una página pública para recuperar automáticamente sus datos e imágenes.</p></div>
        
      </div>
      {showBoothUrlInput && <div className="booth-import-url-row">
        <label className="field"><span>URL del producto</span><input value={url} onChange={(event) => { setUrl(event.target.value); setPreview(null); setPageToken(null); setGeminiAnalysis(null); setError(null) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void analyze() } }} placeholder="https://booth.pm/en/items/6538026" /></label>
        <button type="button" className="primary-button" onClick={() => void analyze()} disabled={analyzing || saving || !url.trim()}>{analyzing ? <><LoaderCircle size={15} className="spin" /> Analizando...</> : <><Search size={15} /> Analizar enlace</>}</button>
      </div>}
      {!showBoothUrlInput && <div className="booth-import-origin-row"><span>URL detectada: <strong>{url}</strong></span><button type="button" className="text-link-button" onClick={() => { setPreview(null); setPageToken(null); setGeminiAnalysis(null); setUrl(''); setShowBoothUrlInput(true) }}>Cambiar enlace</button></div>}

      {preview && <>
        <div className="booth-import-type-row">
          <span className="field-caption">¿Qué vas a registrar?</span>
          <div className="booth-type-switch">
            <button type="button" className={kind === 'asset' ? 'active' : ''} onClick={() => { setKind('asset'); if (preview) setName(preview.title) }}>Asset / complemento</button>
            <button type="button" className={kind === 'base' ? 'active' : ''} onClick={() => { setKind('base'); if (preview) setName(preview.canonicalNameSuggestion ?? preview.title) }}>Base de avatar</button>
          </div>
          <span className="booth-import-source">BOOTH ID: {preview.productId} · {selectedImageUrls.length} imágenes seleccionadas · {preview.requirements.length} requisitos</span>
        </div>
        <div className="booth-import-origin-row">
          <span>Origen: <strong>BOOTH</strong></span>
          <button type="button" className="text-link-button" onClick={() => void window.library.openExternal(preview.sourceUrl)}>Abrir publicación original <ExternalLink size={12} /></button>
          {preview.creatorUrl && <button type="button" className="text-link-button" onClick={() => void window.library.openExternal(preview.creatorUrl!)}>Tienda del creador <ExternalLink size={12} /></button>}
        </div>
        {preview.canonicalNameSuggestion && <div className="booth-canonical-name-note"><strong>Base reconocida:</strong> {preview.canonicalNameSuggestion}<span> · Título original conservado: {preview.title}</span></div>}
        <div className="booth-import-content">
          <div className="booth-import-gallery">
            <div className="booth-image-selection-heading"><strong>Imágenes de la publicación</strong><span>{selectedImageUrls.length} seleccionadas</span></div>
            {selectedImageUrls.length > 0 ? <div className="booth-image-selection-grid">{selectedImageUrls.map((image, index) => <div className={`booth-image-selection-tile ${index === 0 ? 'is-cover' : ''}`} key={image}>
              <img src={image} alt={`Imagen ${index + 1}`} loading="lazy" referrerPolicy="no-referrer" />
              {index === 0 && <span className="booth-image-cover-label">Portada</span>}
              <button type="button" title="Quitar esta imagen" aria-label={`Quitar imagen ${index + 1}`} onClick={() => setSelectedImageUrls((current) => current.filter((url) => url !== image))}><X size={13} /></button>
            </div>)}</div> : <div className="booth-import-no-cover"><Image size={32} /><span>No hay imágenes seleccionadas. Puedes continuar e importar la ficha sin imágenes.</span></div>}
            <div className="booth-import-note"><CheckCircle2 size={14} /><span>Selecciona manualmente qué imágenes conservar. La portada será la primera de la lista. El archivo descargable no se obtiene en este paso.</span></div>
          </div>
          <div className="booth-import-fields">
            <label className="field"><span>Nombre</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={180} /></label>
            <label className="field"><span>Creador</span><input value={creator} onChange={(event) => setCreator(event.target.value)} maxLength={120} /></label>
            {kind === 'asset' && <>
              <label className="field"><span>Categoría sugerida (puedes cambiarla)</span><select value={category} onChange={(event) => setCategory(event.target.value as AssetCategory)}>{(['Ropa', 'Zapatos', 'Accesorios', 'Cabello', 'Texturas', 'Otros'] as AssetCategory[]).map((item) => <option key={item} value={item}>{categoryDisplayName(item)}</option>)}</select></label>
              <label className="field"><span>Registro</span><select value={targetAssetId ?? ''} onChange={(event) => setTargetAssetId(event.target.value ? Number(event.target.value) : null)}><option value="" disabled={assets.some((asset) => asset.sourceUrl === preview.sourceUrl)}>Crear un asset nuevo</option>{assets.filter((asset) => asset.sourceUrl === preview.sourceUrl).map((asset) => <option key={asset.id} value={asset.id}>Actualizar {asset.name}</option>)}</select></label>
              <div className="field"><span>Bases compatibles</span><button type="button" className="base-picker-toggle" onClick={() => setShowBasePicker((value) => !value)}><span>{showBasePicker ? 'Ocultar selector' : 'Seleccionar base compatible'}</span><small>{baseIds.length ? `${baseIds.length} seleccionada(s)` : 'Sin seleccionar'}</small><ChevronRight size={14} className={showBasePicker ? 'rotated' : ''} /></button>{baseIds.length > 0 && <div className="base-selected-chips">{bases.filter((base) => baseIds.includes(base.id)).map((base) => <span key={base.id}><i style={{ background: base.color }} />{base.name}</span>)}</div>}{showBasePicker && <div className="base-picker booth-base-picker compact">{bases.map((base) => <label key={base.id} className={`base-picker-item ${baseIds.includes(base.id) ? 'selected' : ''}`}><input type="checkbox" checked={baseIds.includes(base.id)} onChange={() => toggleBase(base.id)} /><span className="base-dot" style={{ background: base.color }} />{base.name}</label>)}</div>}</div>
            </>}
            {kind === 'base' && <label className="field"><span>Destino de la base</span><select value={targetBaseId ?? ''} onChange={(event) => setTargetBaseId(event.target.value ? Number(event.target.value) : null)}><option value="">Crear una base nueva</option>{bases.map((base) => <option key={base.id} value={base.id}>Actualizar {base.name}</option>)}</select></label>}
            <label className="field"><span>Formato sugerido</span><input value={format} onChange={(event) => setFormat(event.target.value)} maxLength={100} /></label>
            <section className="booth-requirements-editor booth-requirements-editor-v2">
              <div className="booth-requirements-heading"><div><strong>Requisitos organizados</strong><small>Gemini agrupa las herramientas y dependencias para no repetirlas en la descripción.</small></div><span>{requirements.length}</span></div>
              {requirements.length > 0 && <div className="booth-requirement-groups">{(['shader','avatar-tool','sdk','framework','unity','plugin','feature','other'] as RequirementKind[]).map((kindKey) => {
                const items = requirements.filter((item) => item.kind === kindKey)
                if (!items.length) return null
                return <div key={kindKey}><small>{requirementKindLabel(kindKey)}</small><div>{items.map((item) => <span key={item.key} title={item.evidence}>{item.name}{item.version ? ` ${item.version}` : ''}</span>)}</div></div>
              })}</div>}
              <details className="booth-requirements-manage"><summary>{requirements.length ? 'Editar clasificación de requisitos' : 'Agregar requisitos manualmente'}</summary>
                {requirements.length > 0 && <div className="booth-requirements-list">{requirements.map((requirement) => <div className="booth-requirement-edit-row" key={requirement.key}>
                  <div className="booth-requirement-edit-name"><strong>{requirement.name}</strong><small>{requirementKindLabel(requirement.kind)}{requirement.version ? ` · ${requirement.version}` : ''}</small></div>
                  <select aria-label={`Clasificación de ${requirement.name}`} value={requirement.relation ?? (requirement.required === true ? 'required' : requirement.required === false ? 'recommended' : 'mentioned')} onChange={(event) => { const relation = event.target.value as NonNullable<DetectedRequirement['relation']>; updateRequirement(requirement.key, { relation, required: relation === 'required' ? true : relation === 'recommended' || relation === 'feature' || relation === 'tested-on' ? false : null, confidence: 'manual' }) }}>
                    <option value="required">Obligatorio</option><option value="recommended">Recomendado</option><option value="tested-on">Versión probada</option><option value="feature">Tecnología utilizada</option><option value="mentioned">Mención</option>
                  </select>
                  <button type="button" className="icon-button" aria-label={`Quitar ${requirement.name}`} onClick={() => setRequirements((current) => current.filter((item) => item.key !== requirement.key))}><X size={13} /></button>
                </div>)}</div>}
                <div className="booth-requirement-add-row">
                  <input value={customRequirement} onChange={(event) => setCustomRequirement(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addManualRequirement() } }} placeholder="Nuevo requisito..." maxLength={120} />
                  <select aria-label="Tipo de requisito manual" value={customRequirementKind} onChange={(event) => setCustomRequirementKind(event.target.value as RequirementKind)}><option value="shader">Shader</option><option value="avatar-tool">Herramienta</option><option value="sdk">SDK</option><option value="framework">Framework</option><option value="unity">Unity</option><option value="plugin">Plugin</option><option value="feature">Característica</option><option value="other">Otro</option></select>
                  <button type="button" className="secondary-button" onClick={addManualRequirement} disabled={!customRequirement.trim()}><Plus size={13} /> Añadir</button>
                </div>
              </details>
            </section>
            <label className="field"><span>Descripción</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} /></label>
            <section className="booth-gemini-panel"><div className="booth-gemini-heading"><div><strong><Sparkles size={14} /> Analizar todo con Gemini AI</strong><small>{geminiConfigured ? 'Lee la página completa disponible, identifica el asset y traduce el contenido al español.' : 'Configura la API Key en Ajustes → Gemini AI para activar el análisis.'}</small></div><button type="button" className="secondary-button" onClick={() => void analyzeWithGemini()} disabled={!geminiConfigured || !pageToken || analyzing || saving}>{analyzing ? <><LoaderCircle size={14} className="spin" /> Analizando...</> : <><Sparkles size={14} /> Analizar todo</>}</button></div>{pageReadWarning && <small className="page-import-extraction-warning">{pageReadWarning}</small>}{analysisProgress && analyzing && <div className="gemini-progress"><span>{analysisProgress.message}</span><div><i style={{ width: `${analysisProgress.total ? Math.min(100, analysisProgress.current / analysisProgress.total * 100) : 8}%` }} /></div></div>}{geminiAnalysis && <><div className="gemini-analysis-summary"><strong>Ficha analizada y traducida</strong><span>{geminiAnalysis.processedChunks}/{geminiAnalysis.totalChunks} fragmentos · {geminiAnalysis.originalContent.length.toLocaleString('es')} caracteres originales · modelo {geminiAnalysis.model}</span></div><details className="gemini-content-details"><summary>Ver contenido original completo</summary><pre>{geminiAnalysis.originalContent}</pre></details><details className="gemini-content-details"><summary>Ver traducción completa al español</summary><pre>{geminiAnalysis.spanishContent}</pre></details></>}</section>
          </div>
        </div>
      </>}

      {error && <div className={`form-error booth-import-error ${preview && preview.imageUrls.length === 0 ? 'info' : ''}`}>{error}</div>}
      <div className="booth-import-footer">
        <div className="booth-import-separation"><strong>La ficha y el archivo son dos pasos distintos.</strong><span>Se guardan nombre, creador, descripción, enlace original, portada y galería. El .unitypackage / .zip se añade después mediante «Importar archivo» o un enlace directo autorizado.</span></div>
        <div className="modal-actions"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="button" className="primary-button atlas-import-save" onClick={() => void submit()} disabled={!preview || saving || analyzing || (kind === 'asset' && baseIds.length === 0)}>{saving ? <><LoaderCircle size={15} className="spin" /> Guardando ficha...</> : <><CheckCircle2 size={15} /> {targetAssetId && kind === 'asset' ? 'Actualizar ficha' : 'Importar ficha'}</>}</button></div>
      </div>
    </div>
    </div>
    {confirmDirty && <DirtyCloseConfirmModal onCancel={() => setConfirmDirty(false)} onDiscard={() => { setConfirmDirty(false); onClose() }} />}
  </>
}

function AssetFormModal({ bases, initial, defaultBaseId = null, initialSourceUrl = '', onClose, onSave, onSaveImages, onSwitchToBase }: {
  bases: AvatarBase[]; initial: Asset | null; defaultBaseId?: number | null; initialSourceUrl?: string; onClose: () => void
  onSave: (input: AssetInput) => Promise<Asset>
  onSaveImages: (assetId: number, selections: AssetPreviewSelection[]) => Promise<void>
  onSwitchToBase: () => void
}) {
  const [form, setForm] = useState<AssetInput>({
    id: initial?.id, name: initial?.name ?? '', creator: initial?.creator ?? '', category: initial?.category ?? 'Ropa', description: initial?.description ?? '', sourceUrl: initial?.sourceUrl ?? initialSourceUrl, downloadUrl: initial?.downloadUrl ?? '', format: initial?.format ?? '', notes: initial?.notes ?? '', baseIds: initial?.bases.map((b)=>b.id) ?? (defaultBaseId !== null && bases.some((base) => base.id === defaultBaseId) ? [defaultBaseId] : [])
  })
  const [imageSelections, setImageSelections] = useState<AssetPreviewSelection[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof AssetInput>(key: K, value: AssetInput[K]) => setForm((c) => ({ ...c, [key]: value }))
  const toggleBase = (id: number) => set('baseIds', form.baseIds.includes(id) ? form.baseIds.filter(x=>x!==id) : [...form.baseIds, id])
  const selectImages = async () => {
    try {
      const selected = await window.library.choosePreviewFiles()
      if (selected.length) setImageSelections((current) => [...current, ...selected].filter((item, index, all) => all.findIndex((candidate) => candidate.token === item.token || candidate.previewDataUrl === item.previewDataUrl) === index).slice(0, 30))
    } catch (selectionError) { setError(selectionError instanceof Error ? selectionError.message : 'No se pudieron seleccionar las imágenes.') }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true); setError(null)
    try {
      const saved = await onSave(form)
      if (saved.id !== form.id) setForm((current) => ({ ...current, id: saved.id }))
      if (imageSelections.length) { await onSaveImages(saved.id, imageSelections); setImageSelections([]) }
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar. Comprueba los campos e inténtalo de nuevo.') }
    finally { setSaving(false) }
  }
  const dirty = imageSelections.length > 0 || form.name !== (initial?.name ?? '') || form.creator !== (initial?.creator ?? '') || form.category !== (initial?.category ?? 'Ropa') || form.description !== (initial?.description ?? '') || form.sourceUrl !== (initial?.sourceUrl ?? initialSourceUrl) || form.downloadUrl !== (initial?.downloadUrl ?? '') || form.format !== (initial?.format ?? '') || form.notes !== (initial?.notes ?? '') || JSON.stringify(form.baseIds) !== JSON.stringify(initial?.bases.map((base) => base.id) ?? (defaultBaseId !== null && bases.some((base) => base.id === defaultBaseId) ? [defaultBaseId] : []))
  const { dialogRef, requestClose, confirmDirty, setConfirmDirty } = useModalA11y<HTMLDivElement>(onClose, dirty)
  return <>
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card manual-entity-modal" role="dialog" aria-modal="true" aria-labelledby="asset-form-title" onMouseDown={(e)=>e.stopPropagation()}>
      <div className="modal-header"><div><div className="eyebrow">REGISTRO MANUAL</div><h2 id="asset-form-title">{initial ? 'Editar asset' : 'Nuevo asset'}</h2><p>Completa la ficha y agrega sus imágenes antes de guardarla.</p></div></div>
      <div className="manual-entity-type-switch"><button type="button" className="active"><Package size={14} /> Asset / complemento</button><button type="button" onClick={onSwitchToBase} disabled={Boolean(initial)}><Shirt size={14} /> Base de avatar</button></div>
      <form className="modal-form asset-form manual-entity-form" onSubmit={submit}>
        <section className="asset-form-section">
          <div className="asset-form-section-heading"><strong>Identificación</strong><span>Qué recurso estás registrando.</span></div>
          <div className="form-grid">
            <label className="field"><span>Nombre *</span><input value={form.name} onChange={(e)=>set('name', e.target.value)} required maxLength={90} placeholder="Nombre del asset" /></label>
            <label className="field"><span>Creador</span><input value={form.creator} onChange={(e)=>set('creator', e.target.value)} maxLength={90} placeholder="Autor o tienda" /></label>
            <label className="field"><span>Categoría *</span><select value={form.category} onChange={(e)=>set('category', e.target.value as AssetCategory)}>{(['Ropa','Zapatos','Accesorios','Cabello','Texturas','Otros'] as AssetCategory[]).map(c=><option key={c} value={c}>{categoryDisplayName(c)}</option>)}</select></label>
            <label className="field"><span>Formato</span><input value={form.format} onChange={(e)=>set('format', e.target.value)} placeholder="Unity Package, FBX, ZIP..." maxLength={100} /></label>
            <label className="field full"><span>Descripción</span><textarea value={form.description} onChange={(e)=>set('description', e.target.value)} rows={4} maxLength={24000} placeholder="Describe qué incluye este asset..." /></label>
          </div>
        </section>
        <section className="asset-form-section">
          <div className="asset-form-section-heading"><strong>Imágenes</strong><span>La primera imagen será la portada; las demás se guardarán en la galería.</span></div>
          <div className="manual-image-picker">
            <div className="manual-image-picker-info"><ImagePlus size={19} /><div><strong>{imageSelections.length ? `${imageSelections.length} imagen(es) seleccionada(s)` : 'Sin imágenes seleccionadas'}</strong><small>PNG, JPG o WEBP · puedes seleccionar varias.</small></div></div>
            <button type="button" className="secondary-button" onClick={() => void selectImages()}><Plus size={14} /> Seleccionar imágenes</button>
          </div>
          {imageSelections.length > 0 && <div className="manual-image-selection-grid">{imageSelections.map((image, index) => <div key={image.token} className={`manual-image-selection-tile ${index === 0 ? 'is-cover' : ''}`}><img src={image.previewDataUrl} alt={image.fileName} /><span title={image.fileName}>{image.fileName}</span>{index === 0 && <em>Portada</em>}<button type="button" aria-label={`Quitar ${image.fileName}`} title="Quitar de la selección" onClick={() => setImageSelections((current) => current.filter((item) => item.token !== image.token))}><X size={13} /></button></div>)}</div>}
        </section>
        <section className="asset-form-section">
          <div className="asset-form-section-heading"><strong>Origen y enlaces</strong><span>La dirección original y el enlace al archivo son opcionales.</span></div>
          <div className="form-grid">
            <label className="field full"><span>Página original</span><input type="url" value={form.sourceUrl} onChange={(e)=>set('sourceUrl', e.target.value)} placeholder="https://..." maxLength={2048} /></label>
            <label className="field full"><span>Enlace de descarga (Google Drive compatible)</span><input type="url" value={form.downloadUrl} onChange={(e)=>set('downloadUrl', e.target.value)} placeholder="https://drive.google.com/file/d/ID/view" maxLength={2048} /><small className="field-hint">Comparte el archivo como “Cualquier persona con el enlace · Lector”. La aplicación resolverá el enlace al descargar.</small></label>
          </div>
        </section>
        <section className="asset-form-section">
          <div className="asset-form-section-heading"><strong>Bases compatibles</strong><span>Selecciona las bases de avatar con las que funciona este recurso.</span></div>
          <div className="base-picker">{bases.map((b)=><label key={b.id} className={`base-picker-item ${form.baseIds.includes(b.id)?'selected':''}`}><input type="checkbox" checked={form.baseIds.includes(b.id)} onChange={()=>toggleBase(b.id)} /><span className="base-dot" style={{background:b.color}} />{b.name}</label>)}</div>
        </section>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || !form.name.trim()}>{saving ? <><LoaderCircle size={14} className="spin" /> Guardando...</> : <><CheckCircle2 size={14} /> Guardar asset</>}</button></div>
      </form>
    </div>
    </div>
    {confirmDirty && <DirtyCloseConfirmModal onCancel={() => setConfirmDirty(false)} onDiscard={() => { setConfirmDirty(false); onClose() }} />}
  </>
}

function BaseFormModal({ initial, initialSourceUrl = '', onClose, onSave, onSaveImages, onSwitchToAsset }: {
  initial: AvatarBase | null; initialSourceUrl?: string; onClose: () => void
  onSave: (input: BaseInput) => Promise<AvatarBase>
  onSaveImages: (baseId: number, selections: AssetPreviewSelection[]) => Promise<void>
  onSwitchToAsset: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [creator, setCreator] = useState(initial?.creator ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl ?? initialSourceUrl)
  const [downloadUrl, setDownloadUrl] = useState(initial?.downloadUrl ?? '')
  const [format, setFormat] = useState(initial?.format ?? 'Unity Package')
  const [savedBaseId, setSavedBaseId] = useState<number | null>(initial?.id ?? null)
  const [imageSelections, setImageSelections] = useState<AssetPreviewSelection[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selectImages = async () => {
    try { const selected = await window.library.choosePreviewFiles(); if (selected.length) setImageSelections((current) => [...current, ...selected].filter((item, index, all) => all.findIndex((candidate) => candidate.token === item.token || candidate.previewDataUrl === item.previewDataUrl) === index).slice(0, 30)) }
    catch (selectionError) { setError(selectionError instanceof Error ? selectionError.message : 'No se pudieron seleccionar las imágenes.') }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true); setError(null)
    try {
      const saved = await onSave({ id: savedBaseId ?? undefined, name, creator, description, sourceUrl, downloadUrl, format, notes: initial?.notes ?? '' })
      setSavedBaseId(saved.id)
      if (imageSelections.length) { await onSaveImages(saved.id, imageSelections); setImageSelections([]) }
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar la base.') }
    finally { setSaving(false) }
  }
  const dirty = imageSelections.length > 0 || name !== (initial?.name ?? '') || creator !== (initial?.creator ?? '') || description !== (initial?.description ?? '') || sourceUrl !== (initial?.sourceUrl ?? initialSourceUrl) || downloadUrl !== (initial?.downloadUrl ?? '') || format !== (initial?.format ?? 'Unity Package')
  const { dialogRef, requestClose, confirmDirty, setConfirmDirty } = useModalA11y<HTMLDivElement>(onClose, dirty)
  return <>
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card manual-entity-modal" role="dialog" aria-modal="true" aria-labelledby="base-form-title" onMouseDown={(e)=>e.stopPropagation()}>
      <div className="modal-header"><div><div className="eyebrow">REGISTRO MANUAL</div><h2 id="base-form-title">{initial ? 'Editar base de avatar' : 'Nueva base de avatar'}</h2><p>Registra el modelo principal y sus imágenes de referencia.</p></div></div>
      <div className="manual-entity-type-switch"><button type="button" onClick={onSwitchToAsset} disabled={Boolean(initial)}><Package size={14} /> Asset / complemento</button><button type="button" className="active"><Shirt size={14} /> Base de avatar</button></div>
      <form className="modal-form manual-entity-form" onSubmit={submit}>
        <section className="asset-form-section"><div className="asset-form-section-heading"><strong>Identificación</strong><span>Información principal de la base.</span></div><div className="form-grid">
          <label className="field"><span>Nombre *</span><input value={name} onChange={(e)=>setName(e.target.value)} required maxLength={90} placeholder="Nombre de la base" /></label>
          <label className="field"><span>Creador</span><input value={creator} onChange={(e)=>setCreator(e.target.value)} maxLength={120} placeholder="Autor o tienda" /></label>
          <label className="field"><span>Formato</span><input value={format} onChange={(e)=>setFormat(e.target.value)} placeholder="Unity Package, FBX..." /></label>
          <label className="field full"><span>Descripción</span><textarea value={description} onChange={(e)=>setDescription(e.target.value)} rows={4} placeholder="Describe el modelo, sus características y variantes..." /></label>
        </div></section>
        <section className="asset-form-section"><div className="asset-form-section-heading"><strong>Imágenes</strong><span>La primera será la portada de la base.</span></div>
          <div className="manual-image-picker"><div className="manual-image-picker-info"><ImagePlus size={19} /><div><strong>{imageSelections.length ? `${imageSelections.length} imagen(es) seleccionada(s)` : 'Sin imágenes seleccionadas'}</strong><small>PNG, JPG o WEBP · puedes seleccionar varias.</small></div></div><button type="button" className="secondary-button" onClick={() => void selectImages()}><Plus size={14} /> Seleccionar imágenes</button></div>
          {imageSelections.length > 0 && <div className="manual-image-selection-grid">{imageSelections.map((image, index)=><div key={image.token} className={`manual-image-selection-tile ${index===0?'is-cover':''}`}><img src={image.previewDataUrl} alt={image.fileName}/><span title={image.fileName}>{image.fileName}</span>{index===0&&<em>Portada</em>}<button type="button" title="Quitar de la selección" aria-label={`Quitar ${image.fileName}`} onClick={()=>setImageSelections((current)=>current.filter((item)=>item.token!==image.token))}><X size={13}/></button></div>)}</div>}
        </section>
        <section className="asset-form-section"><div className="asset-form-section-heading"><strong>Origen y enlaces</strong><span>Enlaces opcionales de la base.</span></div><div className="form-grid">
          <label className="field full"><span>Página original</span><input type="url" value={sourceUrl} onChange={(e)=>setSourceUrl(e.target.value)} placeholder="https://..." /></label>
          <label className="field full"><span>Enlace de descarga (Google Drive compatible)</span><input type="url" value={downloadUrl} onChange={(e)=>setDownloadUrl(e.target.value)} placeholder="https://drive.google.com/file/d/ID/view" /><small className="field-hint">Permiso requerido: “Cualquier persona con el enlace · Lector”.</small></label>
        </div></section>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || !name.trim()}>{saving ? <><LoaderCircle size={14} className="spin"/> Guardando...</> : <><CheckCircle2 size={14}/> Guardar base</>}</button></div>
      </form>
    </div>
    </div>
    {confirmDirty && <DirtyCloseConfirmModal onCancel={() => setConfirmDirty(false)} onDiscard={() => { setConfirmDirty(false); onClose() }} />}
  </>
}

export default function App() {
  const [data, setData] = useState<InitialAppData | null>(null)
  const [loading, setLoading] = useState(true)
  const [screen, setScreen] = useState<Screen>('dashboard')
  const [activeBase, setActiveBase] = useState<number | null>(null)
  const [includeBaseRequirements, setIncludeBaseRequirements] = useState(false)
  const [activeCategory, setActiveCategory] = useState<AssetCategory | null>(null)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [categoryFilter, setCategoryFilter] = useState<AssetCategory | 'all'>('all')
  const [creatorFilter, setCreatorFilter] = useState('all')
  const [sort, setSort] = useState<SortMode>('recent')
  const [baseAvailabilityFilter, setBaseAvailabilityFilter] = useState<BaseAvailabilityFilter>('all')
  const [baseSort, setBaseSort] = useState<BaseSortMode>('manual')
  const [draggingAssetId, setDraggingAssetId] = useState<number | null>(null)
  const [draggingBaseId, setDraggingBaseId] = useState<number | null>(null)
  const [catalogContextMenu, setCatalogContextMenu] = useState<{ x: number; y: number; kind: 'asset' | 'base'; id: number; name: string } | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<{ kind: 'asset' | 'base'; id: number; name: string } | null>(null)
  const [imageDeleteTarget, setImageDeleteTarget] = useState<{ kind: 'asset' | 'base'; id: number; name: string; previewKey: string } | null>(null)
  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null)
  const [detailEntry, setDetailEntry] = useState<DetailEntry | null>(null)
  const [detailStack, setDetailStack] = useState<DetailEntry[]>([])
  const detail = detailEntry?.view ?? null
  const [showAssetModal, setShowAssetModal] = useState(false)
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null)
  const [manualSourceUrl, setManualSourceUrl] = useState('')
  const [showBaseModal, setShowBaseModal] = useState(false)
  const [showImportChooser, setShowImportChooser] = useState(false)
  const [showBoothImportModal, setShowBoothImportModal] = useState(false)
  const [showUnityPackageImportModal, setShowUnityPackageImportModal] = useState(false)
  const [boothInitialUrl, setBoothInitialUrl] = useState('')
  const [showPageImportModal, setShowPageImportModal] = useState(false)
  const [editingBase, setEditingBase] = useState<AvatarBase | null>(null)
  const [coverEditor, setCoverEditor] = useState<{ kind:'asset'|'base'; id:number; title:string; src:{kind:'image'|'gradient'; value:string}; initial:{offsetX:number;offsetY:number;scale:number} } | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => { try { const saved = window.localStorage.getItem('vrchat-library.sidebar-collapsed'); return saved === null ? true : saved === 'true' } catch { return true } })
  const [appearance, setAppearance] = useState<AppearancePreferences>(readAppearancePreferences)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null)
  const [confirmClearHistory, setConfirmClearHistory] = useState(false)
  const [downloadSpeeds, setDownloadSpeeds] = useState<Record<number, number>>({})
  const [catalogScroll, setCatalogScroll] = useState(0)
  const catalogRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const refreshInFlightRef = useRef(false)

  useEffect(() => {
    try { window.localStorage.setItem('vrchat-library.appearance.v1', JSON.stringify(appearance)) } catch { /* Local preference persistence is best-effort. */ }
    document.documentElement.dataset.theme = appearance.theme
  }, [appearance])
  useEffect(() => {
    try { window.localStorage.setItem('vrchat-library.sidebar-collapsed', String(sidebarCollapsed)) } catch { /* Local preference persistence is best-effort. */ }
  }, [sidebarCollapsed])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const showNotice = useCallback((message: string, tone: Notice['tone'] = 'info') => {
    setNotice({ message, tone })
    window.setTimeout(() => setNotice((current) => (current?.message === message ? null : current)), 4200)
  }, [])

  const refresh = useCallback(async () => {
    const next = await window.library.getInitialData()
    setData(next)
    setStorageStatus(next.storage)
    setSelectedAssetId((current) => current && next.assets.some((asset) => asset.id === current) ? current : next.assets[0]?.id ?? null)
  }, [])

  useEffect(() => { void (async () => { try { await refresh() } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo cargar la biblioteca.', 'error') } finally { setLoading(false) } })() }, [refresh, showNotice])
  useEffect(() => {
    const onRefreshKey = (event: KeyboardEvent) => {
      if (event.key !== 'F5' || event.ctrlKey || event.altKey || event.metaKey) return
      event.preventDefault()
      if (refreshInFlightRef.current) return
      refreshInFlightRef.current = true
      void refresh().then(() => showNotice('Biblioteca y archivos locales actualizados.', 'success')).catch((error) => showNotice(error instanceof Error ? error.message : 'No se pudo actualizar la biblioteca.', 'error')).finally(() => { refreshInFlightRef.current = false })
    }
    window.addEventListener('keydown', onRefreshKey)
    return () => window.removeEventListener('keydown', onRefreshKey)
  }, [refresh, showNotice])
  useEffect(() => window.library.onStorageChanged((status) => setStorageStatus(status)), [])
  useEffect(() => {
    let active = true
    const checkLocalDownloads = async () => {
      try {
        const localStatus = await window.library.refreshLocalStatus()
        if (active) setData((current) => current ? { ...current, assets: localStatus.assets, bases: localStatus.bases, downloads: localStatus.downloads } : current)
      } catch (error) { console.warn('No se pudo comprobar el estado de las descargas locales:', error) }
    }
    const timer = window.setInterval(() => { void checkLocalDownloads() }, 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  useEffect(() => window.library.onFileStatusesChanged((payload) => {
    setData((current) => current ? { ...current, assets: payload.assets, bases: payload.bases } : current)
  }), [])
  useEffect(() => window.library.onDownloadProgress((progress) => {
    setDownloadSpeeds((current) => ({ ...current, [progress.downloadId]: progress.speedBytesPerSecond ?? 0 }))
    setData((current) => {
      if (!current) return current
      const existing = current.downloads.find((item) => item.id === progress.downloadId)
      const nextRecord: DownloadRecord = existing ? { ...existing, status: progress.status, progress: progress.progress, receivedBytes: progress.receivedBytes, totalBytes: progress.totalBytes, error: progress.error ?? null, updatedAt: new Date().toISOString() } : { id: progress.downloadId, assetId: progress.assetId, baseId: progress.baseId, assetName: progress.assetName, fileName: progress.fileName, status: progress.status, progress: progress.progress, receivedBytes: progress.receivedBytes, totalBytes: progress.totalBytes, destination: '', error: progress.error ?? null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
      return { ...current, downloads: [nextRecord, ...current.downloads.filter((item) => item.id !== nextRecord.id)].slice(0, 20) }
    })
    if (progress.status === 'completed') { showNotice(`Descarga completada: ${progress.fileName}`, 'success'); void refresh() }
    if (progress.status === 'error') showNotice(progress.error ?? 'La descarga falló.', 'error')
  }), [refresh, showNotice])

  const assets = data?.assets ?? []
  const bases = data?.bases ?? []
  const downloads = data?.downloads ?? []
  const adminMode = data?.settings.adminMode ?? false
  const creators = useMemo(() => Array.from(new Set(assets.map((a) => a.creator).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'es')), [assets])
  const visibleBases = useMemo(() => {
    const term = deferredQuery.trim().toLocaleLowerCase('es')
    let result = bases.filter((base) => {
      const matchesQuery = !term || [base.name, base.originalTitle, base.creator, base.description, base.notes]
        .filter(Boolean).join(' ').toLocaleLowerCase('es').includes(term)
      if (!matchesQuery) return false
      if (baseAvailabilityFilter === 'all') return true
      const state = baseAvailability(base, storageStatus, downloads)
      const installed = state.tone === 'ok'
      return baseAvailabilityFilter === 'installed' ? installed : !installed
    })
    if (baseSort === 'recent') result = [...result].sort((a, b) => b.id - a.id)
    else if (baseSort === 'name') result = [...result].sort((a, b) => a.name.localeCompare(b.name, 'es'))
    else if (baseSort === 'creator') result = [...result].sort((a, b) => a.creator.localeCompare(b.creator, 'es') || a.name.localeCompare(b.name, 'es'))
    return result
  }, [bases, deferredQuery, baseAvailabilityFilter, baseSort, storageStatus, downloads])
  const installedBasesCount = useMemo(() => bases.filter((base) => baseAvailability(base, storageStatus, downloads).tone === 'ok').length, [bases, storageStatus, downloads])
  const selectedAvatarBase = activeBase === null ? null : bases.find((base) => base.id === activeBase) ?? null
  const selectedAvatarScope = useMemo(() => selectedAvatarBase ? getAvatarAssetScope(assets, selectedAvatarBase) : null, [assets, selectedAvatarBase])
  const avatarScopedAssets = useMemo(() => {
    if (!selectedAvatarBase) return assets
    return getAvatarAssetsForBase(assets, selectedAvatarBase, includeBaseRequirements)
  }, [assets, selectedAvatarBase, includeBaseRequirements])
  const categoryCounts = useMemo(() => {
    let scopedAssets = screen === 'favorites' ? assets.filter((asset) => asset.isFavorite) : [...assets]
    if (screen === 'home' && activeBase !== null) scopedAssets = avatarScopedAssets
    scopedAssets = filterCatalog(scopedAssets, {
      category: null,
      creator: creatorFilter === 'all' ? null : creatorFilter,
      query: deferredQuery,
      favoritesOnly: false,
      sort
    })
    return Object.fromEntries(ASSET_CATEGORY_OPTIONS.map((category) => [category, scopedAssets.filter((asset) => asset.category === category).length])) as Record<AssetCategory, number>
  }, [assets, screen, activeBase, avatarScopedAssets, creatorFilter, deferredQuery, sort])
  const categoryTotal = Object.values(categoryCounts).reduce((sum, count) => sum + count, 0)
  const visibleAssets = useMemo(() => {
    if (!data) return []
    let list = [...data.assets]
    if (screen === 'favorites') list = list.filter((a) => a.isFavorite)
    if (screen === 'category' && activeCategory) list = list.filter((a) => a.category === activeCategory)
    if (screen === 'home' && activeBase !== null) list = avatarScopedAssets
    return filterCatalog(list, { query: deferredQuery, category: categoryFilter === 'all' ? null : categoryFilter, creator: creatorFilter === 'all' ? null : creatorFilter, favoritesOnly: false, sort })
  }, [data, screen, activeCategory, activeBase, avatarScopedAssets, deferredQuery, categoryFilter, creatorFilter, sort])

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) ?? visibleAssets[0] ?? assets[0] ?? null
  const activeBaseName = selectedAvatarBase?.name
  const currentTitle = screen === 'settings' ? 'Ajustes' : screen === 'downloads' ? 'Centro de descargas' : screen === 'bases' ? 'Bases' : screen === 'family' ? 'Biblioteca Familiar' : screen === 'booth' ? 'Explorar BOOTH' : screen === 'favorites' ? 'Favoritos' : screen === 'dashboard' ? 'Inicio' : screen === 'category' ? (activeCategory ? categoryDisplayName(activeCategory) : 'Categoría') : (activeBaseName ? `Assets para ${activeBaseName}` : 'Assets')

  const snapshotNav = (): NavSnapshot => ({ screen, activeBase, includeBaseRequirements, activeCategory, categoryFilter, creatorFilter, query, sort })
  const labelForSnapshot = (snapshot: NavSnapshot): string => {
    if (snapshot.screen === 'dashboard') return 'Inicio'
    if (snapshot.screen === 'favorites') return 'Favoritos'
    if (snapshot.screen === 'settings') return 'Ajustes'
    if (snapshot.screen === 'downloads') return 'Descargas'
    if (snapshot.screen === 'booth') return 'BOOTH'
    if (snapshot.screen === 'bases') return 'Bases'
    if (snapshot.activeBase !== null) return bases.find((base) => base.id === snapshot.activeBase)?.name ?? 'Modelo'
    if (snapshot.screen === 'category' && snapshot.activeCategory) return snapshot.activeCategory
    return 'Biblioteca'
  }
  const applySnapshot = (snapshot: NavSnapshot) => {
    setScreen(snapshot.screen)
    setActiveBase(snapshot.activeBase)
    setIncludeBaseRequirements(snapshot.includeBaseRequirements)
    setActiveCategory(snapshot.activeCategory)
    setCategoryFilter(snapshot.categoryFilter)
    setCreatorFilter(snapshot.creatorFilter)
    setQuery(snapshot.query)
    setSort(snapshot.sort)
  }
  const openDetail = (view: Exclude<DetailView, null>) => {
    if (catalogRef.current && !detail) setCatalogScroll(catalogRef.current.scrollTop)
    const origin = snapshotNav()
    const entry: DetailEntry = {
      view,
      origin,
      originLabel: labelForSnapshot(origin),
      title: view.kind === 'asset'
        ? assets.find((asset) => asset.id === view.id)?.name ?? 'Asset'
        : bases.find((base) => base.id === view.id)?.name ?? 'Base'
    }
    if (detailEntry) setDetailStack((stack) => [...stack, detailEntry])
    setDetailEntry(entry)
    if (view.kind === 'asset') setSelectedAssetId(view.id)
  }
  const openDetailAsset = (id: number) => openDetail({ kind: 'asset', id })
  const openDetailBase = (id: number) => openDetail({ kind: 'base', id })
  const closeDetail = () => {
    const parent = detailStack[detailStack.length - 1]
    if (parent) {
      setDetailStack((stack) => stack.slice(0, -1))
      setDetailEntry(parent)
      return
    }
    if (detailEntry) applySnapshot(detailEntry.origin)
    setDetailEntry(null)
    setDetailStack([])
  }
  const clearDetail = () => { setDetailEntry(null); setDetailStack([]) }
  useEffect(() => { if (detailEntry === null) setDetailStack([]) }, [detailEntry])
  useEffect(() => { if (detail === null && catalogRef.current) catalogRef.current.scrollTop = catalogScroll }, [detail, catalogScroll])

  const runAction = async <T,>(key: string, action: () => Promise<T>): Promise<T> => { setBusyAction(key); try { return await action() } finally { setBusyAction(null) } }
  const requireAdminMode = () => {
    if (adminMode) return true
    showNotice('Activa el modo administrador desde Configuración para modificar la biblioteca.', 'info')
    return false
  }
  const handleSaveAsset = async (input: AssetInput): Promise<Asset> => {
    if (!requireAdminMode()) throw new Error('El modo administrador no está activo.')
    return runAction('save-asset', async () => {
      const saved = await window.library.saveAsset(input)
      setData((current) => {
        if (!current) return current
        const previous = current.assets.find((item) => item.id === saved.id)
        const merged: Asset = { ...saved, files: saved.files.map((file) => { const old = previous?.files.find((item) => item.id === file.id); return old ? { ...file, status: old.status } : file }) }
        const exists = current.assets.some((item) => item.id === saved.id)
        return { ...current, assets: exists ? current.assets.map((item) => item.id === saved.id ? merged : item) : [...current.assets, merged] }
      })
      setSelectedAssetId(saved.id); openDetail({ kind: 'asset', id: saved.id })
      showNotice(input.id ? 'Asset actualizado.' : 'Asset agregado.', 'success')
      return saved
    })
  }
  const handleSaveBase = async (input: BaseInput): Promise<AvatarBase> => {
    if (!requireAdminMode()) throw new Error('El modo administrador no está activo.')
    return runAction('save-base', async () => {
      const saved = await window.library.saveBase(input)
      setData((current) => {
        if (!current) return current
        const previous = current.bases.find((item) => item.id === saved.id)
        const merged: AvatarBase = { ...saved, files: saved.files.map((file) => { const old = previous?.files.find((item) => item.id === file.id); return old ? { ...file, status: old.status } : file }) }
        const exists = current.bases.some((item) => item.id === saved.id)
        return { ...current, bases: exists ? current.bases.map((item) => item.id === saved.id ? merged : item) : [...current.bases, merged], assets: current.assets.map((asset) => ({ ...asset, bases: asset.bases.map((base) => base.id === saved.id ? merged : base) })) }
      })
      openDetail({ kind: 'base', id: saved.id })
      showNotice(input.id ? 'Base actualizada.' : 'Base agregada.', 'success')
      return saved
    })
  }
  const handleSaveAssetImages = async (assetId: number, selections: AssetPreviewSelection[]) => {
    if (!requireAdminMode()) throw new Error('El modo administrador no está activo.')
    for (let index = 0; index < selections.length; index += 1) {
      const selection = selections[index]
      if (index === 0) await window.library.setAssetPreview(assetId, selection)
      else await window.library.addAssetGalleryImage(assetId, selection)
    }
    await refresh()
    showNotice(`${selections.length} imagen(es) agregada(s) al asset.`, 'success')
  }
  const handleSaveBaseImages = async (baseId: number, selections: AssetPreviewSelection[]) => {
    if (!requireAdminMode()) throw new Error('El modo administrador no está activo.')
    for (let index = 0; index < selections.length; index += 1) {
      const selection = selections[index]
      if (index === 0) await window.library.setBasePreview(baseId, selection)
      else await window.library.addBaseGalleryImage(baseId, selection)
    }
    await refresh()
    showNotice(`${selections.length} imagen(es) agregada(s) a la base.`, 'success')
  }
  const handleBoothImport = async (input: BoothImportInput): Promise<BoothImportResult> => {
    if (!requireAdminMode()) throw new Error('Activa el modo administrador para importar desde BOOTH.')
    return runAction('booth-import', async () => {
      const result = await window.library.importBoothProduct(input)
      await refresh()
      setScreen('home')
      setActiveBase(null)
      setIncludeBaseRequirements(false)
      setActiveCategory(null)
      setCategoryFilter('all')
      setCreatorFilter('all')
      setQuery('')
      setDetailStack([])
      if (result.kind === 'asset') openDetail({ kind: 'asset', id: result.id })
      else openDetail({ kind: 'base', id: result.id })
      const imageMessage = result.imagesImported > 0
        ? `Se guardaron ${result.imagesImported} imágenes.`
        : 'No se pudieron guardar imágenes; puedes agregarlas manualmente.'
      const message = `Ficha importada: ${result.name}. ${imageMessage} El archivo descargable se añade por separado.`
      showNotice(message, result.imagesImported > 0 ? 'success' : 'info')
      if (result.imageWarnings.length) console.warn('Advertencias al importar imágenes de BOOTH:', result.imageWarnings)
      return result
    })
  }
  const handleDelete = async (asset: Asset) => { if (!requireAdminMode()) return; setDeleteConfirm({ kind: 'asset', id: asset.id, name: asset.name }) }
  const handleDeleteBase = async (base: AvatarBase) => { if (!requireAdminMode()) return; setDeleteConfirm({ kind: 'base', id: base.id, name: base.name }) }
  const confirmDelete = async () => {
    const target = deleteConfirm
    if (!target || !requireAdminMode()) return
    setDeleteConfirm(null)
    await runAction(`delete:${target.kind}:${target.id}`, async () => {
      if (target.kind === 'asset') {
        await window.library.deleteAsset(target.id)
        if (detail?.kind === 'asset' && detail.id === target.id) clearDetail()
        showNotice('Asset eliminado del catálogo. Los archivos físicos se conservaron.', 'success')
      } else {
        await window.library.deleteBase(target.id)
        if (detail?.kind === 'base' && detail.id === target.id) clearDetail()
        if (activeBase === target.id) { setActiveBase(null); setIncludeBaseRequirements(false) }
        showNotice('Base eliminada del catálogo. Los archivos físicos se conservaron.', 'success')
      }
      await refresh()
    })
  }
  const requestImageRemoval = (kind: 'asset' | 'base', id: number, name: string, previewKey: string) => {
    if (!requireAdminMode()) return
    setImageDeleteTarget({ kind, id, name, previewKey })
  }
  const confirmImageRemoval = async () => {
    const target = imageDeleteTarget
    if (!target || !requireAdminMode()) return
    setImageDeleteTarget(null)
    await runAction(`remove-image:${target.kind}:${target.id}`, async () => {
      if (target.kind === 'asset') await window.library.removeAssetGalleryImage(target.id, target.previewKey)
      else await window.library.removeBaseGalleryImage(target.id, target.previewKey)
      await refresh()
      showNotice('Imagen quitada de la ficha.', 'success')
    })
  }
  const moveItem = <T extends { id: number }>(items: T[], targetId: number, sourceId: number): T[] => { const next = [...items]; const from = next.findIndex((item) => item.id === sourceId); const to = next.findIndex((item) => item.id === targetId); if (from < 0 || to < 0 || from === to) return next; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); return next }
  const canReorderAssets = adminMode && sort === 'manual' && screen === 'home' && activeBase === null && !query.trim() && categoryFilter === 'all' && creatorFilter === 'all'
  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = []
    if (screen === 'favorites') chips.push({ key: 'favorites', label: 'Favoritos', clear: () => setScreen('home') })
    if (screen === 'bases') chips.push({ key: 'models', label: 'Bases', clear: () => setScreen('home') })
    if (screen === 'category' && activeCategory) chips.push({ key: 'category-section', label: `Sección: ${categoryDisplayName(activeCategory)}`, clear: () => { setScreen('home'); setActiveCategory(null) } })
    if (activeBase !== null) chips.push({ key: 'base', label: `Modelo: ${bases.find((base) => base.id === activeBase)?.name ?? 'Seleccionado'}`, clear: () => { setActiveBase(null); setIncludeBaseRequirements(false) } })
    if (categoryFilter !== 'all') chips.push({ key: 'category', label: `Categoría: ${categoryDisplayName(categoryFilter)}`, clear: () => setCategoryFilter('all') })
    if (activeBase !== null && includeBaseRequirements) chips.push({ key: 'base-requirements', label: 'Incluyendo requisitos obligatorios', clear: () => setIncludeBaseRequirements(false) })
    if (creatorFilter !== 'all') chips.push({ key: 'creator', label: `Creador: ${creatorFilter}`, clear: () => setCreatorFilter('all') })
    if (query.trim()) chips.push({ key: 'query', label: `Búsqueda: “${query.trim()}”`, clear: () => setQuery('') })
    return chips
  }, [screen, activeBase, activeCategory, bases, categoryFilter, creatorFilter, query, includeBaseRequirements])
  const clearAllFilters = () => { setScreen('home'); setActiveBase(null); setIncludeBaseRequirements(false); setActiveCategory(null); setCategoryFilter('all'); setCreatorFilter('all'); setQuery('') }
  const exploreAssetsForBase = (baseId: number) => {
    clearDetail()
    setScreen('home')
    setActiveBase(baseId)
    setIncludeBaseRequirements(false)
    setActiveCategory(null)
    setCategoryFilter('all')
    setCreatorFilter('all')
    setQuery('')
    setSort('recent')
  }
  const handleAssetDrop = async (targetId: number, sourceId: number) => { if (!canReorderAssets || sourceId === targetId) return; const ordered = moveItem(assets, targetId, sourceId); await runAction('reorder-assets', async () => { await window.library.reorderAssets(ordered.map((item) => item.id)); await refresh(); showNotice('Orden de assets guardado.', 'success') }); setDraggingAssetId(null) }
  const handleBaseDrop = async (targetId: number, sourceId: number) => { if (!adminMode || screen !== 'bases' || sourceId === targetId) return; const ordered = moveItem(bases, targetId, sourceId); await runAction('reorder-bases', async () => { await window.library.reorderBases(ordered.map((item) => item.id)); await refresh(); showNotice('Orden de bases guardado.', 'success') }); setDraggingBaseId(null) }
  const handleToggleFavorite = async (assetId: number) => { await runAction(`favorite:${assetId}`, async () => { await window.library.toggleFavorite(assetId); await refresh() }) }
  const handleImport = async (assetId: number) => { if (!requireAdminMode()) return; await runAction(`import:${assetId}`, async () => { const result = await window.library.importFile(assetId); if (result) { await refresh(); showNotice(result.status === 'available' ? 'Archivo importado.' : 'El archivo se registró, pero el disco no está disponible.', result.status === 'available' ? 'success' : 'info') } }) }
  const handleBaseImport = async (baseId: number) => { if (!requireAdminMode()) return; await runAction(`base-import:${baseId}`, async () => { const result = await window.library.importBaseFile(baseId); if (result) { await refresh(); showNotice(result.status === 'available' ? 'Archivo de base importado.' : 'El archivo se registró, pero el disco no está disponible.', result.status === 'available' ? 'success' : 'info') } }) }
  const handlePreview = async (assetId: number) => { if (!requireAdminMode()) return; await runAction(`preview:${assetId}`, async () => { const selection = await window.library.choosePreviewFile(); if (!selection) return; await window.library.setAssetPreview(assetId, selection); await refresh(); showNotice('Portada del catálogo actualizada.', 'success') }) }
  const handleBasePreview = async (baseId: number) => { if (!requireAdminMode()) return; await runAction(`base-preview:${baseId}`, async () => { const selection = await window.library.choosePreviewFile(); if (!selection) return; await window.library.setBasePreview(baseId, selection); await refresh(); showNotice('Portada de la base actualizada.', 'success') }) }
  const handleAddAssetGalleryImage = async (assetId: number) => { if (!requireAdminMode()) return; await runAction(`gallery-image:${assetId}`, async () => { const selection = await window.library.choosePreviewFile(); if (!selection) return; await window.library.addAssetGalleryImage(assetId, selection); await refresh(); showNotice('Imagen añadida a la galería.', 'success') }) }
  const handleAddBaseGalleryImage = async (baseId: number) => { if (!requireAdminMode()) return; await runAction(`base-gallery-image:${baseId}`, async () => { const selection = await window.library.choosePreviewFile(); if (!selection) return; await window.library.addBaseGalleryImage(baseId, selection); await refresh(); showNotice('Imagen añadida a la galería de la base.', 'success') }) }
  const handleDownload = async (assetId: number) => { await runAction(`download:${assetId}`, async () => { await window.library.startDownload(assetId); clearDetail(); setScreen('downloads'); showNotice('Descarga iniciada. Puedes seguir navegando mientras continúa.', 'info'); await refresh() }) }
  const handleBaseDownload = async (baseId: number) => { await runAction(`base-download:${baseId}`, async () => { await window.library.startBaseDownload(baseId); clearDetail(); setScreen('downloads'); showNotice('Descarga de base iniciada. Puedes seguir navegando mientras continúa.', 'info'); await refresh() }) }
  const handleCancelDownload = async (downloadId: number) => { await runAction(`cancel-download:${downloadId}`, async () => { await window.library.cancelDownload(downloadId); await refresh(); showNotice('Solicitud de cancelación enviada.', 'info') }) }
  const handleRetryDownload = async (download: DownloadRecord) => { await runAction(`retry-download:${download.id}`, async () => { if (download.assetId !== null) await window.library.startDownload(download.assetId); else if (download.baseId !== null) await window.library.startBaseDownload(download.baseId); else throw new Error('No se puede identificar el elemento original.'); clearDetail(); setScreen('downloads'); await refresh(); showNotice('Descarga reintentada.', 'success') }) }
  const handleOpenDownloadDestination = async (destination: string) => { try { await window.library.openDownloadDestination(destination) } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo abrir la carpeta.', 'error') } }
  const handleRevealFile = async (fileId: number) => { try { await window.library.revealFile(fileId) } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo mostrar el archivo.', 'error') } }
  const handleOpenExternal = async (url: string) => { try { await window.library.openExternal(url) } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo abrir el enlace.', 'error') } }
  const handleChooseFolder = async () => {
    await runAction('choose-folder', async () => {
      const result = await window.library.chooseLibraryFolder()
      if (!result) return
      await refresh()
      const missingFiles = result.skippedMissingFiles ? `${result.skippedMissingFiles} archivos originales no estaban disponibles` : ''
      const missingPreviews = result.skippedMissingPreviews ? `${result.skippedMissingPreviews} imágenes no estaban disponibles` : ''
      const missingParts = [missingFiles, missingPreviews].filter(Boolean)
      const missing = missingParts.length ? ` No se movieron ${missingParts.join(' y ')}; se conservaron sus referencias anteriores.` : ''
      const message = `Ubicación actualizada: ${result.migratedFiles} archivos y ${result.migratedPreviews} imágenes copiadas (${formatBytes(result.copiedBytes)}). La carpeta anterior se conservó como respaldo.${missing}`
      showNotice(message, missingParts.length ? 'info' : 'success')
    })
  }
  const handleRescan = async () => { await runAction('rescan', async () => { const status = await window.library.refreshStorage(); setStorageStatus(status); await refresh(); showNotice(status.connected ? 'Biblioteca verificada.' : 'La carpeta configurada no está disponible ahora mismo.', status.connected ? 'success' : 'info') }) }
  const handleOpenFolder = async () => { try { await window.library.openLibraryFolder() } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo abrir la carpeta.', 'error') } }
  const handleChooseDownloadFolder = async () => { await runAction('choose-download-folder', async () => { const selected = await window.library.chooseDownloadFolder(); if (!selected) return; await refresh(); showNotice(`Las próximas descargas se guardarán en: ${selected}`, 'success') }) }
  const handleOpenDownloadFolder = async () => { try { await window.library.openDownloadFolder() } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo abrir la carpeta de descargas.', 'error') } }
  const handleChooseThemeBackground = async () => { try { const selected = await window.library.chooseThemeBackground(); if (selected) { setAppearance((current) => ({ ...current, backgroundImage: selected })); showNotice('Fondo personalizado aplicado.', 'success') } } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo aplicar el fondo.', 'error') } }
  const handleClearThemeBackground = async () => { try { await window.library.clearThemeBackground(); setAppearance((current) => ({ ...current, backgroundImage: null })); showNotice('Fondo personalizado eliminado.', 'success') } catch (error) { showNotice(error instanceof Error ? error.message : 'No se pudo quitar el fondo.', 'error') } }
  const handleSaveGemini = async (apiKey: string, model: string) => { await runAction('save-gemini', async () => { await window.library.saveGeminiConfig({ apiKey: apiKey.trim() || undefined, model }); await refresh(); showNotice('Configuración de Gemini guardada.', 'success') }) }
  const handleTestGemini = async (): Promise<GeminiConnectionResult> => runAction('test-gemini', async () => { const result = await window.library.testGeminiConnection(); showNotice(result.message, result.reachable ? 'success' : 'error'); return result })
  const handleRemoveGemini = async () => { await runAction('remove-gemini-key', async () => { await window.library.removeGeminiApiKey(); await refresh(); showNotice('API Key de Gemini eliminada.', 'success') }) }
  const handleToggleAdminMode = async (enabled: boolean) => {
    await runAction('toggle-admin-mode', async () => {
      await window.library.updateSettings({ adminMode: enabled })
      await refresh()
      showNotice(enabled ? 'Modo administrador activado.' : 'Modo administrador desactivado.', 'success')
    })
  }
  if (loading || !data) {
    return <div className="loading-shell atlas-loading"><div className="loading-mark atlas-loading-mark"><img src={appIcon} alt="" draggable={false} /></div><LoaderCircle className="spin" size={26} /><p className="loading-text">Iniciando biblioteca...</p></div>
  }

  const detailAsset = detail?.kind === 'asset' ? assets.find((a) => a.id === detail.id) ?? null : null
  const detailBase = detail?.kind === 'base' ? bases.find((b) => b.id === detail.id) ?? null : null
  const detailOriginLabel = detailEntry?.originLabel ?? 'Biblioteca'
  const detailBackLabel = `Volver a ${detailOriginLabel}`

  const isDetail = detail !== null
  return <div className={`app-shell atlas-theme ${isDetail ? 'immersive' : ''}`} data-theme={appearance.theme} data-skin={appearance.preset} data-density={appearance.density} data-radius={appearance.radius} data-motion={appearance.animations ? 'on' : 'off'} style={{ '--accent-color': ACCENT_PRESETS[appearance.accent].color, '--accent-rgb': ACCENT_PRESETS[appearance.accent].rgb, '--accent-on': ACCENT_PRESETS[appearance.accent].onAccent, '--theme-background-blur': `${appearance.backgroundBlur}px` } as CSSProperties}>
    {appearance.backgroundImage && <div className="app-theme-background" aria-hidden="true" style={{ backgroundImage: `url("${appearance.backgroundImage}")`, filter: `blur(${appearance.backgroundBlur}px)` }}/>} 
    {appearance.backgroundImage && <div className="app-theme-background-shade" aria-hidden="true" style={{ backgroundColor: appearance.theme === 'light' ? `rgba(234, 238, 250, ${appearance.backgroundDim / 100})` : `rgba(7, 9, 18, ${appearance.backgroundDim / 100})` }}/>} 
    <TitleBar
      screen={screen}
      query={query}
      searchRef={searchInputRef}
      onSearchChange={(value) => {
        setQuery(value)
        if (value.trim() && (screen === 'dashboard' || screen === 'settings' || screen === 'downloads' || screen === 'family')) {
          setScreen('home')
          setActiveBase(null)
          setIncludeBaseRequirements(false)
          setActiveCategory(null)
          clearDetail()
        }
      }}
      onNavigate={(nextScreen) => {
        setScreen(nextScreen)
        setActiveBase(null)
        setIncludeBaseRequirements(false)
        setActiveCategory(null)
        if (nextScreen === 'home') { setCategoryFilter('all'); setCreatorFilter('all') }
        clearDetail()
      }}
      onOpenSettings={() => { setScreen('settings'); clearDetail() }}
      onOpenDownloads={() => { clearDetail(); setScreen('downloads') }}
      onOpenImport={() => setShowImportChooser(true)}
      onRefresh={() => {
        if (refreshInFlightRef.current) return
        refreshInFlightRef.current = true
        void refresh().then(() => showNotice('Biblioteca y archivos locales actualizados.', 'success')).catch((error) => showNotice(error instanceof Error ? error.message : 'No se pudo actualizar la biblioteca.', 'error')).finally(() => { refreshInFlightRef.current = false })
      }}
      downloadsCount={downloads.filter((item) => item.status === 'downloading' || item.status === 'extracting' || item.status === 'queued').length}
      downloadsActive={downloads.some(d=>d.status==='downloading'||d.status==='extracting'||d.status==='queued')}
      downloadsOpen={screen === 'downloads'}
      adminMode={adminMode}
    />
    <div className="workspace stitch-workspace">
      <main className={`main-pane ${isDetail ? 'detail-mode' : ''}`} data-screen={screen}>
        {notice && <div className={`notice glass-panel notice-${notice.tone}`}>{notice.tone === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}<span>{notice.message}</span></div>}

        {detail?.kind === 'asset' && detailAsset ? (
          <div className="catalog-scroll" ref={(n)=>{catalogRef.current=n}}>
            <AssetDetailPage
              asset={detailAsset}
              storage={storageStatus}
              downloads={downloads}
              busy={busyAction}
              adminMode={adminMode}
              onBack={closeDetail}
              backLabel={detailBackLabel}
              breadcrumbLabel={detailOriginLabel}
              onToggleFavorite={() => void handleToggleFavorite(detailAsset.id)}
              onEdit={() => { setEditingAsset(detailAsset); setShowAssetModal(true) }}
              onEditCover={() => setCoverEditor({ kind:'asset', id: detailAsset.id, title: detailAsset.name, src: sourceForKey(detailAsset.previewKey), initial: { offsetX: detailAsset.coverOffsetX||0, offsetY: detailAsset.coverOffsetY||0, scale: detailAsset.coverScale||1 } })}
              onDelete={() => void handleDelete(detailAsset)}
              onAddGalleryImage={() => void handleAddAssetGalleryImage(detailAsset.id)}
              onChooseCover={() => void handlePreview(detailAsset.id)}
              onStartDownload={() => void handleDownload(detailAsset.id)}
              onImportFile={() => void handleImport(detailAsset.id)}
              onOpenExternal={(url) => void handleOpenExternal(url)}
              onOpenBase={(id) => openDetailBase(id)}
              onOpenAsset={(id) => openDetailAsset(id)}
              onFilterCreator={(name) => { clearDetail(); setScreen('home'); setActiveBase(null); setIncludeBaseRequirements(false); setActiveCategory(null); setCategoryFilter('all'); setQuery(''); setCreatorFilter(name); }}
              onRevealFile={handleRevealFile}
              onOpenDestination={handleOpenDownloadDestination}
              onRequestRemoveImage={(previewKey) => requestImageRemoval('asset', detailAsset.id, detailAsset.name, previewKey)}
            />
          </div>
        ) : detail?.kind === 'base' && detailBase ? (
          <div className="catalog-scroll" ref={(n)=>{catalogRef.current=n}}>
            <BaseDetailPage
              base={detailBase}
              assets={assets}
              storage={storageStatus}
              downloads={downloads}
              busy={busyAction}
              adminMode={adminMode}
              onBack={closeDetail}
              backLabel={detailBackLabel}
              breadcrumbLabel={detailOriginLabel}
              onEdit={() => { setEditingBase(detailBase); setShowBaseModal(true) }}
              onEditCover={() => setCoverEditor({ kind:'base', id: detailBase.id, title: detailBase.name, src: sourceForKey(detailBase.previewKey), initial: { offsetX: detailBase.coverOffsetX||0, offsetY: detailBase.coverOffsetY||0, scale: detailBase.coverScale||1 } })}
              onAddGalleryImage={() => void handleAddBaseGalleryImage(detailBase.id)}
              onChooseCover={() => void handleBasePreview(detailBase.id)}
              onOpenExternal={(url) => void handleOpenExternal(url)}
              onOpenAsset={(id) => openDetailAsset(id)}
              onExploreAssets={() => exploreAssetsForBase(detailBase.id)}
              onStartDownload={() => void handleBaseDownload(detailBase.id)}
              onImportFile={() => void handleBaseImport(detailBase.id)}
              onRevealFile={handleRevealFile}
              onOpenDestination={handleOpenDownloadDestination}
              onRequestRemoveImage={(previewKey) => requestImageRemoval('base', detailBase.id, detailBase.name, previewKey)}
            />
          </div>
        ) : screen === 'family' ? (
          <FamilyLibrary assets={assets} bases={bases} onNotice={showNotice} />
        ) : screen === 'downloads' ? (
          <div className="catalog-scroll downloads-page-scroll" ref={(n)=>{ if(detail===null) catalogRef.current=n }}>
            <DownloadsPage
              downloads={downloads}
              assets={assets}
              bases={bases}
              speeds={downloadSpeeds}
              busyAction={busyAction}
              downloadRoot={data.settings.downloadRoot}
              onCancel={(downloadId) => void handleCancelDownload(downloadId)}
              onRetry={(download) => void handleRetryDownload(download)}
              onOpenFolder={(destination) => void handleOpenDownloadDestination(destination)}
              onOpenResource={(download) => { if (download.assetId !== null) openDetailAsset(download.assetId); else if (download.baseId !== null) openDetailBase(download.baseId) }}
              onClear={() => setConfirmClearHistory(true)}
            />
          </div>
        ) : screen === 'booth' ? (
          <div className="catalog-scroll booth-explorer-scroll" ref={(n)=>{ if(detail===null) catalogRef.current=n }}>
            <BoothExplorerPage
              adminMode={adminMode}
              onOpenExternal={(url) => void handleOpenExternal(url)}
              onImportProduct={(url) => { setBoothInitialUrl(url); setShowBoothImportModal(true) }}
            />
          </div>
        ) : screen === 'dashboard' ? (
          <HomeDashboard
            assets={assets}
            downloads={downloads}
            storage={storageStatus}
            adminMode={adminMode}
            onBrowse={() => { setScreen('home'); setActiveBase(null); setIncludeBaseRequirements(false); setActiveCategory(null); clearDetail() }}
            onOpenFavorites={() => { setScreen('favorites'); setActiveCategory(null); clearDetail() }}
            onOpenDownloads={() => { clearDetail(); setScreen('downloads') }}
            onOpenImport={() => setShowImportChooser(true)}
            onOpenAsset={openDetailAsset}
            onOpenBooth={() => { setScreen('booth'); setActiveBase(null); setIncludeBaseRequirements(false); setActiveCategory(null); clearDetail() }}
            onOpenExternal={(url) => void handleOpenExternal(url)}
          />
        ) : screen === 'settings' ? (
          <div className="catalog-scroll" ref={(n)=>{ if(detail===null) catalogRef.current=n }}>
            <header className="main-header"><div><div className="eyebrow">CONFIGURACIÓN</div><h1>Ajustes</h1><p className="header-sub">Preferencias, almacenamiento local y mantenimiento del catálogo.</p></div></header>
            <div className="settings-page settings-page-v3">
              <SettingsNav />
              <AppearanceSettingsPanel value={appearance} onChange={setAppearance} sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed((current) => !current)} onChooseBackground={handleChooseThemeBackground} onClearBackground={handleClearThemeBackground} />
              <section className="settings-card content-safety-settings-card">
                <div className="settings-card-header"><ShieldCheck size={19} /><div><h3>Contenido y seguridad</h3><p>El catálogo integrado de BOOTH mantiene un filtro de publicaciones aptas para todas las edades.</p></div><span className="content-safety-status">Activo</span></div>
                <div className="content-safety-settings-body">
                  <div><strong>Filtro de contenido restringido</strong><span>Las publicaciones que BOOTH identifica como R-18, adultas o con señales claras de contenido restringido se excluyen de los resultados, sus portadas y la importación directa.</span></div>
                  <div><strong>Comprobación de publicaciones</strong><span>También se revisan las etiquetas y los metadatos públicos disponibles. Si la clasificación no puede confirmarse, no se presenta como contenido apto.</span></div>
                </div>
              </section>
              <section className={`settings-card admin-mode-card settings-card-admin-v3 ${adminMode ? 'is-enabled' : ''}`}>
                <div className="settings-card-header"><ShieldCheck size={19} /><div><h3>Modo administrador</h3><p>Activa las herramientas para agregar, editar y organizar bases, assets, portadas y galerías. Desactivado, la biblioteca queda en modo de consulta y descarga.</p></div></div>
                <div className="admin-mode-control">
                  <div className="admin-mode-state"><span className={`admin-mode-dot ${adminMode ? 'active' : ''}`} /><strong>{adminMode ? 'Modo administrador activo' : 'Modo usuario activo'}</strong><small>{adminMode ? 'Las herramientas de administración están visibles.' : 'Las herramientas de edición permanecen ocultas.'}</small></div>
                  <button type="button" role="switch" aria-checked={adminMode} className={`admin-mode-switch ${adminMode ? 'active' : ''}`} onClick={() => void handleToggleAdminMode(!adminMode)} disabled={busyAction === 'toggle-admin-mode'} aria-label="Activar o desactivar modo administrador"><span /></button>
                </div>
              </section>

              <section className="settings-card settings-card-storage-v3 library-storage-manager">
                <div className="settings-card-header"><HardDrive size={18} /><div><h3>Ubicación de la biblioteca</h3><p>Centraliza aquí los archivos originales de tus Assets y Bases, portadas y galerías. Al cambiar la ubicación, Atlas copia los elementos y verifica sus hashes antes de actualizar las rutas.</p></div></div>
                <div className="settings-row"><div className="library-storage-path"><div className="settings-label">Carpeta de contenido</div><div className="settings-value">{storageStatus?.rootPath ?? '—'}</div></div><div className="settings-actions"><button className="secondary-button" onClick={() => void handleChooseFolder()} disabled={busyAction==='choose-folder'}>{busyAction==='choose-folder' ? 'Copiando biblioteca…' : 'Cambiar ubicación'}</button><button className="ghost-button" onClick={() => void handleOpenFolder()}>Abrir carpeta</button><button className="ghost-button" onClick={() => void handleRescan()} disabled={busyAction==='rescan'}><RefreshCw size={14} /> Verificar</button></div></div>
                <div className="library-storage-layout">
                  <div><strong>objects/</strong><span>Archivos originales y descargas de Assets/Bases</span></div>
                  <div><strong>previews/</strong><span>Portadas y galerías</span></div>
                  <div><strong>.incoming/</strong><span>Descargas temporales</span></div>
                  <div><strong>backups/ · exports/</strong><span>Copias locales y exportaciones del catálogo</span></div>
                </div>
                <div className="settings-hint">Estado: <strong>{storageStatus?.connected ? 'Conectado' : 'Sin acceso'}</strong>{storageStatus?.freeBytes != null ? ` · ${formatBytes(storageStatus.freeBytes)} libres` : ''} · {storageStatus?.fileCount ?? 0} archivos registrados. El catálogo y las claves cifradas permanecen en este PC para que la app pueda abrir incluso si desconectas la unidad.</div>
              </section>

              <BackupCard />
              <section className="settings-card download-destination-card">
                <div className="settings-card-header"><Download size={18} /><div><h3>Destino de descargas e instalaciones</h3><p>Los archivos ZIP se extraen automáticamente. Cada asset o base tendrá su propia carpeta y el ZIP temporal se eliminará cuando la extracción termine correctamente.</p></div></div>
                <div className="settings-row"><div className="library-storage-path"><div className="settings-label">Carpeta de destino</div><div className="settings-value">{data.settings.downloadRoot || 'Documentos/VRChatDownloads'}</div></div><div className="settings-actions"><button className="secondary-button" onClick={() => void handleChooseDownloadFolder()}>Cambiar destino</button><button className="ghost-button" onClick={() => void handleOpenDownloadFolder()}><FolderOpen size={14}/> Abrir carpeta</button></div></div>
                <div className="settings-hint">Cada descarga crea una carpeta independiente. Atlas verifica la carpeta y el archivo principal automáticamente; si los eliminas, el recurso vuelve a ofrecer la descarga. También puedes forzar la comprobación con F5. Si un ZIP no puede extraerse, se conserva para evitar perder el archivo.</div>
              </section>

              <section className="settings-card gemini-settings-card settings-card-gemini-v3">
                <div className="settings-card-header"><Sparkles size={19} /><div><h3>Gemini AI</h3><p>Analiza páginas públicas de assets, sugiere metadatos y prepara fichas editables antes de importarlas.</p></div></div>
                <GeminiSettingsPanel configured={data.settings.geminiConfigured} initialModel={data.settings.geminiModel} secureStorageAvailable={data.settings.geminiSecureStorageAvailable} storageBackend={data.settings.geminiStorageBackend} busy={busyAction === 'save-gemini' || busyAction === 'test-gemini' || busyAction === 'remove-gemini-key'} onSave={handleSaveGemini} onTest={handleTestGemini} onRemove={handleRemoveGemini} />
              </section>

            </div>
          </div>
        ) : screen === 'bases' ? (
          <div className="catalog-scroll bases-marketplace-page" ref={(n)=>{ if(detail===null) catalogRef.current=n }}>
            <header className="main-header bases-marketplace-header">
              <div><div className="eyebrow">BIBLIOTECA PERSONAL · BASES</div><h1>Bases</h1><p className="header-sub">Catálogo independiente de modelos base de avatar. Sus Assets compatibles se administran en la sección Assets y permanecen vinculados a esta ficha.</p></div>
              <div className="header-actions"><span className="catalog-total-label">{visibleBases.length} de {bases.length} bases</span>{adminMode && <button type="button" className="primary-button" onClick={() => { setEditingBase(null); setManualSourceUrl(''); setShowBaseModal(true) }}><Plus size={15}/> Agregar base</button>}</div>
            </header>
            <nav className="library-type-tabs library-type-switcher" aria-label="Tipo de contenido de la biblioteca">
              <button type="button" onClick={() => { setScreen('home'); clearDetail() }}>Assets <small>{assets.length}</small></button>
              <button type="button" className="active" aria-current="page">Bases <small>{bases.length}</small></button>
            </nav>
            <section className="bases-catalog-toolbar glass-panel" aria-label="Buscar y filtrar bases">
              <label className="booth-explorer-search-field bases-search-field">
                <Search size={15}/>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar bases por nombre o creador…" aria-label="Buscar bases por nombre o creador" />
                {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda"><X size={13}/></button>}
              </label>
              <div className="bases-catalog-controls">
                <nav className="booth-catalog-tabs bases-status-tabs" aria-label="Filtrar bases por estado">
                  <button type="button" className={baseAvailabilityFilter === 'all' ? 'active' : ''} onClick={() => setBaseAvailabilityFilter('all')} aria-pressed={baseAvailabilityFilter === 'all'}>Todas <small>{bases.length}</small></button>
                  <button type="button" className={baseAvailabilityFilter === 'installed' ? 'active' : ''} onClick={() => setBaseAvailabilityFilter('installed')} aria-pressed={baseAvailabilityFilter === 'installed'}>Instaladas <small>{installedBasesCount}</small></button>
                  <button type="button" className={baseAvailabilityFilter === 'pending' ? 'active' : ''} onClick={() => setBaseAvailabilityFilter('pending')} aria-pressed={baseAvailabilityFilter === 'pending'}>Sin instalar <small>{bases.length - installedBasesCount}</small></button>
                </nav>
                <label className="booth-explorer-select bases-sort-select"><span>Ordenar</span><select value={baseSort} onChange={(event) => setBaseSort(event.target.value as BaseSortMode)}><option value="manual">Orden original</option><option value="recent">Más recientes</option><option value="name">Nombre</option><option value="creator">Creador</option></select></label>
                <span className="bases-catalog-results">{visibleBases.length} resultados</span>
              </div>
            </section>
            <div className="catalog-pane bases-catalog-pane bases-marketplace-pane">
              {visibleBases.length === 0 ? (
                <div className="empty-state"><Package size={42} /><h3>{bases.length === 0 ? 'No hay bases todavía' : 'No encontramos bases'}</h3><p>{bases.length === 0 ? (adminMode ? 'Registra la primera base para agrupar los assets compatibles.' : 'Las bases disponibles en tu biblioteca aparecerán aquí.') : 'Prueba con otro nombre o cambia el filtro de estado.'}</p>{bases.length > 0 && (query || baseAvailabilityFilter !== 'all') && <button type="button" className="secondary-button" onClick={() => { setQuery(''); setBaseAvailabilityFilter('all') }}>Limpiar filtros</button>}{adminMode && bases.length === 0 && <button type="button" className="primary-button" onClick={() => { setEditingBase(null); setManualSourceUrl(''); setShowBaseModal(true) }}><Plus size={16} /> Crear base</button>}</div>
              ) : (
                <>
                  <div className={`bases-grid bases-marketplace-grid ${adminMode ? 'admin-sort-enabled' : ''}`}>
                    {visibleBases.map((base) => <BaseCard key={base.id} base={base} storage={storageStatus} downloads={downloads} onOpen={() => openDetailBase(base.id)} draggable={adminMode && baseSort === 'manual' && baseAvailabilityFilter === 'all' && !query.trim()} dragging={draggingBaseId === base.id} onDragStart={setDraggingBaseId} onDragEnd={() => setDraggingBaseId(null)} onDrop={handleBaseDrop} onContextMenu={(event, id) => { if (!adminMode) return; event.preventDefault(); const item = bases.find((entry) => entry.id === id); if (item) setCatalogContextMenu({ x: event.clientX, y: event.clientY, kind: 'base', id, name: item.name }) }} onMenu={adminMode ? (event, id) => { event.preventDefault(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); const item = bases.find((entry) => entry.id === id); if (item) setCatalogContextMenu({ x: rect.left, y: rect.bottom + 4, kind: 'base', id, name: item.name }) } : undefined} />)}
                  </div>
                  {adminMode && baseSort === 'manual' && baseAvailabilityFilter === 'all' && !query.trim() && <div className="catalog-order-hint">Usa «•••» para administrar las bases. Arrastra las portadas para cambiar el orden.</div>}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="catalog-scroll" ref={(n)=>{ if(detail===null) catalogRef.current=n }}>
            <header className="main-header">
              <div>
                <div className="eyebrow">{screen === 'favorites' ? 'COLECCIÓN PERSONAL' : activeBaseName ? `ASSETS COMPATIBLES · ${activeBaseName}` : 'BIBLIOTECA PERSONAL · ASSETS'}</div>
                <h1>{screen === 'home' && activeBase === null ? 'Assets' : currentTitle}</h1>
                <p className="header-sub">{screen === 'favorites' ? 'Tus recursos favoritos, con los mismos filtros y acciones del catálogo.' : activeBaseName ? `Aquí solo aparecen Assets vinculados a ${activeBaseName}. La ficha de esa Base se encuentra en la sección Bases.` : 'Catálogo independiente de ropa, complementos y recursos. Cada Asset puede vincularse a una o varias Bases compatibles.'}</p>
              </div>
              <div className="header-actions">
                {adminMode && <button className="primary-button" onClick={() => { setEditingAsset(null); setShowAssetModal(true) }}><Plus size={16} /> Agregar asset</button>}
              </div>
            </header>
            {(screen === 'home' || screen === 'category') && <nav className="library-type-tabs library-type-switcher" aria-label="Tipo de contenido de la biblioteca">
              <button type="button" className="active" aria-current="page">Assets <small>{assets.length}</small></button>
              <button type="button" onClick={() => { setScreen('bases'); clearDetail() }}>Bases <small>{bases.length}</small></button>
            </nav>}

            <div className="catalog-pane">
              {screen === 'home' && <section className={`avatar-assets-scope avatar-assets-picker glass-panel ${selectedAvatarBase ? 'has-avatar-selection' : ''}`} aria-label="Filtrar biblioteca por avatar">
                <div className="avatar-assets-scope-main">
                  <span className="avatar-assets-cover" style={selectedAvatarBase && sourceForKey(selectedAvatarBase.previewKey).kind === 'gradient' ? { background: sourceForKey(selectedAvatarBase.previewKey).value } : undefined}>
                    {selectedAvatarBase && sourceForKey(selectedAvatarBase.previewKey).kind === 'image' ? <img src={sourceForKey(selectedAvatarBase.previewKey).value} alt=""/> : <User size={20}/>}
                  </span>
                  <div>
                    <span className="avatar-assets-eyebrow">EXPLORAR POR AVATAR</span>
                    <h2>{selectedAvatarBase?.name ?? 'Todos los avatares'}</h2>
                    <p>{selectedAvatarBase ? ((selectedAvatarScope?.compatibleAssets.length ?? 0) > 0 ? `${selectedAvatarScope?.compatibleAssets.length ?? 0} Asset(s) compatibles · ${selectedAvatarScope?.requiredAssets.length ?? 0} requisito(s) obligatorio(s) detectado(s).` : 'Todavía no hay Assets vinculados a esta Base. Su ficha y sus datos están disponibles en la sección Bases.') : 'Selecciona una Base para ver únicamente los Assets vinculados como compatibles.'}</p>
                  </div>
                </div>
                <div className="avatar-assets-scope-controls avatar-assets-picker-controls">
                  <label className="avatar-base-select-field">
                    <span>Modelo de avatar</span>
                    <select
                      aria-label="Seleccionar modelo de avatar para filtrar assets"
                      value={activeBase === null ? '' : String(activeBase)}
                      onChange={(event) => {
                        const value = event.target.value
                        const nextBaseId = value ? Number(value) : null
                        if (nextBaseId !== null && (!Number.isInteger(nextBaseId) || !bases.some((base) => base.id === nextBaseId))) return
                        setActiveBase(nextBaseId)
                        setIncludeBaseRequirements(false)
                        setActiveCategory(null)
                        setCategoryFilter('all')
                        setCreatorFilter('all')
                        setQuery('')
                        setSort('recent')
                      }}
                    >
                      <option value="">Todos los avatares</option>
                      {bases.map((base) => <option key={base.id} value={String(base.id)}>{base.name}</option>)}
                    </select>
                  </label>
                  {selectedAvatarBase && <label className="avatar-requirements-toggle" title="Incluye recursos de la biblioteca identificados como requisitos obligatorios del avatar o de sus complementos.">
                    <input type="checkbox" checked={includeBaseRequirements} onChange={(event) => setIncludeBaseRequirements(event.target.checked)} disabled={(selectedAvatarScope?.requiredAssets.length ?? 0) === 0}/>
                    <span><strong>Incluir requisitos obligatorios</strong><small>{selectedAvatarScope?.requiredAssets.length ?? 0} recurso(s) detectado(s)</small></span>
                  </label>}
                </div>
              </section>}
              <div className="asset-category-filter" role="group" aria-label="Filtrar assets por categoría">
                <button type="button" className={`asset-category-chip ${categoryFilter === 'all' ? 'active' : ''}`} aria-pressed={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}><span>Todos</span><small>{categoryTotal}</small></button>
                {ASSET_CATEGORY_OPTIONS.map((category) => <button type="button" key={category} className={`asset-category-chip ${categoryFilter === category ? 'active' : ''}`} aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(category)}><span>{categoryDisplayName(category)}</span><small>{categoryCounts[category] ?? 0}</small></button>)}
              </div>
              {activeFilters.length > 0 && <div className="active-filter-row" role="group" aria-label="Filtros activos">
                <span className="active-filter-label">Filtros activos</span>
                {activeFilters.map((chip) => <button key={chip.key} type="button" className="active-filter-chip" onClick={chip.clear} title={`Quitar filtro: ${chip.label}`}><span>{chip.label}</span><X size={12} /></button>)}
                <button type="button" className="active-filter-clear" onClick={clearAllFilters}>Limpiar todo</button>
              </div>}
              <div className="toolbar catalog-toolbar-v2">
                <label className="catalog-search-field"><Search size={15} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o creador…" aria-label="Buscar recursos" />{query && <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda"><X size={14} /></button>}</label>
                <select aria-label="Filtrar por creador" value={creatorFilter} onChange={(e)=>setCreatorFilter(e.target.value)}><option value="all">Todos los creadores</option>{creators.map((c)=><option key={c} value={c}>{c}</option>)}</select>
                <select aria-label="Ordenar recursos" value={sort} onChange={(e)=>setSort(e.target.value as SortMode)}><option value="recent">Más recientes</option><option value="name">Nombre</option><option value="creator">Creador</option>{adminMode && <option value="manual">Orden manual</option>}</select>
                <div className="toolbar-results"><span>{visibleAssets.length} resultados</span></div>
              </div>

              {visibleAssets.length === 0 ? (
                <div className="empty-state"><Package size={42} /><h3>{selectedAvatarBase ? ((selectedAvatarScope?.compatibleAssets.length ?? 0) === 0 && (selectedAvatarScope?.requiredAssets.length ?? 0) > 0 && !includeBaseRequirements ? `Requisitos separados para ${selectedAvatarBase.name}` : (selectedAvatarScope?.compatibleAssets.length ?? 0) === 0 ? `Todavía no hay complementos para ${selectedAvatarBase.name}` : 'No hay recursos que coincidan con los filtros') : 'No hay recursos para mostrar'}</h3><p>{selectedAvatarBase ? ((selectedAvatarScope?.compatibleAssets.length ?? 0) === 0 && (selectedAvatarScope?.requiredAssets.length ?? 0) > 0 && !includeBaseRequirements ? `Hay ${selectedAvatarScope?.requiredAssets.length ?? 0} requisito(s) obligatorio(s) registrado(s). Activa «Incluir requisitos obligatorios» para verlos.` : (selectedAvatarScope?.compatibleAssets.length ?? 0) === 0 ? (adminMode ? `Añade un asset y quedará asociado a ${selectedAvatarBase.name}, o selecciona otro avatar.` : 'Selecciona otro avatar o consulta la biblioteca completa.') : 'Prueba otra categoría, búsqueda o creador.') : adminMode ? 'Cambia los filtros o agrega un recurso nuevo desde el modo administrador.' : 'Prueba otra búsqueda o cambia los filtros de categoría y creador.'}</p></div>
              ) : (
                <>
                  <div className="asset-browser-workbench">
                  <div className={`assets-grid ${canReorderAssets ? 'admin-sort-enabled' : ''}`}>
                    {visibleAssets.map((asset) => <AssetCard key={asset.id} asset={asset} storage={storageStatus} downloads={downloads} selected={selectedAssetId===asset.id} onOpen={() => { if (document.documentElement.dataset.layout === 'explorador') setSelectedAssetId(asset.id); else openDetailAsset(asset.id) }} onToggleFavorite={() => void handleToggleFavorite(asset.id)} draggable={canReorderAssets} dragging={draggingAssetId === asset.id} onDragStart={setDraggingAssetId} onDragEnd={() => setDraggingAssetId(null)} onDrop={handleAssetDrop} onContextMenu={(event, id) => { if (!adminMode) return; event.preventDefault(); const item = assets.find((entry) => entry.id === id); if (item) setCatalogContextMenu({ x: event.clientX, y: event.clientY, kind: 'asset', id, name: item.name }) }} onMenu={adminMode ? (event, id) => { event.preventDefault(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); const item = assets.find((entry) => entry.id === id); if (item) setCatalogContextMenu({ x: rect.left, y: rect.bottom + 4, kind: 'asset', id, name: item.name }) } : undefined} />)}
                  </div>
                  <aside className="asset-explorer-preview" aria-label="Vista previa del asset">
                    {selectedAsset ? <>
                      <div className="asset-explorer-preview-image">
                        {sourceForKey(selectedAsset.previewKey).kind === 'image' ? <img src={sourceForKey(selectedAsset.previewKey).value} alt={selectedAsset.name} style={coverStyle(selectedAsset)} /> : <div className="asset-image-fallback" style={{ background: sourceForKey(selectedAsset.previewKey).value }}><Image size={42}/></div>}
                      </div>
                      <div className="asset-explorer-preview-copy">
                        <span className="eyebrow">VISTA PREVIA · {categoryDisplayName(selectedAsset.category)}</span>
                        <h2>{selectedAsset.name}</h2>
                        <p>{selectedAsset.creator || 'Sin creador'}</p>
                        <div className="asset-explorer-preview-meta"><span>{selectedAsset.bases.length ? selectedAsset.bases.map((base) => base.shortName).join(' · ') : 'Sin base asociada'}</span><span>{availability(selectedAsset, storageStatus, downloads).label}</span></div>
                        <div className="asset-explorer-preview-actions">
                          <button type="button" className="primary-button" onClick={() => openDetailAsset(selectedAsset.id)}>Abrir ficha <ArrowUpRight size={14}/></button>
                          <button type="button" className="secondary-button" onClick={() => void handleToggleFavorite(selectedAsset.id)}><Heart size={14} fill={selectedAsset.isFavorite ? 'currentColor' : 'none'}/>{selectedAsset.isFavorite ? 'En favoritos' : 'Favorito'}</button>
                        </div>
                      </div>
                    </> : <div className="asset-explorer-preview-empty"><Package size={28}/><strong>Selecciona un asset</strong><span>Su vista previa y sus datos aparecerán aquí.</span></div>}
                  </aside>
                  </div>
                  {adminMode && <div className="catalog-order-hint">Usa «•••» en cada tarjeta para abrir, editar, cambiar portada, añadir imágenes o eliminar.{canReorderAssets ? ' Arrastra las tarjetas para cambiar el orden.' : ''}</div>}
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>

    {catalogContextMenu && adminMode && <CatalogContextMenu
      menu={catalogContextMenu}
      onClose={() => setCatalogContextMenu(null)}
      onOpen={() => { const menu = catalogContextMenu; setCatalogContextMenu(null); if (menu.kind === 'asset') openDetailAsset(menu.id); else openDetailBase(menu.id) }}
      onEdit={() => { const menu = catalogContextMenu; setCatalogContextMenu(null); if (menu.kind === 'asset') { const item = assets.find((asset) => asset.id === menu.id); if (item) { setEditingAsset(item); setShowAssetModal(true) } } else { const item = bases.find((base) => base.id === menu.id); if (item) { setEditingBase(item); setShowBaseModal(true) } } }}
      onCover={() => { const menu = catalogContextMenu; setCatalogContextMenu(null); if (menu.kind === 'asset') void handlePreview(menu.id); else void handleBasePreview(menu.id) }}
      onGallery={() => { const menu = catalogContextMenu; setCatalogContextMenu(null); if (menu.kind === 'asset') void handleAddAssetGalleryImage(menu.id); else void handleAddBaseGalleryImage(menu.id) }}
      onDelete={() => { const menu = catalogContextMenu; setCatalogContextMenu(null); if (menu.kind === 'asset') { const item = assets.find((asset) => asset.id === menu.id); if (item) void handleDelete(item) } else { const item = bases.find((base) => base.id === menu.id); if (item) void handleDeleteBase(item) } }}
    />}
    {showImportChooser && adminMode && <ImportMethodModal onClose={() => setShowImportChooser(false)} onManual={() => { setShowImportChooser(false); setEditingAsset(null); setManualSourceUrl(''); setShowAssetModal(true) }} onWeb={() => { setShowImportChooser(false); setShowPageImportModal(true) }} onUnityPackage={() => { setShowImportChooser(false); setShowUnityPackageImportModal(true) }} />}
    {showUnityPackageImportModal && adminMode && <UnityPackageImportModal bases={bases} geminiConfigured={Boolean(data?.settings.geminiConfigured)} onClose={() => setShowUnityPackageImportModal(false)} onSaved={(result) => { setShowUnityPackageImportModal(false); void refresh().then(() => { setScreen('home'); clearDetail(); showNotice(`${result.saved.length} recurso(s) importado(s) desde UnityPackage. El paquete original quedó vinculado a cada ficha.`, 'success') }).catch((reason) => showNotice(reason instanceof Error ? reason.message : 'Se guardó el paquete, pero no se pudo actualizar la vista.', 'error')) }} />}
    {showAssetModal && <AssetFormModal bases={bases} initial={editingAsset} defaultBaseId={activeBase} initialSourceUrl={manualSourceUrl} onClose={() => { setShowAssetModal(false); setEditingAsset(null); setManualSourceUrl('') }} onSave={handleSaveAsset} onSaveImages={handleSaveAssetImages} onSwitchToBase={() => { setShowAssetModal(false); setEditingBase(null); setShowBaseModal(true) }} />}
    {showBaseModal && <BaseFormModal initial={editingBase} initialSourceUrl={manualSourceUrl} onClose={() => { setShowBaseModal(false); setEditingBase(null); setManualSourceUrl('') }} onSave={handleSaveBase} onSaveImages={handleSaveBaseImages} onSwitchToAsset={() => { setShowBaseModal(false); setEditingAsset(null); setShowAssetModal(true) }} />}
    {showPageImportModal && adminMode && <PageImportModal bases={bases} assets={assets} geminiConfigured={Boolean(data?.settings.geminiConfigured)} onClose={() => setShowPageImportModal(false)} onOpenBoothImport={(sourceUrl) => { setShowPageImportModal(false); setBoothInitialUrl(sourceUrl); setShowBoothImportModal(true) }} onManualImport={(sourceUrl) => { setShowPageImportModal(false); setEditingAsset(null); setManualSourceUrl(sourceUrl); setShowAssetModal(true) }} onSave={handleSaveAsset} onSaveBase={handleSaveBase} />}
    {showBoothImportModal && adminMode && <BoothImportModal bases={bases} assets={assets} geminiConfigured={Boolean(data?.settings.geminiConfigured)} initialUrl={boothInitialUrl} onClose={() => { setShowBoothImportModal(false); setBoothInitialUrl('') }} onImport={handleBoothImport} />}
    
    {coverEditor && <CoverEditorModal title={coverEditor.title} src={coverEditor.src} initial={coverEditor.initial} onClose={()=>setCoverEditor(null)} onSave={async (cover)=>{ if(coverEditor.kind==='asset') await window.library.setAssetCover(coverEditor.id, cover); else await window.library.setBaseCover(coverEditor.id, cover); await refresh(); showNotice('Portada actualizada.', 'success') }} />}
    {deleteConfirm && <DeleteConfirmModal target={deleteConfirm} onClose={() => setDeleteConfirm(null)} onConfirm={() => void confirmDelete()} />}
    {imageDeleteTarget && <ImageRemoveConfirmModal target={imageDeleteTarget} onClose={() => setImageDeleteTarget(null)} onConfirm={() => void confirmImageRemoval()} />}
    {confirmClearHistory && <ConfirmPromptModal
      title="Limpiar historial de descargas"
      message="Se eliminarán los registros antiguos, errores y cancelaciones. Se conservará la última instalación de cada asset o base para detectar si falta su carpeta."
      confirmLabel="Limpiar historial"
      onCancel={() => setConfirmClearHistory(false)}
      onConfirm={() => {
        setConfirmClearHistory(false)
        void runAction('clear-download-history', async () => {
          const count = await window.library.clearDownloadHistory()
          await refresh()
          showNotice(count ? `Se limpiaron ${count} registros antiguos del historial.` : 'No hay registros antiguos para limpiar.', 'success')
        })
      }}
    />}
  </div>
}

function CatalogContextMenu({ menu, onOpen, onEdit, onCover, onGallery, onDelete, onClose }: {
  menu: { x: number; y: number; kind: 'asset' | 'base'; id: number; name: string }
  onOpen: () => void
  onEdit: () => void
  onCover: () => void
  onGallery: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const left = Math.max(10, Math.min(menu.x, window.innerWidth - 238))
  const top = Math.max(10, Math.min(menu.y, window.innerHeight - 220))
  const menuRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  return <div className="catalog-context-layer" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} onContextMenu={(event) => { event.preventDefault(); onClose() }}>
    <div ref={menuRef} className="catalog-context-menu catalog-context-menu-v6" style={{ left, top }} role="menu" aria-label={`Acciones para ${menu.name}`} onMouseDown={(event) => event.stopPropagation()}>
      <div className="catalog-context-v6-head">
        <span className="catalog-context-v6-icon">{menu.kind === 'asset' ? <Package size={17} /> : <Shirt size={17} />}</span>
        <span className="catalog-context-v6-title"><small>{menu.kind === 'asset' ? 'ASSET' : 'BASE DE AVATAR'}</small><strong title={menu.name}>{menu.name}</strong></span>
      </div>
      <div className="catalog-context-v6-actions">
        <button type="button" role="menuitem" onClick={onOpen}><ExternalLink size={15} /><span>Abrir ficha</span></button>
        <button type="button" role="menuitem" onClick={onEdit}><Settings size={15} /><span>Editar ficha</span></button>
        <button type="button" role="menuitem" onClick={onCover}><Image size={15} /><span>Cambiar portada</span></button>
        <button type="button" role="menuitem" onClick={onGallery}><ImagePlus size={15} /><span>Añadir a galería</span></button>
        <button type="button" role="menuitem" className="catalog-context-v6-delete" onClick={onDelete}><Trash2 size={15} /><span>Eliminar</span></button>
      </div>
    </div>
  </div>
}

function DeleteConfirmModal({ target, onClose, onConfirm }: {
  target: { kind: 'asset' | 'base'; id: number; name: string }
  onClose: () => void
  onConfirm: () => void
}) {
  const { dialogRef, requestClose } = useModalA11y(onClose)
  const typeLabel = target.kind === 'asset' ? 'asset' : 'base de avatar'
  return <div className="modal-backdrop confirm-action-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <section ref={dialogRef} className="modal-card confirm-action-modal" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
      <div className="confirm-action-icon danger"><Trash2 size={21} /></div>
      <div className="confirm-action-copy"><span className="eyebrow">GESTIÓN DE BIBLIOTECA</span><h2 id="delete-confirm-title">Eliminar {typeLabel}</h2><p>Vas a quitar <strong>{target.name}</strong> del catálogo. Los archivos físicos y las imágenes guardadas no se borrarán automáticamente del disco.</p></div>
      <div className="confirm-action-footer"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="button" className="danger-confirm-button" onClick={onConfirm}><Trash2 size={14} /> Eliminar</button></div>
    </section>
  </div>
}

function ImageRemoveConfirmModal({ target, onClose, onConfirm }: {
  target: { kind: 'asset' | 'base'; id: number; name: string; previewKey: string }
  onClose: () => void
  onConfirm: () => void
}) {
  const image = sourceForKey(target.previewKey)
  const { dialogRef, requestClose } = useModalA11y(onClose)
  return <div className="modal-backdrop confirm-action-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <section ref={dialogRef} className="modal-card image-remove-modal" role="dialog" aria-modal="true" aria-labelledby="image-remove-title">
      {image.kind === 'image' && <img className="image-remove-preview" src={image.value} alt="Imagen que se quitará" />}
      <div className="confirm-action-copy"><span className="eyebrow">GALERÍA</span><h2 id="image-remove-title">Quitar imagen</h2><p>Se quitará esta imagen de <strong>{target.name}</strong>. El archivo original se conservará en la biblioteca local.</p></div>
      <div className="confirm-action-footer"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="button" className="danger-confirm-button" onClick={onConfirm}><X size={14} /> Quitar imagen</button></div>
    </section>
  </div>
}

type DownloadsFilter = 'all' | 'active' | 'completed' | 'error'

function DownloadsPage({ downloads, assets, bases, speeds, busyAction, downloadRoot, onCancel, onRetry, onOpenFolder, onOpenResource, onClear }: {
  downloads: DownloadRecord[]
  assets: Asset[]
  bases: AvatarBase[]
  speeds: Record<number, number>
  busyAction: string | null
  downloadRoot: string
  onCancel: (downloadId: number) => void
  onRetry: (download: DownloadRecord) => void
  onOpenFolder: (destination: string) => void
  onOpenResource: (download: DownloadRecord) => void
  onClear: () => void
}) {
  const [filter, setFilter] = useState<DownloadsFilter>('all')
  const isActive = (item: DownloadRecord) => item.status === 'downloading' || item.status === 'extracting' || item.status === 'queued'
  const counts = {
    all: downloads.length,
    active: downloads.filter(isActive).length,
    completed: downloads.filter((item) => item.status === 'completed').length,
    error: downloads.filter((item) => item.status === 'error' || item.status === 'cancelled' || (item.status === 'completed' && item.localAvailable === false && item.isCurrentInstallation !== false)).length
  }
  const activeItems = downloads.filter(isActive)
  const totalSpeed = activeItems.reduce((sum, item) => sum + (speeds[item.id] ?? 0), 0)
  const ordered = [...downloads].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
  const visible = ordered.filter((item) => filter === 'all' || (filter === 'active' ? isActive(item) : filter === 'completed' ? item.status === 'completed' && !(item.localAvailable === false && item.isCurrentInstallation !== false) : item.status === 'error' || item.status === 'cancelled' || (item.status === 'completed' && item.localAvailable === false && item.isCurrentInstallation !== false)))

  const filterOptions: Array<{ key: DownloadsFilter; label: string }> = [
    { key: 'all', label: 'Todas' }, { key: 'active', label: 'En curso' }, { key: 'completed', label: 'Completadas' }, { key: 'error', label: 'Con error' }
  ]

  return <div className="downloads-page resource-downloads-page">
    <section className="downloads-page-hero">
      <div className="downloads-page-title">
        <span className="eyebrow">TRANSFERENCIAS · INSTALACIÓN AUTOMÁTICA</span>
        <h1>Centro de descargas</h1>
        <p>Las descargas continúan activas en segundo plano aunque cambies de sección.</p>
      </div>
      <div className="downloads-page-summary">
        <div className="downloads-live-summary"><span className={`downloads-live-dot ${activeItems.length ? 'is-active' : ''}`}/><span>{activeItems.length} activa(s)</span></div>
        <div className="downloads-speed-summary"><span>VELOCIDAD TOTAL</span><strong>{activeItems.length ? formatSpeed(totalSpeed) : '—'}</strong></div>
        <button type="button" className="ghost-button downloads-page-clear" onClick={onClear} disabled={downloads.length === 0 || downloads.every((item) => ['queued','downloading','extracting'].includes(item.status)) || busyAction === 'clear-download-history'} title="Limpiar el historial antiguo; se conserva la última instalación de cada recurso"><Trash2 size={14}/> Limpiar historial</button>
      </div>
    </section>

    <div className="downloads-page-toolbar">
      <div className="downloads-page-filters" role="tablist" aria-label="Filtrar descargas">
        {filterOptions.map((option) => <button key={option.key} type="button" role="tab" aria-selected={filter === option.key} className={filter === option.key ? 'active' : ''} onClick={() => setFilter(option.key)}>{option.label}<span>{counts[option.key]}</span></button>)}
      </div>
      <div className="downloads-root-path"><FolderOpen size={14}/><span>Carpeta raíz:</span><code title={downloadRoot}>{downloadRoot || 'Documentos/VRChatDownloads'}</code></div>
    </div>

    {visible.length === 0 ? <div className="downloads-page-empty"><div className="downloads-page-empty-icon"><Download size={25}/></div><strong>{downloads.length === 0 ? 'Todavía no hay descargas' : 'No hay elementos en este filtro'}</strong><span>{downloads.length === 0 ? 'Cuando descargues un asset o una base, aparecerá aquí.' : 'Prueba otra categoría para consultar tu historial.'}</span>{filter !== 'all' && <button type="button" className="secondary-button" onClick={() => setFilter('all')}>Ver todas</button>}</div> : <div className="downloads-page-list">
      {visible.slice(0, 50).map((download) => {
        const active = isActive(download)
        const extracting = download.status === 'extracting'
        const completed = download.status === 'completed'
        const installationMissing = completed && download.localAvailable === false && download.isCurrentInstallation !== false
        const supersededInstallation = completed && download.isCurrentInstallation === false
        const percent = completed ? 100 : extracting ? 100 : Math.max(0, Math.min(100, download.progress))
        const speed = speeds[download.id] ?? 0
        const remainingSeconds = download.totalBytes && speed > 0 ? Math.max(0, Math.ceil((download.totalBytes - download.receivedBytes) / speed)) : null
        const etaLabel = remainingSeconds === null ? 'Calculando…' : remainingSeconds < 60 ? `${remainingSeconds} s restantes` : `${Math.floor(remainingSeconds / 60)} min ${remainingSeconds % 60} s restantes`
        const statusLabel = supersededInstallation ? 'Historial' : installationMissing ? 'Instalación incompleta' : extracting ? 'Extrayendo' : download.status === 'queued' ? 'En cola' : download.status === 'downloading' ? 'Descargando' : completed ? 'Instalado' : download.status === 'cancelled' ? 'Cancelada' : 'Error de descarga'
        const resourceAsset = download.assetId !== null ? assets.find((item) => item.id === download.assetId) : undefined
        const resourceBase = download.baseId !== null ? bases.find((item) => item.id === download.baseId) : undefined
        const resource = resourceAsset ?? resourceBase
        const preview = resource ? sourceForKey(resource.previewKey) : null
        const detailLine = resourceAsset ? `${resourceAsset.creator || 'Creador no indicado'} · ${categoryDisplayName(resourceAsset.category)}` : resourceBase ? `${resourceBase.creator || 'Creador no indicado'} · Base de avatar VRChat` : download.fileName
        const destination = download.destination || downloadRoot || 'Documentos/VRChatDownloads'
        const statusTone = installationMissing || download.status === 'error' || download.status === 'cancelled' ? 'error' : completed && !supersededInstallation ? 'success' : active ? 'active' : 'muted'
        const progressText = supersededInstallation ? 'Descarga anterior; el estado local se determina por la instalación más reciente.' : installationMissing ? 'Falta algún archivo o ha cambiado respecto a la instalación registrada.' : extracting ? 'Extrayendo archivos y preparando la carpeta…' : completed ? 'Instalación y extracción completadas' : download.error || (download.status === 'queued' ? 'Esperando turno de descarga…' : download.status === 'cancelled' ? 'La descarga fue cancelada.' : 'Descargando paquete principal…')

        return <article key={download.id} className={`downloads-page-item ${download.status} ${installationMissing ? 'missing-installation' : ''} ${supersededInstallation ? 'superseded-installation' : ''}`}>
          <div className="downloads-page-resource">
            <div className="downloads-page-thumb" style={preview?.kind === 'gradient' ? { background: preview.value } : undefined}>{preview?.kind === 'image' ? <img src={preview.value} alt="" loading="lazy" decoding="async"/> : <FileArchive size={22}/>}</div>
            <div className="downloads-page-resource-copy"><strong title={download.assetName}>{download.assetName}</strong><small title={detailLine}>{detailLine}</small><span className={`downloads-status-chip ${statusTone}`}><i/>{statusLabel}</span></div>
          </div>
          <div className="downloads-page-progress">
            <div className="downloads-page-progress-heading"><span>{progressText}</span><strong>{Math.round(percent)}%</strong></div>
            <div className="downloads-page-progress-track"><span style={{ width: `${percent}%` }}/></div>
            <div className="downloads-page-metrics"><span>{formatBytes(download.receivedBytes)}{download.totalBytes ? ` / ${formatBytes(download.totalBytes)}` : ''}</span><span>{active && !extracting ? formatSpeed(speed) : extracting ? 'Instalando…' : '—'}</span><span>{download.status === 'downloading' ? etaLabel : completed ? 'ZIP eliminado tras extraer' : ''}</span></div>
            {download.error && <p className="downloads-page-error">{download.error}</p>}
          </div>
          <div className="downloads-page-destination"><span><FolderOpen size={13}/> DESTINO</span><code title={destination}>{destination}</code>{completed && download.localAvailable === true && download.destination && <button type="button" className="downloads-folder-link" onClick={() => onOpenFolder(download.destination)}><FolderOpen size={13}/> Abrir carpeta</button>}</div>
          <div className="downloads-page-actions">
            {(resourceAsset || resourceBase) && <button type="button" className="downloads-action-secondary" onClick={() => onOpenResource(download)}><ExternalLink size={14}/> Ver ficha</button>}
            {(download.status === 'downloading' || download.status === 'queued') && <button type="button" className="downloads-action-secondary" onClick={() => onCancel(download.id)} disabled={busyAction === `cancel-download:${download.id}`}><X size={14}/> Cancelar</button>}
            {!supersededInstallation && (download.status === 'error' || download.status === 'cancelled' || installationMissing) && <button type="button" className="downloads-action-primary" onClick={() => onRetry(download)} disabled={busyAction === `retry-download:${download.id}`}><RefreshCw size={14}/> Reintentar</button>}
            {completed && download.localAvailable === true && download.destination && <button type="button" className="downloads-action-secondary downloads-action-open-mobile" onClick={() => onOpenFolder(download.destination)}><FolderOpen size={14}/> Abrir carpeta</button>}
          </div>
        </article>
      })}
    </div>}

    <footer className="downloads-page-footer"><span>Los ZIP se eliminan tras extraerse correctamente. Los archivos instalados permanecen en tu carpeta local.</span><span>{counts.active} activas · {downloads.length} registros</span></footer>
  </div>
}


type HomeDashboardProps = {
  assets: Asset[]
  downloads: DownloadRecord[]
  storage: StorageStatus | null
  adminMode: boolean
  onBrowse: () => void
  onOpenFavorites: () => void
  onOpenDownloads: () => void
  onOpenImport: () => void
  onOpenAsset: (id: number) => void
  onOpenBooth: () => void
  onOpenExternal: (url: string) => void
}

function HomeDashboard({ assets, downloads, storage, adminMode, onBrowse, onOpenFavorites, onOpenDownloads, onOpenImport, onOpenAsset, onOpenBooth, onOpenExternal }: HomeDashboardProps) {
  const recentAssets = [...assets].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()).slice(0, 4)
  const favoriteAssets = assets.filter((asset) => asset.isFavorite).slice(0, 3)
  const recentDownloads = [...downloads].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()).slice(0, 3)
  const activeDownloads = downloads.filter((item) => item.status === 'downloading' || item.status === 'extracting' || item.status === 'queued').length
  const activeDownload = downloads.find((item) => item.status === 'downloading' || item.status === 'extracting' || item.status === 'queued')
  const downloadProgress = activeDownload ? (activeDownload.status === 'extracting' ? 100 : Math.max(0, Math.min(100, activeDownload.progress))) : 0
  const statusLabel = (download: DownloadRecord) => {
    if (download.status === 'completed') return download.localAvailable === false ? 'Archivos no disponibles' : 'Completada'
    if (download.status === 'extracting') return 'Extrayendo archivos'
    if (download.status === 'downloading') return `Descargando · ${Math.round(download.progress)}%`
    if (download.status === 'queued') return 'En cola'
    if (download.status === 'cancelled') return 'Cancelada'
    return 'Error de descarga'
  }
  return <div className="catalog-scroll stitch-home-scroll">
    <div className="stitch-home-page stitch-home-discovery">
      <header className="stitch-home-welcome"><div><span>VRCHAT ASSET LIBRARY</span><h1>Descubre contenido</h1><p>Explora publicaciones populares y ofertas recientes de BOOTH.</p></div><button type="button" onClick={onOpenBooth}>Abrir BOOTH <ArrowUpRight size={15}/></button></header>

      <HomeBoothPopular onOpenBooth={onOpenBooth} onOpenExternal={onOpenExternal}/>
      <HomeBoothOffers onOpenBooth={onOpenBooth} onOpenExternal={onOpenExternal}/>

      <section className="stitch-home-activity-layout">
        <div className="stitch-home-section stitch-home-local-section">
          <div className="stitch-home-section-heading"><div><span>COLECCIÓN LOCAL</span><h2>Incorporaciones recientes</h2><p>Los últimos recursos añadidos a tu biblioteca.</p></div><button type="button" onClick={onBrowse}>Ver Assets <ChevronRight size={15}/></button></div>
          {recentAssets.length ? <div className="stitch-recent-gallery">{recentAssets.map((asset) => {
            const preview = sourceForKey(asset.previewKey)
            const localState = availability(asset, storage, downloads)
            return <button type="button" className="stitch-gallery-card" key={asset.id} onClick={() => onOpenAsset(asset.id)}>
              <span className="stitch-gallery-media" style={preview.kind === 'gradient' ? {background:preview.value} : undefined}>{preview.kind === 'image' ? <img src={preview.value} alt="" loading="lazy" decoding="async"/> : <Image size={25}/>}<i className={localState.tone === 'ok' ? 'installed' : ''}>{localState.label}</i><small>{categoryDisplayName(asset.category)}</small></span>
              <span className="stitch-gallery-info"><strong title={asset.name}>{asset.name}</strong><small>{asset.creator || 'Creador no indicado'}</small></span>
            </button>
          })}</div> : <div className="stitch-home-quiet-empty">Todavía no hay recursos locales. Puedes explorar BOOTH para descubrir contenido.</div>}
        </div>
        <aside className="stitch-home-activity-column">
          <section className="stitch-download-glance stitch-download-glance-new">
            <div className="stitch-glance-heading"><span><Download size={15}/> Actividad de descargas</span><button type="button" onClick={onOpenDownloads}>Ver historial</button></div>
            {activeDownload ? <div className="stitch-glance-active"><div className="stitch-glance-file"><strong>{activeDownload.fileName || activeDownload.assetName}</strong><b>{downloadProgress}%</b></div><div className="stitch-glance-progress"><span style={{width:`${downloadProgress}%`}}/></div><div className="stitch-glance-stats"><span>{activeDownload.status === 'extracting' ? 'Extrayendo archivos…' : 'Descarga en curso'}</span><span>{activeDownloads} activa(s)</span></div></div> : recentDownloads.length ? <div className="stitch-home-download-list">{recentDownloads.map((download) => <div className="stitch-home-download-row" key={download.id}><span className="stitch-home-download-icon"><Download size={14}/></span><span><strong>{download.assetName}</strong><small>{statusLabel(download)}</small></span></div>)}</div> : <div className="stitch-glance-empty">Tu historial de descargas aparecerá aquí.</div>}
          </section>
          {favoriteAssets.length > 0 && <section className="stitch-home-section stitch-home-favorites"><div className="stitch-home-section-heading compact"><div><span>COLECCIÓN LOCAL</span><h2><Heart size={17}/> Favoritos</h2></div><button type="button" onClick={onOpenFavorites}>Ver todos <ChevronRight size={15}/></button></div><div className="stitch-favorite-strip">{favoriteAssets.map((asset) => { const preview = sourceForKey(asset.previewKey); return <button type="button" className="stitch-favorite-item" key={asset.id} onClick={() => onOpenAsset(asset.id)}><span className="stitch-favorite-image" style={preview.kind === 'gradient' ? {background:preview.value} : undefined}>{preview.kind === 'image' ? <img src={preview.value} alt=""/> : <Image size={18}/>}</span><span><strong>{asset.name}</strong><small>{categoryDisplayName(asset.category)} · {asset.creator || 'Sin creador'}</small></span><Heart size={14} fill="currentColor"/></button>})}</div></section>}
        </aside>
      </section>
      {adminMode && <div className="stitch-home-admin-action"><button type="button" onClick={onOpenImport}><Plus size={14}/> Añadir recurso a la biblioteca</button></div>}
    </div>
  </div>
}

type PageAssetForm = {
  name: string
  creator: string
  description: string
  category: AssetCategory
  format: string
  downloadUrl: string
  platform: string
  tags: string
  contentType: string
  compatibility: string
  additionalInfo: string
}

function PageImportModal({ bases, assets, geminiConfigured, onClose, onOpenBoothImport, onManualImport, onSave, onSaveBase }: {
  bases: AvatarBase[]
  assets: Asset[]
  geminiConfigured: boolean
  onClose: () => void
  onOpenBoothImport: (sourceUrl: string) => void
  onManualImport: (sourceUrl: string) => void
  onSave: (input: AssetInput) => Promise<Asset>
  onSaveBase: (input: BaseInput) => Promise<AvatarBase>
}) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState<PageImportPreview | null>(null)
  const [selectedPageImageUrls, setSelectedPageImageUrls] = useState<string[]>([])
  const [pageImagePreviewData, setPageImagePreviewData] = useState<Record<string, string>>({})
  const [savedPageEntity, setSavedPageEntity] = useState<{ kind: 'asset' | 'base'; id: number } | null>(null)
  const [form, setForm] = useState<PageAssetForm>({ name: '', creator: '', description: '', category: 'Otros', format: 'Sin especificar', downloadUrl: '', platform: '', tags: '', contentType: '', compatibility: '', additionalInfo: '' })
  const [baseIds, setBaseIds] = useState<number[]>([])
  const [entityType, setEntityType] = useState<'asset' | 'base'>('asset')
  const [targetBaseId, setTargetBaseId] = useState<number | null>(null)
  const [duplicateBase, setDuplicateBase] = useState<AvatarBase | null>(null)
  const [showBasePicker, setShowBasePicker] = useState(false)
  const [analysis, setAnalysis] = useState<GeminiPageAnalysis | null>(null)
  const [analysisProgress, setAnalysisProgress] = useState<GeminiAnalysisProgress | null>(null)
  const [duplicate, setDuplicate] = useState<Asset | null>(null)
  const [updateExisting, setUpdateExisting] = useState(false)
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false)
  const [warnings, setWarnings] = useState<string[]>([])
  const [confidence, setConfidence] = useState<number | null>(null)
  const [analysisModel, setAnalysisModel] = useState('')
  const [reading, setReading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => window.library.onGeminiAnalysisProgress((progress) => setAnalysisProgress(progress)), [])

  const updateForm = <K extends keyof PageAssetForm>(key: K, value: PageAssetForm[K]) => setForm((current) => ({ ...current, [key]: value }))
  const toggleBase = (id: number) => setBaseIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])

  const readPage = async () => {
    setReading(true)
    setError(null)
    setNotice(null)
    setPreview(null)
    setSelectedPageImageUrls([])
    setPageImagePreviewData({})
    setSavedPageEntity(null)
    setWarnings([])
    setConfidence(null)
    setAnalysisModel('')
    setAnalysis(null)
    setAnalysisProgress(null)
    setDuplicate(null)
    setDuplicateBase(null)
    setEntityType('asset')
    setTargetBaseId(null)
    setUpdateExisting(false)
    setDuplicateConfirmed(false)
    try {
      const entered = new URL(url.trim())
      if (entered.protocol === 'https:' && (entered.hostname === 'booth.pm' || entered.hostname.endsWith('.booth.pm'))) {
        onOpenBoothImport(url.trim())
        return
      }
      const result = await window.library.previewPublicPage(url.trim())
      const match = assets.find((asset) => asset.sourceUrl?.replace(/\/$/, '') === result.sourceUrl.replace(/\/$/, '')) ?? null
      const baseMatch = bases.find((base) => base.sourceUrl?.replace(/\/$/, '') === result.sourceUrl.replace(/\/$/, '')) ?? null
      setPreview(result)
      setSelectedPageImageUrls(result.images.slice(0, 20).map((image) => image.url))
      setPageImagePreviewData({})
      setSavedPageEntity(null)
      if (result.images.length) {
        try {
          const thumbnails = await window.library.previewPageImages({ token: result.token, imageUrls: result.images.slice(0, 20).map((image) => image.url) })
          setPageImagePreviewData(Object.fromEntries(thumbnails.images.map((image) => [image.url, image.dataUrl])))
        } catch { /* La extracción de la ficha no depende de que las miniaturas puedan cargarse. */ }
      }
      setDuplicate(match)
      setDuplicateBase(baseMatch)
      if (baseMatch) { setEntityType('base'); setTargetBaseId(baseMatch.id) }
      setBaseIds(match?.bases.map((base) => base.id) ?? [])
      setForm({
        name: result.title,
        creator: result.creator,
        description: result.description,
        category: result.categorySuggestion,
        format: result.formatSuggestion,
        downloadUrl: '',
        platform: result.platform,
        tags: '',
        contentType: '',
        compatibility: '',
        additionalInfo: ''
      })
      if (match) setNotice(`Este enlace ya existe como asset «${match.name}». Confirma si deseas actualizarlo.`)
      if (baseMatch) { setUpdateExisting(false); setDuplicateConfirmed(false); setNotice(`Este enlace ya existe como base «${baseMatch.name}». Confirma si quieres actualizarla o crear otra ficha.`) }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer la página. Puedes usar la importación manual.')
    } finally { setReading(false) }
  }

  const analyzeWithGemini = async () => {
    if (!preview) return
    setAnalyzing(true)
    setError(null)
    setNotice(null)
    try {
      const result: GeminiPageAnalysis = await window.library.analyzePageWithGemini(preview.token)
      setAnalysis(result)
      if (result.entityType === 'asset' || result.entityType === 'base') setEntityType(result.entityType)
      if (result.entityType === 'base') {
        const cleanName = (result.name || result.originalName || '').trim().toLocaleLowerCase()
        const matchedBase = bases.find((base) => base.name.trim().toLocaleLowerCase() === cleanName)
        setTargetBaseId(matchedBase?.id ?? null)
        if (matchedBase) { setDuplicateBase(matchedBase); setDuplicateConfirmed(false); setNotice(`Gemini identificó una base registrada con el nombre «${matchedBase.name}». Confirma si deseas actualizarla.`) }
      } else if (result.entityType === 'asset' && result.compatibleBases?.length) {
        const detected = new Set(result.compatibleBases.map((value) => value.trim().toLocaleLowerCase()).filter(Boolean))
        const matchedIds = bases.filter((base) => detected.has(base.name.trim().toLocaleLowerCase())).map((base) => base.id)
        if (matchedIds.length) setBaseIds(matchedIds)
      }
      setForm((current) => ({
        ...current,
        name: result.name || current.name,
        creator: result.creator || current.creator,
        description: result.description || current.description,
        category: result.category || current.category,
        format: result.format || current.format,
        downloadUrl: result.downloadUrl || current.downloadUrl,
        platform: result.platform || current.platform,
        tags: result.tags.join(', ') || current.tags,
        contentType: result.contentType || current.contentType,
        compatibility: result.compatibility || current.compatibility,
        additionalInfo: result.additionalInfo || current.additionalInfo
      }))
      setWarnings(result.warnings)
      setConfidence(result.confidence)
      setAnalysisModel(result.model)
      setNotice('Gemini terminó el análisis. Revisa y corrige los datos antes de guardar; ninguna sugerencia se importa automáticamente.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini no pudo completar el análisis. Los datos extraídos siguen disponibles para editar o importar.')
    } finally { setAnalyzing(false) }
  }

  const submit = async () => {
    const savedPageIdFor = (kind: 'asset' | 'base') => savedPageEntity?.kind === kind ? savedPageEntity.id : undefined
    if (savedPageEntity) { onClose(); return }
    if (!preview) return
    if (!form.name.trim()) { setError('El nombre del recurso es obligatorio.'); return }
    if (entityType === 'asset' && baseIds.length === 0) { setError('Selecciona al menos una base compatible para este asset.'); return }
    if (entityType === 'base' && duplicateBase && !duplicateConfirmed) { setError('Confirma si deseas actualizar la base existente o crear otra ficha.'); return }
    if (entityType === 'asset' && duplicate && !duplicateConfirmed) { setError('Confirma si deseas actualizar el asset existente o crear otra ficha.'); return }
    const notes = [
      form.additionalInfo.trim(),
      `Plataforma: ${form.platform.trim() || preview.platform}`,
      form.tags.trim() ? `Etiquetas: ${form.tags.trim()}` : '',
      form.compatibility.trim() ? `Compatibilidad: ${form.compatibility.trim()}` : '',
      warnings.length ? `Advertencias del análisis: ${warnings.join(' · ')}` : '',
      analysis ? `VRCHAT ASSET INTELLIGENCE · ${analysis.model}\nIdioma original: ${analysis.sourceLanguage}\n\n===== CONTENIDO ORIGINAL RECUPERADO =====\n${analysis.originalContent}\n\n===== TRADUCCIÓN COMPLETA AL ESPAÑOL =====\n${analysis.spanishContent}\n\n===== OBSERVACIONES DE IMÁGENES =====\n${analysis.imageNotes.join('\n')}\n\n===== OBSERVACIONES DE ENLACES =====\n${analysis.linkNotes.join('\n')}\n\n===== ADVERTENCIAS =====\n${analysis.warnings.join('\n')}` : ''
    ].filter(Boolean).join('\n\n').slice(0, 500_000)
    setSaving(true)
    setError(null)
    try {
      let savedKind: 'asset' | 'base'
      let savedId: number
      if (entityType === 'base') {
        const saved = await onSaveBase({
          id: savedPageIdFor('base') ?? (updateExisting && duplicateBase ? duplicateBase.id : targetBaseId ?? undefined),
          name: form.name.trim(), originalTitle: preview.title, creator: form.creator.trim(), description: form.description,
          sourceUrl: preview.sourceUrl, downloadUrl: form.downloadUrl.trim(), format: form.format.trim() || 'Sin especificar', notes
        })
        savedKind = 'base'; savedId = saved.id
        if (analysis?.requirements?.length) await window.library.setEntityRequirements('base', saved.id, analysis.requirements)
      } else {
        const saved = await onSave({
          id: savedPageIdFor('asset') ?? (updateExisting && duplicate ? duplicate.id : undefined),
          name: form.name.trim(), originalTitle: preview.title, creator: form.creator.trim(), category: form.category,
          description: form.description, sourceUrl: preview.sourceUrl, downloadUrl: form.downloadUrl.trim(),
          format: form.format.trim() || 'Sin especificar', notes, baseIds
        })
        savedKind = 'asset'; savedId = saved.id
        if (analysis?.requirements?.length) await window.library.setEntityRequirements('asset', saved.id, analysis.requirements)
      }
      setSavedPageEntity({ kind: savedKind, id: savedId })
      if (selectedPageImageUrls.length) {
        const imageResult = await window.library.importPublicPageImages({ token: preview.token, kind: savedKind, id: savedId, imageUrls: selectedPageImageUrls })
        if (imageResult.warnings.length) {
          setNotice(`Ficha guardada. Se incorporaron ${imageResult.imported} imágenes; algunas no se pudieron importar o eran duplicadas. ${imageResult.warnings.join(' ')}`)
          return
        }
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la ficha. Comprueba los campos e inténtalo de nuevo.')
    } finally { setSaving(false) }
  }

  const dirty = !savedPageEntity && (Boolean(url.trim()) || Boolean(preview) || selectedPageImageUrls.length > 0 || Object.values(form).some((value) => value.trim().length > 0) || baseIds.length > 0 || Boolean(analysis) || targetBaseId !== null)
  const { dialogRef, requestClose, confirmDirty, setConfirmDirty } = useModalA11y<HTMLDivElement>(onClose, dirty)
  return <>
    <div className="modal-backdrop booth-import-backdrop page-import-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
    <div ref={dialogRef} className="modal-card booth-import-modal page-import-modal" role="dialog" aria-modal="true" aria-labelledby="page-import-title" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-header">
        <div><h2 id="page-import-title">Importar desde WEB</h2><p>Lee el contenido público de la publicación y prepara una ficha editable. Gemini puede analizarlo y traducirlo íntegramente.</p></div>
        
      </div>
      <div className="booth-import-url-row page-import-url-row">
        <label className="field"><span>URL pública HTTPS</span><input value={url} onChange={(event) => { setUrl(event.target.value); setPreview(null); setSelectedPageImageUrls([]); setPageImagePreviewData({}); setSavedPageEntity(null); setError(null); setNotice(null); setDuplicate(null); setDuplicateBase(null); setAnalysis(null) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void readPage() } }} placeholder="https://tienda.example.com/product/..." maxLength={2048} /></label>
        <button type="button" className="primary-button" onClick={() => void readPage()} disabled={reading || analyzing || saving || !url.trim()}>{reading ? <><LoaderCircle size={15} className="spin" /> Leyendo...</> : <><Search size={15} /> Leer página</>}</button>
      </div>

      {preview && <>
        <div className="page-import-summary">
          <div><span>ORIGEN DETECTADO</span><strong>{preview.platform}</strong><small>{preview.hostname}</small></div>
          <div><span>METADATOS</span><strong>{preview.title ? 'Título detectado' : 'Título pendiente'}</strong><small>{preview.description ? 'Descripción disponible' : 'Sin descripción pública'}</small></div>
          <button type="button" className="text-link-button" onClick={() => void window.library.openExternal(preview.sourceUrl)}>Abrir página original <ExternalLink size={12} /></button>
        </div>
        <div className="page-import-extraction"><span><strong>{preview.contentCharacters.toLocaleString('es')}</strong> caracteres</span><span><strong>{preview.imageCount}</strong> imágenes</span><span><strong>{preview.linkCount}</strong> enlaces</span><span><strong>{preview.sectionCount}</strong> líneas / bloques</span>{preview.contentTruncated && <b>Contenido parcial</b>}</div>
        {preview.images.length > 0 && <section className="page-image-selection-panel">
          <div className="page-image-selection-heading"><div><strong>Imágenes de la publicación</strong><small>Elige cuáles guardar. La primera seleccionada será la portada; las demás irán a la galería.</small></div><span>{selectedPageImageUrls.length} / {preview.images.length}</span></div>
          <div className="page-image-selection-grid">{preview.images.slice(0, 20).map((image, index) => {
            const selected = selectedPageImageUrls.includes(image.url)
            return <article className={`page-image-selection-tile ${selected ? 'is-selected' : 'is-excluded'}`} key={`${image.url}-${index}`}>
              {pageImagePreviewData[image.url] ? <img src={pageImagePreviewData[image.url]} alt={image.alt || image.title || `Imagen ${index + 1}`} loading="lazy" decoding="async" /> : <div className="page-image-selection-placeholder"><Image size={18} /><small>Vista previa no disponible</small></div>}
              <span>{image.alt || image.title || `Imagen ${index + 1}`}</span>
              <button type="button" aria-label={selected ? 'No importar esta imagen' : 'Volver a incluir esta imagen'} title={selected ? 'Quitar imagen' : 'Volver a incluir'} onClick={() => setSelectedPageImageUrls((current) => selected ? current.filter((url) => url !== image.url) : [...current, image.url].slice(0, 20))}>{selected ? <X size={13} /> : <Plus size={13} />}</button>
              {selected && selectedPageImageUrls[0] === image.url && <em>Portada</em>}
            </article>
          })}</div>
          {preview.images.length > 20 && <small className="page-image-selection-note">Se muestran las primeras 20 imágenes detectadas. Las demás permanecen disponibles en la página original.</small>}
        </section>}
        <div className="page-import-entity-switch">
          <span>Tipo detectado</span>
          <div>
            <button type="button" className={entityType === 'asset' ? 'active' : ''} disabled={Boolean(savedPageEntity)} onClick={() => { setEntityType('asset'); setTargetBaseId(null) }}><Package size={14} /> Asset / complemento</button>
            <button type="button" className={entityType === 'base' ? 'active' : ''} disabled={Boolean(savedPageEntity)} onClick={() => setEntityType('base')}><Shirt size={14} /> Base de avatar</button>
          </div>
          {analysis && <small>Clasificación de Gemini: {analysis.entityType === 'unknown' ? 'no concluyente' : analysis.entityType === 'base' ? 'base de avatar' : 'asset / complemento'} · puedes corregirla.</small>}
        </div>
        <div className="page-import-ai-row">
          <div><strong><Sparkles size={15} /> Analizar todo con Gemini AI</strong><span>{geminiConfigured ? 'Gemini revisará el contenido extraído, identificará el asset y traducirá los textos al español. La ficha seguirá siendo editable.' : 'Configura la API Key en Ajustes → Gemini AI. La extracción y la importación manual seguirán funcionando sin IA.'}</span></div>
          <button type="button" className="secondary-button" onClick={() => void analyzeWithGemini()} disabled={!geminiConfigured || analyzing || saving}>{analyzing ? <><LoaderCircle size={14} className="spin" /> Analizando...</> : <><Sparkles size={14} /> Analizar todo</>}</button>
        </div>
        {analyzing && analysisProgress && <div className="gemini-progress" role="status"><span>{analysisProgress.message}</span><div><i style={{ width: `${analysisProgress.total ? Math.min(100, analysisProgress.current / analysisProgress.total * 100) : 8}%` }} /></div></div>}
        {duplicate && <div className="page-import-duplicate"><AlertCircle size={16} /><div><strong>Posible duplicado</strong><span>El enlace coincide con «{duplicate.name}». Confirma cómo deseas continuar.</span></div><select value={duplicateConfirmed ? (updateExisting ? 'update' : 'new') : ''} onChange={(event) => { const update = event.target.value === 'update'; setDuplicateConfirmed(Boolean(event.target.value)); setUpdateExisting(update); if (update) setBaseIds(duplicate.bases.map((base) => base.id)) }}><option value="">Selecciona una acción...</option><option value="new">Crear ficha nueva</option><option value="update">Actualizar ficha existente</option></select></div>}
        {entityType === 'base' && duplicateBase && <div className="page-import-duplicate"><AlertCircle size={16} /><div><strong>Base posiblemente existente</strong><span>Se encontró «{duplicateBase.name}». Decide si quieres actualizarla o crear una nueva ficha.</span></div><select value={duplicateConfirmed ? (updateExisting ? 'update' : 'new') : ''} onChange={(event) => { const update = event.target.value === 'update'; setDuplicateConfirmed(Boolean(event.target.value)); setUpdateExisting(update); setTargetBaseId(update ? duplicateBase.id : null) }}><option value="">Selecciona una acción...</option><option value="new">Crear base nueva</option><option value="update">Actualizar esta base</option></select></div>}
        <div className="page-import-content">
          <div className="page-import-fields">
            <label className="field"><span>Nombre *</span><input value={form.name} onChange={(event) => updateForm('name', event.target.value)} maxLength={180} required /></label>
            <div className="page-import-field-grid">
              <label className="field"><span>Creador</span><input value={form.creator} onChange={(event) => updateForm('creator', event.target.value)} maxLength={120} /></label>
              {entityType === 'asset' && <label className="field"><span>Categoría</span><select value={form.category} onChange={(event) => updateForm('category', event.target.value as AssetCategory)}>{(['Ropa', 'Zapatos', 'Accesorios', 'Cabello', 'Texturas', 'Otros'] as AssetCategory[]).map((item) => <option key={item} value={item}>{categoryDisplayName(item)}</option>)}</select></label>}
            </div>
            <div className="page-import-field-grid">
              <label className="field"><span>Plataforma / tienda</span><input value={form.platform} onChange={(event) => updateForm('platform', event.target.value)} maxLength={80} /></label>
              <label className="field"><span>Formato</span><input value={form.format} onChange={(event) => updateForm('format', event.target.value)} maxLength={120} /></label>
            </div>
            <label className="field"><span>Descripción</span><textarea value={form.description} onChange={(event) => updateForm('description', event.target.value)} rows={5} maxLength={24000} /></label>
            <label className="field"><span>Enlace de descarga (Google Drive compatible)</span><input value={form.downloadUrl} onChange={(event) => updateForm('downloadUrl', event.target.value)} placeholder="https://drive.google.com/file/d/ID/view" maxLength={2048} /><small className="field-hint">El archivo debe permitir acceso de lector mediante enlace.</small></label>
            <label className="field"><span>Etiquetas (separadas por comas)</span><input value={form.tags} onChange={(event) => updateForm('tags', event.target.value)} maxLength={600} placeholder="avatar, outfit, unity..." /></label>
            {entityType === 'asset' && <label className="field"><span>Compatibilidad adicional</span><textarea value={form.compatibility} onChange={(event) => updateForm('compatibility', event.target.value)} rows={2} maxLength={1200} /></label>}
            <label className="field"><span>Información adicional</span><textarea value={form.additionalInfo} onChange={(event) => updateForm('additionalInfo', event.target.value)} rows={3} maxLength={8000} /></label>
            {entityType === 'asset' ? <div className="field"><span>Bases compatibles *</span><button type="button" className="base-picker-toggle" onClick={() => setShowBasePicker((value) => !value)}><span>{showBasePicker ? 'Ocultar selector' : 'Seleccionar base compatible'}</span><small>{baseIds.length ? `${baseIds.length} seleccionada(s)` : 'Sin seleccionar'}</small><ChevronRight size={14} className={showBasePicker ? 'rotated' : ''} /></button>{baseIds.length > 0 && <div className="base-selected-chips">{bases.filter((base) => baseIds.includes(base.id)).map((base) => <span key={base.id}><i style={{ background: base.color }} />{base.name}</span>)}</div>}{showBasePicker && <div className="base-picker booth-base-picker compact">{bases.map((base) => <label key={base.id} className={`base-picker-item ${baseIds.includes(base.id) ? 'selected' : ''}`}><input type="checkbox" checked={baseIds.includes(base.id)} onChange={() => toggleBase(base.id)} /><span className="base-dot" style={{ background: base.color }} />{base.name}</label>)}</div>}</div> : <label className="field"><span>Actualizar base existente</span><select value={targetBaseId ?? ''} onChange={(event) => setTargetBaseId(event.target.value ? Number(event.target.value) : null)}><option value="">Crear una nueva base</option>{bases.map((base) => <option key={base.id} value={base.id}>{base.name}</option>)}</select></label>}
            {analysis?.requirements?.length ? <div className="page-import-requirement-groups"><strong>Dependencias clasificadas</strong>{(['shader','avatar-tool','sdk','framework','unity','plugin','feature','other'] as RequirementKind[]).map((kindKey) => { const items = analysis.requirements.filter((item) => item.kind === kindKey); return items.length ? <div key={kindKey}><span>{requirementKindLabel(kindKey)}</span><div>{items.map((item) => <em key={item.key}>{item.name}{item.version ? ` ${item.version}` : ''}</em>)}</div></div> : null })}</div> : null}
            {analysisModel && <div className="page-import-confidence"><span>Modelo: {analysisModel}</span><strong>{confidence === null ? 'Confianza no estimada' : `Confianza orientativa: ${Math.round(confidence * 100)}%`}</strong></div>}
            {warnings.length > 0 && <div className="page-import-warnings"><strong><AlertCircle size={14} /> Advertencias para revisar</strong>{warnings.map((warning, index) => <span key={`${index}-${warning}`}>{warning}</span>)}</div>}
            {preview.warnings.length > 0 && <div className="page-import-warnings"><strong><AlertCircle size={14} /> Extracción</strong>{preview.warnings.map((warning, index) => <span key={`${index}-${warning}`}>{warning}</span>)}</div>}
            {analysis && <section className="gemini-full-content"><div className="gemini-analysis-summary"><strong><CheckCircle2 size={14} /> Análisis y traducción completados</strong><span>{analysis.processedChunks}/{analysis.totalChunks} fragmentos · {analysis.originalContent.length.toLocaleString('es')} caracteres · {analysis.model}</span></div><details className="gemini-content-details"><summary>Ver texto original completo</summary><pre>{analysis.originalContent}</pre></details><details className="gemini-content-details"><summary>Ver traducción completa al español</summary><pre>{analysis.spanishContent}</pre></details></section>}
          </div>
        </div>
        <div className="page-import-footer"><div><strong>Revisión antes de importar</strong><span>La primera imagen seleccionada se guarda como portada y las demás van a la galería. El archivo descargable se agrega después. Gemini no descarga archivos ni sobrescribe datos sin tu confirmación.</span></div><div className="modal-actions"><button type="button" className="ghost-button" onClick={requestClose}>Cancelar</button><button type="button" className="primary-button atlas-import-save" onClick={() => void submit()} disabled={saving || analyzing || (!savedPageEntity && (!form.name.trim() || (entityType === 'asset' && baseIds.length === 0) || Boolean(entityType === 'asset' && duplicate && !duplicateConfirmed) || Boolean(entityType === 'base' && duplicateBase && !duplicateConfirmed)))}>{saving ? <><LoaderCircle size={14} className="spin" /> Guardando...</> : savedPageEntity ? 'Cerrar' : <><CheckCircle2 size={14} /> {entityType === 'base' ? (targetBaseId ? 'Guardar base' : 'Importar base') : (updateExisting && duplicate ? 'Actualizar asset' : 'Importar asset')}</>}</button></div></div>
      </>}
      {notice && <div className="page-import-notice">{notice}</div>}
      {error && <div className="form-error booth-import-error">{error}</div>}
      {!preview && error && <div className="page-import-manual-fallback"><div><strong>¿No se puede leer esta página?</strong><span>Continúa con el formulario manual. Podrás completar el nombre, creador, categoría, enlaces y bases sin utilizar Gemini.</span></div><button type="button" className="secondary-button" onClick={() => onManualImport(url.trim())}>Continuar con importación manual</button></div>}
      {!preview && !error && <div className="page-import-empty"><Search size={27} /><strong>Primero lee una página pública</strong><span>Se extraen el texto visible recibido, metadatos, imágenes y enlaces disponibles. El contenido que cargue solo mediante scripts o que esté restringido puede no estar accesible. No se intentan superar inicios de sesión, captchas ni restricciones.</span></div>}
    </div>
    </div>
    {confirmDirty && <DirtyCloseConfirmModal onCancel={() => setConfirmDirty(false)} onDiscard={() => { setConfirmDirty(false); onClose() }} />}
  </>
}

function GeminiSettingsPanel({ configured, initialModel, secureStorageAvailable, storageBackend, busy, onSave, onTest, onRemove }: {
  configured: boolean
  initialModel: string
  secureStorageAvailable: boolean
  storageBackend: string
  busy: boolean
  onSave: (apiKey: string, model: string) => Promise<void>
  onTest: () => Promise<GeminiConnectionResult>
  onRemove: () => Promise<void>
}) {
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [model, setModel] = useState(initialModel || DEFAULT_GEMINI_INTERACTIONS_MODEL)
  const [models, setModels] = useState<GeminiModelOption[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [connection, setConnection] = useState<GeminiConnectionResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  useEffect(() => setModel(initialModel || DEFAULT_GEMINI_INTERACTIONS_MODEL), [initialModel])

  const refreshModels = async () => {
    setLoadingModels(true)
    setError(null)
    try {
      if (apiKey.trim()) {
        await onSave(apiKey, model)
        setApiKey('')
      }
      const available = await window.library.listGeminiModels()
      setModels(available)
      if (!available.some((item) => item.name === model) && available.length === 0) {
        setError('Google no devolvió modelos compatibles para esta API Key. Comprueba la clave y vuelve a intentarlo.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la lista de modelos.')
    } finally { setLoadingModels(false) }
  }

  useEffect(() => {
    let active = true
    setLoadingModels(true)
    // The main process returns the documented Interactions model catalogue even
    // before an API key exists, and merges it with models.list once configured.
    window.library.listGeminiModels()
      .then((available) => { if (active) setModels(available) })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'No se pudo cargar la lista de modelos.') })
      .finally(() => { if (active) setLoadingModels(false) })
    return () => { active = false }
  }, [configured])

  const save = async (test: boolean) => {
    setError(null)
    setConnection(null)
    try {
      const enteredNewKey = Boolean(apiKey.trim())
      const alreadyConfigured = configured
      await onSave(apiKey, model)
      if (enteredNewKey) {
        setApiKey('')
        if (alreadyConfigured) {
          const available = await window.library.listGeminiModels()
          setModels(available)
        }
      }
      if (test) {
        const result = await onTest()
        setConnection(result)
        setModels(result.models)
        if (!result.reachable) setError(result.message)
        else if (!result.models.some((item) => item.name === model) && result.models.length > 0) {
          setError(`La conexión funciona, pero ${model} no aparece entre los modelos disponibles para tu API Key. Puedes elegir otro modelo de la lista.`)
        }
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración de Gemini.') }
  }

  const remove = async () => {
    setConfirmRemove(false)
    setError(null)
    try { await onRemove(); setApiKey(''); setConnection(null); setModels([]) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo eliminar la API Key.') }
  }

  return <>
    <div className="gemini-settings">
    <div className="gemini-key-row">
      <label className="field"><span>API Key de Gemini {configured ? '· clave guardada' : ''}</span><input value={apiKey} onChange={(event) => setApiKey(event.target.value)} type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder={configured ? 'Deja vacío para conservar la clave actual' : 'Pega tu API Key de Google AI Studio'} maxLength={500} /></label>
      <button type="button" className="ghost-button gemini-reveal-button" onClick={() => setShowKey((value) => !value)} disabled={busy}>{showKey ? 'Ocultar' : 'Mostrar'}</button>
    </div>
    <label className="field"><span>Modelo de Gemini · {loadingModels ? 'cargando catálogo…' : models.length ? `${models.length} modelos compatibles` : 'catálogo integrado'}</span><select value={model} onChange={(event) => setModel(event.target.value)}>
      <optgroup label="Devueltos por tu API Key">
        {models.filter((item) => item.apiListed).map((item) => <option key={item.name} value={item.name}>{item.displayName} ({item.name})</option>)}
      </optgroup>
      <optgroup label="Compatibles con Interactions API · acceso por verificar">
        {models.filter((item) => !item.apiListed).map((item) => <option key={item.name} value={item.name}>{item.displayName} ({item.name})</option>)}
      </optgroup>
      {model && !models.some((item) => item.name === model) && <option value={model}>{model} · preferencia guardada (no verificada)</option>}
    </select>{models.find((item) => item.name === model)?.description && <small className="field-hint">{models.find((item) => item.name === model)?.description}</small>}</label>
    <div className={`gemini-storage-status ${secureStorageAvailable ? 'secure' : 'unavailable'}`}><ShieldCheck size={15} /><span>{secureStorageAvailable ? `Almacenamiento cifrado del sistema disponible (${storageBackend}). La clave nunca se envía al renderer.` : `Almacenamiento seguro no disponible (${storageBackend}). No se guardará la clave en texto plano; revisa el almacén de credenciales del sistema.`}</span></div>
    <div className="settings-actions wrap">
      <button type="button" className="secondary-button" onClick={() => void save(false)} disabled={busy || (!apiKey.trim() && !configured && !model)}><CheckCircle2 size={14} /> Guardar configuración</button>
      <button type="button" className="ghost-button" onClick={() => void refreshModels()} disabled={busy || loadingModels || (!configured && !apiKey.trim())}><RefreshCw size={14} className={loadingModels ? 'spin' : ''} /> Actualizar modelos ({models.length})</button>
      <button type="button" className="ghost-button" onClick={() => void save(true)} disabled={busy || (!configured && !apiKey.trim())}><Activity size={14} /> Probar conexión</button>
      {configured && <button type="button" className="ghost-button danger" onClick={() => setConfirmRemove(true)} disabled={busy}><Trash2 size={14} /> Eliminar clave</button>}
    </div>
    {models.length > 0 && <div className="gemini-model-list-status"><CheckCircle2 size={14} /><span>{models.filter((item) => item.apiListed).length} modelos devueltos por tu API Key y {models.filter((item) => !item.apiListed).length} modelos del catálogo oficial de Interactions API. Los modelos del segundo grupo se pueden seleccionar y probar; el acceso depende de tu proyecto.</span></div>}
    {connection && <div className={`gemini-connection ${connection.reachable ? 'ok' : 'error'}`}><span className="gemini-connection-dot" /><div><strong>{connection.reachable ? 'Conexión disponible' : 'No se pudo conectar'}</strong><span>{connection.message}</span></div></div>}
    {error && <div className="form-error">{error}</div>}
    <p className="gemini-privacy-note">La clave se cifra con Electron safeStorage en el proceso principal y no se devuelve al renderer. Desde mayo de 2026, Google AI Studio crea claves de autorización por defecto; las claves estándar sin restricciones pueden ser rechazadas. Las solicitudes de análisis envían a Google el contenido público extraído de la página; no envíes datos privados. El uso de la API está sujeto a los límites y condiciones de tu proyecto de Google.</p>
    </div>
    {confirmRemove && <ConfirmPromptModal
      title="Eliminar API Key"
      message="La clave guardada en este equipo dejará de estar disponible. Podrás registrar otra cuando lo necesites."
      confirmLabel="Eliminar clave"
      onCancel={() => setConfirmRemove(false)}
      onConfirm={() => void remove()}
    />}
  </>
}


function LayoutPicker() {
  const [layout, setLayout] = useState(() => document.documentElement.dataset.layout || 'classic')
  const choose = (next: string) => {
    setLayout(next)
    document.documentElement.dataset.layout = next
    try { localStorage.setItem('ui-layout', next) } catch { /* sin almacenamiento */ }
  }
  const options = [['classic', 'Clásico'], ['sidebar', 'Barra lateral'], ['rail', 'Riel'], ['dock', 'Dock'], ['consola', 'Consola'], ['galeria', 'Galería']]
  return <div className="appearance-setting-block layout-picker"><span className="appearance-setting-label">Diseño de la interfaz</span><div className="layout-options">{options.map(([id, name]) => <button type="button" key={id} aria-pressed={layout === id} onClick={() => choose(id)}><i className={`layout-thumb thumb-${id}`} aria-hidden="true" />{name}</button>)}</div></div>
}

function SettingsNav() {
  const [tab, setTab] = useState('apariencia')
  const nav = useRef<HTMLElement | null>(null)
  useEffect(() => { nav.current?.parentElement?.setAttribute('data-tab', tab) }, [tab])
  return <nav ref={nav} className="settings-nav" aria-label="Secciones de ajustes">{[['apariencia', 'Apariencia'], ['archivos', 'Archivos'], ['gemini', 'Gemini AI'], ['seguridad', 'Seguridad y acceso']].map(([id, name]) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{name}</button>)}</nav>
}

function BackupCard() {
  const [message, setMessage] = useState('')
  const run = async (action: 'export' | 'restore') => {
    setMessage('')
    try {
      const api = (window as unknown as { backup: Record<'export' | 'restore', () => Promise<string | null>> }).backup
      const folder = await api[action]()
      if (folder) setMessage(`Respaldo guardado en ${folder}`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo completar el respaldo.') }
  }
  return <section className="settings-card backup-card"><h3>Respaldo de la biblioteca</h3><p>Guarda tus fichas, favoritos, portadas y fondos. No incluye los archivos descargados de cada asset. Restaurar requiere modo administrador.</p><div className="settings-actions"><button type="button" className="primary-button" onClick={() => void run('export')}>Crear respaldo</button><button type="button" className="secondary-button" onClick={() => void run('restore')}>Restaurar respaldo</button></div>{message && <p role="status">{message}</p>}</section>
}
