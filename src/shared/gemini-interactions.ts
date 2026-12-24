import type { GeminiModelOption } from './types'

/** Gemini Interactions API compatibility helpers shared with tests. */
export const DEFAULT_GEMINI_INTERACTIONS_MODEL = 'gemini-4-hydrogen'
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite'
] as const
export const GEMINI_FALLBACK_MODEL = GEMINI_MODEL_FALLBACKS[0]

/** Merge the stable Interactions-compatible catalogue with models returned by this API key. */
export function mergeGeminiModelCatalog(documentedModels: GeminiModelOption[], apiModels: GeminiModelOption[]): GeminiModelOption[] {
  const order = documentedModels.map((model) => model.name)
  const byName = new Map<string, GeminiModelOption>(documentedModels.map((model) => [model.name, { ...model, apiListed: false }]))
  for (const model of apiModels) {
    const id = String(model.name ?? '').replace(/^models\//i, '').trim()
    if (!id || !/^[a-z0-9][a-z0-9._-]{1,127}$/i.test(id)) continue
    byName.set(id, { ...model, name: id, apiListed: true })
  }
  return [...byName.values()].sort((a, b) => {
    const ai = order.indexOf(a.name)
    const bi = order.indexOf(b.name)
    if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi)
    return a.displayName.localeCompare(b.displayName)
  })
}

/** Generic 429s should try alternate models; only an explicit project/billing limit stops failover. */
export function shouldTryGeminiQuotaFallback(message: string, details: unknown = []): boolean {
  const serialized = (() => { try { return JSON.stringify(details) } catch { return String(details) } })()
  const combined = `${message} ${serialized}`.toLowerCase()
  if (/per[_ ]?model|model[_ ]?dimension|dimensions.{0,100}model/i.test(combined)) return true
  return !/project[_ ]wide|per[_ ]?project|project.*budget|billing.*limit|payment.*required|monthly.*budget|account.*suspend|spend[_ ]?cap/i.test(combined)
}

export interface GeminiJsonSchema {
  type: string
  properties: Record<string, unknown>
  required: string[]
}

/** REST Interactions API expects a text response format wrapping its JSON schema. */
export function buildGeminiJsonResponseFormat(schema: GeminiJsonSchema) {
  return { type: 'text' as const, mime_type: 'application/json' as const, schema }
}

/**
 * Model IDs are discovered from the authenticated models.list endpoint.
 * Validate their shape, but do not maintain a stale hard-coded allow-list.
 */
export function normalizeGeminiInteractionModel(value: unknown): string {
  const model = typeof value === 'string' ? value.trim().replace(/^models\//i, '') : ''
  if (model.toLowerCase() === 'gemini-2.5-flash') return DEFAULT_GEMINI_INTERACTIONS_MODEL
  return /^[a-z0-9][a-z0-9._-]{1,127}$/i.test(model)
    ? model
    : DEFAULT_GEMINI_INTERACTIONS_MODEL
}

/**
 * Prioritize known general-purpose multimodal/text models, then include every
 * other API-discovered model that supports generateContent.
 */
export function buildGeminiFallbackOrder(selectedModel: string, availableModels: string[]): string[] {
  const available = new Set(availableModels.map((name) => name.replace(/^models\//i, '')))
  const preferred = [...GEMINI_MODEL_FALLBACKS]
  return [...new Set([
    ...preferred.filter((name) => available.has(name)),
    ...availableModels.map((name) => name.replace(/^models\//i, ''))
  ])].filter((name) => name && name !== selectedModel)
}

/** Prioritize key-listed models, then fall back to the documented Interactions catalogue. */
export function buildGeminiFallbackCandidates(selectedModel: string, models: GeminiModelOption[], maxAlternatives = 10): string[] {
  const apiListed = models.filter((item) => item.apiListed && item.name !== selectedModel).map((item) => item.name)
  const documented = buildGeminiFallbackOrder(selectedModel, models.map((item) => item.name))
  return [...new Set([...apiListed, ...documented])].slice(0, Math.max(0, maxAlternatives))
}


/**
 * REST responses expose final text in model_output steps. Some SDK-shaped
 * responses also expose output_text, so accept both shapes for resilience.
 */
export function extractGeminiInteractionText(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ''
  const response = value as {
    output_text?: unknown
    steps?: Array<{ type?: unknown; content?: Array<{ type?: unknown; text?: unknown }> }>
  }
  if (typeof response.output_text === 'string' && response.output_text.trim()) {
    return response.output_text.trim()
  }
  const parts = (Array.isArray(response.steps) ? response.steps : [])
    .filter((step) => step?.type === 'model_output')
    .flatMap((step) => Array.isArray(step.content) ? step.content : [])
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => String(part.text).trim())
    .filter(Boolean)
  return parts.join('\n').trim()
}
