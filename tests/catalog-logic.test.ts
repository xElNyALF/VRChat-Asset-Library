import { describe, expect, it } from 'vitest'
import { categoryDisplayName, filterCatalog, getAvatarAssetScope, getAvatarAssetsForBase, isAllowedHttpUrl, safeFileName } from '../src/shared/catalog-logic'
import type { Asset, AvatarBase } from '../src/shared/types'

const baseFixture = (id: number, name: string, shortName: string, color: string): AvatarBase => ({
  id, name, shortName, color, isDemo: true, creator: 'Creador de prueba', description: '', sourceUrl: null, downloadUrl: null,
  format: 'Unity Package', priceType: 'Desconocido', priceLabel: '', notes: '', previewKey: 'placeholder', galleryKeys: [], files: [], requirements: [],
  coverOffsetX: 0, coverOffsetY: 0, coverScale: 1
})
const miltina = baseFixture(1, 'Miltina', 'M', '#9872ff')
const shinano = baseFixture(2, 'Shinano', 'S', '#6e9cff')
const sample = (id: number, name: string, bases: AvatarBase[], favorite = false): Asset => ({
  id, name, creator: 'Creador', category: 'Ropa', description: 'Asset de prueba', sourceUrl: null, downloadUrl: null,
  format: 'FBX', priceType: 'Gratis', priceLabel: '', notes: '', previewKey: 'dress', galleryKeys: ['dress'], coverOffsetX: 0, coverOffsetY: 0, coverScale: 1, bases, files: [], requirements: [], isFavorite: favorite,
  isDemo: false, createdAt: '', updatedAt: ''
})

const catalog = [sample(1, 'Vestido', [miltina, shinano], true), sample(2, 'Chaqueta', [miltina]), sample(3, 'Uniforme', [shinano])]

describe('filterCatalog', () => {
  it('reutiliza la misma ficha para filtrar una base compatible', () => {
    expect(filterCatalog(catalog, { baseId: miltina.id }).map((asset) => asset.id)).toEqual([1, 2])
    expect(filterCatalog(catalog, { baseId: shinano.id }).map((asset) => asset.id)).toEqual([1, 3])
  })

  it('mantiene un recurso asociado a varios modelos sin crear una sección especial', () => {
    expect(filterCatalog(catalog).map((asset) => asset.id)).toEqual([1, 2, 3])
    expect(filterCatalog(catalog, { baseId: miltina.id }).map((asset) => asset.id)).toContain(1)
    expect(filterCatalog(catalog, { baseId: shinano.id }).map((asset) => asset.id)).toContain(1)
  })

  it('combina búsqueda, categoría, creador y favoritos', () => {
    expect(filterCatalog(catalog, { query: 'SHINANO', favoritesOnly: true }).map((asset) => asset.id)).toEqual([1])
  })

  it('ordena por nombre de forma estable', () => {
    expect(filterCatalog(catalog, { sort: 'name' }).map((asset) => asset.name)).toEqual(['Chaqueta', 'Uniforme', 'Vestido'])
  })
})

describe('URL and filename guards', () => {
  it('accepts only HTTP(S) external URLs', () => {
    expect(isAllowedHttpUrl('https://example.com/file.zip')).toBe(true)
    expect(isAllowedHttpUrl('file:///C:/secret.txt')).toBe(false)
    expect(isAllowedHttpUrl('javascript:alert(1)')).toBe(false)
  })

  it('sanitizes Windows-incompatible filename characters', () => {
    expect(safeFileName('boots<>:"/\\|?*.zip')).toBe('boots_________.zip')
  })
})


describe('avatar-specific asset library', () => {
  const requiredMatch = (matchedAssetId: number) => ({
    key: `dependency-${matchedAssetId}`, name: `Dependencia ${matchedAssetId}`, kind: 'plugin' as const, required: true,
    version: null, evidence: 'Mencionado como obligatorio', confidence: 'high' as const, relation: 'required' as const,
    availability: 'in-library' as const, matchedAssetId, matchedAssetName: `Recurso ${matchedAssetId}`, matchedFileName: null
  })

  it('separa los complementos vinculados de los recursos que solo cumplen requisitos obligatorios', () => {
    const regular = sample(10, 'Vestido compatible', [miltina])
    const dependency = sample(11, 'Shader obligatorio', [miltina])
    const withDependency = { ...regular, requirements: [requiredMatch(dependency.id)] }
    const scopedBase = { ...miltina, requirements: [requiredMatch(dependency.id)] }
    const scope = getAvatarAssetScope([withDependency, dependency], scopedBase)

    expect(scope.compatibleAssets.map((asset) => asset.id)).toEqual([regular.id])
    expect(scope.requiredAssets.map((asset) => asset.id)).toEqual([dependency.id])
    expect(getAvatarAssetsForBase([withDependency, dependency], scopedBase).map((asset) => asset.id)).toEqual([regular.id])
    expect(getAvatarAssetsForBase([withDependency, dependency], scopedBase, true).map((asset) => asset.id)).toEqual([regular.id, dependency.id])
  })

  it('no oculta recursos que solo aparecen como requisitos recomendados o sin correspondencia local', () => {
    const regular = sample(20, 'Accesorio recomendado', [miltina])
    const recommendedRequirement = {
      key: 'recommended-dependency', name: 'Shader recomendado', kind: 'shader' as const, required: false,
      version: null, evidence: 'Se recomienda', confidence: 'high' as const, relation: 'recommended' as const,
      availability: 'in-library' as const, matchedAssetId: 21, matchedAssetName: 'Shader recomendado', matchedFileName: null
    }
    const baseWithRecommendedRequirement = { ...miltina, requirements: [recommendedRequirement] }
    const scope = getAvatarAssetScope([regular], baseWithRecommendedRequirement)

    expect(scope.compatibleAssets.map((asset) => asset.id)).toEqual([regular.id])
    expect(scope.requiredAssets).toEqual([])
  })

  it('no duplica un mismo asset cuando sirve para varias bases', () => {
    const shared = sample(12, 'Accesorio compartido', [miltina, shinano])
    expect(getAvatarAssetsForBase([shared], miltina).map((asset) => asset.id)).toEqual([shared.id])
    expect(getAvatarAssetsForBase([shared], shinano).map((asset) => asset.id)).toEqual([shared.id])
  })

  it('presenta las categorías con nombres más específicos sin cambiar los valores almacenados', () => {
    expect(categoryDisplayName('Ropa')).toBe('Vestimentas')
    expect(categoryDisplayName('Zapatos')).toBe('Calzado')
    expect(categoryDisplayName('Accesorios')).toBe('Accesorios')
  })
})
