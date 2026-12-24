import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GEMINI_INTERACTIONS_MODEL,
  GEMINI_MODEL_FALLBACKS,
  buildGeminiFallbackOrder,
  buildGeminiFallbackCandidates,
  mergeGeminiModelCatalog,
  shouldTryGeminiQuotaFallback,
  buildGeminiJsonResponseFormat,
  extractGeminiInteractionText,
  normalizeGeminiInteractionModel
} from '../src/shared/gemini-interactions'

describe('Gemini Interactions API migration helpers', () => {
  it('wraps JSON schemas in the REST Interactions API response format', () => {
    const schema = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] }
    expect(buildGeminiJsonResponseFormat(schema)).toEqual({ type: 'text', mime_type: 'application/json', schema })
  })
  it('migrates retired or empty model settings to Gemini 4 Hydrogen', () => {
    expect(normalizeGeminiInteractionModel('gemini-2.5-flash')).toBe(DEFAULT_GEMINI_INTERACTIONS_MODEL)
    expect(normalizeGeminiInteractionModel('models/gemini-2.5-flash')).toBe(DEFAULT_GEMINI_INTERACTIONS_MODEL)
    expect(normalizeGeminiInteractionModel('')).toBe(DEFAULT_GEMINI_INTERACTIONS_MODEL)
  })

  it('tries current compatibility models in a stable order', () => {
    expect(Array.from(GEMINI_MODEL_FALLBACKS)).toEqual(['gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-3.1-flash-lite'])
  })

  it('accepts valid API-discovered model IDs without a hard-coded allow-list', () => {
    expect(normalizeGeminiInteractionModel('gemini-4-hydrogen')).toBe('gemini-4-hydrogen')
    expect(normalizeGeminiInteractionModel('gemini-4-neon')).toBe('gemini-4-neon')
    expect(normalizeGeminiInteractionModel('gemini-4-carbon')).toBe('gemini-4-carbon')
    expect(normalizeGeminiInteractionModel('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite')
    expect(normalizeGeminiInteractionModel('gemini-3.8-flash')).toBe('gemini-3.8-flash')
    expect(normalizeGeminiInteractionModel('gemini-4-argon')).toBe('gemini-4-argon')
    expect(normalizeGeminiInteractionModel('gemini-3.6-flash')).toBe('gemini-3.6-flash')
    expect(normalizeGeminiInteractionModel('gemini-experimental-custom')).toBe('gemini-experimental-custom')
    expect(normalizeGeminiInteractionModel('model name with spaces')).toBe(DEFAULT_GEMINI_INTERACTIONS_MODEL)
  })


  it('builds a fallback sequence from every discovered compatible model without repeating the selected one', () => {
    expect(buildGeminiFallbackOrder('gemini-selected', [
      'gemini-selected', 'gemini-custom-preview', 'gemini-3.8-flash'
    ])).toEqual(['gemini-3.8-flash', 'gemini-custom-preview'])
  })


  it('keeps the fallback chain when models.list returns only the selected model', () => {
    const merged = mergeGeminiModelCatalog([
      { name: 'gemini-4-hydrogen', displayName: 'Hydrogen' },
      { name: 'gemini-4-neon', displayName: 'Neon' },
      { name: 'gemini-3.8-flash', displayName: 'Flash' }
    ], [{ name: 'gemini-4-hydrogen', displayName: 'Hydrogen from API' }])
    expect(buildGeminiFallbackCandidates('gemini-4-hydrogen', merged, 10)).toEqual(['gemini-4-neon', 'gemini-3.8-flash'])
  })

  it('keeps all documented Interactions models visible when models.list returns only one', () => {
    const documented = [
      { name: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen' },
      { name: 'gemini-4-neon', displayName: 'Gemini 4 Neon' },
      { name: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash' }
    ]
    const merged = mergeGeminiModelCatalog(documented, [
      { name: 'gemini-4-hydrogen', displayName: 'Hydrogen from API' },
      { name: 'gemini-3.5-flash', displayName: 'Gemini 3.5 Flash from API' }
    ])
    expect(merged.map((item) => item.name)).toEqual(['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.8-flash', 'gemini-3.5-flash'])
    expect(merged.find((item) => item.name === 'gemini-4-hydrogen')?.apiListed).toBe(true)
    expect(merged.find((item) => item.name === 'gemini-4-neon')?.apiListed).toBe(false)
  })

  it('tries alternate models for generic and model-scoped quota responses, but stops for explicit project-wide billing limits', () => {
    expect(shouldTryGeminiQuotaFallback('You exceeded your current quota, please check your plan and billing details.')).toBe(true)
    expect(shouldTryGeminiQuotaFallback('Rate limit exceeded per model.')).toBe(true)
    expect(shouldTryGeminiQuotaFallback('Project-wide billing budget has been exceeded.')).toBe(false)
  })

  it('extracts only final model_output text from a REST Interactions response', () => {
    const response = {
      steps: [
        { type: 'thought', content: [{ type: 'text', text: 'private reasoning summary' }] },
        { type: 'model_output', content: [{ type: 'text', text: '{"name":"Asset"}' }] }
      ]
    }
    expect(extractGeminiInteractionText(response)).toBe('{"name":"Asset"}')
  })

  it('accepts the SDK-shaped output_text field and tolerates malformed responses', () => {
    expect(extractGeminiInteractionText({ output_text: '  OK  ' })).toBe('OK')
    expect(extractGeminiInteractionText(null)).toBe('')
    expect(extractGeminiInteractionText({ steps: [{ type: 'thought', content: [{ type: 'text', text: 'not final' }] }] })).toBe('')
  })
})
