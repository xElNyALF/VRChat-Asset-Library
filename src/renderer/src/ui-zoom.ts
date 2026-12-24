const STORAGE_KEY = 'vrchat-asset-library.ui-zoom.v1'
const DEFAULT_ZOOM = 1
const MIN_ZOOM = 0.75
const MAX_ZOOM = 1.5
const ZOOM_STEP = 0.05

function clampZoom(value: number): number {
  const stepped = Math.round(value / ZOOM_STEP) * ZOOM_STEP
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(stepped.toFixed(2))))
}

function readSavedZoom(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    return Number.isFinite(stored) && stored > 0 ? clampZoom(stored) : DEFAULT_ZOOM
  } catch {
    return DEFAULT_ZOOM
  }
}

/** Installs Chrome-like Ctrl + mouse-wheel page zoom for the whole app. */
export function installUiZoom(): void {
  let currentZoom = readSavedZoom()
  let lastWheelChangeAt = 0
  let indicatorTimer: number | undefined
  const indicator = document.getElementById('ui-zoom-indicator')

  const showIndicator = (factor: number) => {
    if (!indicator) return
    indicator.textContent = `Zoom ${Math.round(factor * 100)}%`
    indicator.classList.add('visible')
    if (indicatorTimer !== undefined) window.clearTimeout(indicatorTimer)
    indicatorTimer = window.setTimeout(() => indicator.classList.remove('visible'), 850)
  }

  const applyZoom = (requested: number, announce = true) => {
    currentZoom = clampZoom(requested)
    try {
      window.localStorage.setItem(STORAGE_KEY, String(currentZoom))
    } catch {
      // Zoom still works for this session if browser storage is unavailable.
    }
    void window.library.windowSetZoomFactor(currentZoom).catch((error: unknown) => {
      console.warn('No se pudo aplicar el zoom de la interfaz:', error)
    })
    if (announce) showIndicator(currentZoom)
  }

  // Apply the saved value after the renderer/preload APIs are ready.
  applyZoom(currentZoom, false)

  window.addEventListener('wheel', (event: WheelEvent) => {
    if (!event.ctrlKey || event.deltaY === 0) return
    event.preventDefault()
    event.stopPropagation()

    // Avoid multiplying one physical wheel gesture into dozens of steps.
    const now = Date.now()
    if (now - lastWheelChangeAt < 75) return
    lastWheelChangeAt = now

    applyZoom(currentZoom + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP))
  }, { capture: true, passive: false })

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (!event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === '0') {
      event.preventDefault()
      applyZoom(DEFAULT_ZOOM)
      return
    }
    if (event.key === '+' || event.key === '=' || event.key === 'Add') {
      event.preventDefault()
      applyZoom(currentZoom + ZOOM_STEP)
      return
    }
    if (event.key === '-' || event.key === 'Subtract') {
      event.preventDefault()
      applyZoom(currentZoom - ZOOM_STEP)
    }
  }, true)
}
