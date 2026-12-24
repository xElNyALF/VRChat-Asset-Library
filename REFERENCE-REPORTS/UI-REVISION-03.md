# UI-REVISION-03

## Resumen
Se implementó una revisión de navegación y fichas de detalle para VRChat Asset Library **sin reconstruir la app** (se mantuvo Electron + React + TypeScript + SQLite). El catálogo principal se conserva y ahora las fichas completas se abren como página interna al seleccionar un asset o una base.

## Objetivo cubierto
- Página completa de detalle para **assets** y para **bases** (no modal, no panel lateral).
- Distribución de producto: galería izquierda + información derecha + contenido relacionado inferior.
- Sección/catálogo de **Bases** en el menú lateral.
- Compatibilidad asset-base navegable (pills/botones internos).
- Conservación de identidad visual oscura/violeta.
- Migración SQLite preservando datos existentes.

## Archivos modificados
- `src/shared/types.ts`
  - Se extendió `AvatarBase` con campos de ficha (creator, description, source/download/format/price/notes, previewKey, galleryKeys).
  - Se agregó `galleryKeys` a `Asset`.
  - Se agregaron tipos/firmas API para `saveBase`, `setBasePreview`, `BaseInput`.
- `src/main/database/database.ts`
  - Migración **v2** (idempotente, preserva datos): agrega columnas de detalle a `avatar_bases` y tablas `asset_images` / `base_images`.
  - Migra `preview_key` existente a galerías (`asset_images`/`base_images`) sin borrar datos.
  - Completa metadatos por defecto para bases demo conocidas (Miltina/Shinano) solo cuando faltaban.
  - Nuevas funciones: `getBase`, `saveBase`, `setBasePreview`; soporte de galería en `mapBase`/`listAssets`.
  - Corrección de textos mojibake en mensajes/demo.
- `src/main/ipc/register.ts`
  - Nuevos handlers IPC: `catalog:save-base`, `catalog:set-base-preview`.
- `src/preload/index.ts`
  - Exposición API: `saveBase`, `setBasePreview`.
- `src/main/services/storage.ts`
  - Refactor de consumo de preview para reutilizar validación/optimización.
  - Nueva función `saveBasePreview`.
- `src/renderer/src/App.tsx`
  - Reestructuración de UI para mantener catálogo y agregar navegación por páginas de detalle.
  - Nuevas vistas/componentes en el mismo archivo: galería (miniaturas, flechas, zoom/lightbox con teclado), `AssetDetailPage`, `BaseDetailPage`, `BaseFormModal`, catálogo de bases.
  - Navegación interna: abrir asset/base, volver al catálogo, breadcrumbs, click en compatibilidad abre base, click en asset relacionado abre asset.
  - Se conserva estado de catálogo (búsqueda/filtros/orden/base/categoría) y se restaura scroll al volver.
  - Estados de almacenamiento/descarga visibles en detalle (no descargado, local, disco desconectado, no encontrado, descargando, error/cancelada).
- `src/renderer/src/styles/app.css`
  - Estilos para páginas de detalle, galería, breadcrumbs, layout responsive, tarjetas relacionadas, catálogo de bases y controles.

## Componentes / piezas creadas (en App.tsx)
- `Gallery` (imagen principal, miniaturas, navegación, lightbox/zoom).
- `AssetDetailPage`.
- `BaseDetailPage`.
- `BaseCard`.
- `BaseFormModal`.
- `CloudSettingsPanel` (se mantuvo, adaptado al nuevo layout).

## Modelo de datos / migraciones
- **SQLite (sin reemplazo de motor):** migración `schema_migrations.version = 2`.
- `avatar_bases`: añade campos `creator, description, source_url, download_url, format, price_type, price_label, notes, preview_key, updated_at`.
- Nuevas tablas de referencias de galería:
  - `asset_images(asset_id, preview_key, sort_order, ...)`
  - `base_images(base_id, preview_key, sort_order, ...)`
- Compatibilidad asset-base sigue siendo **muchos-a-muchos** (`asset_bases`), sin duplicar assets.
- Imágenes de galería se manejan como **referencias** (`preview_key`) y reutilizan el almacenamiento de previews existente; no se agregaron blobs binarios en tablas nuevas.

## Problemas corregidos en esta revisión
- La selección de un asset/base ya no depende de panel lateral/modal: abre ficha completa interna.
- Se agregó apartado independiente de **Bases** con catálogo y ficha propia.
- Se agregó navegación interna entre compatibilidades (asset -> base -> asset relacionado).
- Se preservan filtros/búsqueda/orden y se restaura posición de scroll al volver al catálogo.
- Contadores del sidebar usan cantidades reales del catálogo cargado.
- La ficha de detalle usa el mismo registro seleccionado (consistencia catálogo/detalle).
- Botones/controles del layout reconstruido reciben estilos (evita apariencia “botón blanco nativo”).
- Se corrigió error de arranque por migración SQLite en `sql.js` (`Cannot add a column with non-constant default`) usando default constante para `updated_at` en ALTER TABLE.
- Se corrigió compilación TS por icono inexistente (`Database`).

## Pruebas ejecutadas (reales)
- `npx tsc --noEmit -p tsconfig.json` ✅ PASS
- `npx tsc --noEmit -p tsconfig.node.json` ✅ PASS
- `npx vitest run` ✅ PASS (1 archivo, 6 tests)
- `npx electron-vite build` ✅ PASS
- `npm run dist:portable` ✅ PASS (reconstruyó portable/win-unpacked)
- Smoke test empaquetado (CDP sobre `release\win-unpacked\VRChat Asset Library.exe`): ✅
  - La app renderiza y `window.library` está disponible.
  - Catálogo carga (10 cards de assets visibles en prueba).
  - Click en asset abre ficha completa (título, galería, compatibilidad, info, estado de almacenamiento, botón volver).
  - Volver regresa al catálogo.
  - Pantalla Bases muestra 2 bases.
  - Click en base abre ficha de base (Miltina) con relacionados (8) y grupos por categoría.

## Pruebas NO ejecutadas / pendientes
- No se hizo recorrido manual GUI completo con mouse/teclado en todas las pantallas (solo smoke automatizado por CDP + build/launch).
- No se probó descarga real desde URL externa real (solo lógica/estado UI existente).
- No se probó respaldo/restauración cloud con credenciales reales de Cloudflare R2 / Backblaze B2.
- No se ejecutó `npm run dist:win` (NSIS installer).
- No se agregó soporte de vídeo en galería (el modelo/UI actual soporta imágenes/previews; no se inventaron videos).
- Las “imágenes personalizadas” siguen guardándose en el mecanismo de previews existente (SQLite) por compatibilidad; las galerías nuevas guardan referencias.
- El estado de almacenamiento de bases es informativo (las bases no tienen archivos locales vinculados en DB como los assets).

## Estado de compilación/empaquetado
- Build de app: OK.
- Portable: OK (`release/VRChat-Asset-Library-0.1.0-Portable.exe`).
- Win-unpacked: OK (`release\win-unpacked\VRChat Asset Library.exe`).
