# UI-REDESIGN-07

## Resumen
Se aplicó un rediseño visual integral **sobre el proyecto existente** (sin reconstrucción desde cero, sin eliminar funciones, sin cambiar tecnologías) para acercar la app a la identidad solicitada:

- Glassmorphism / dashboard premium de escritorio.
- Biblioteca/launcher digital (no tienda).
- Catálogo con portadas cuadradas.
- Página de detalle inmersiva (sin sidebar, con volver y breadcrumbs).

Tecnologías conservadas: **Electron + React + TypeScript + Vite + SQLite**.

## Archivos modificados
- `src/renderer/src/App.tsx`
  - Top bar nueva: marca + buscador global + descargas + indicador de sincronización + indicador de almacenamiento + ajustes + controles de ventana.
  - Sidebar rediseñada y colapsable; secciones: Biblioteca (Inicio, Todos los assets, Favoritos, Descargas), Bases, Categorías, Sistema (Configuración, Almacenamiento, Sincronización).
  - Modo inmersivo en detalle: oculta sidebar y usa ancho completo.
  - Catálogo con cabecera de biblioteca, filtros/ordenamiento y tarjetas cuadradas.
  - Tarjetas de asset/base con portada cuadrada (`1/1`), `object-fit: cover`, crop configurable (offset/scale) sin modificar originales.
  - Editor de encuadre de portada (mover X/Y, zoom, restablecer, guardar).
  - Detalle de asset/base con galería grande (contain, backdrop difuso para formatos no horizontales), miniaturas, contador, lightbox.
  - Panel derecho sin información comercial (sin precios/moneda/compra/promos). Muestra compatibilidad, info técnica, descripción, enlaces/origen, estado y acción principal adaptativa.
  - Secciones inferiores: descripción extendida, formatos/archivos, bases compatibles / assets relacionados.
  - Navegación interna conserva estado de catálogo (filtros/búsqueda/orden/scroll) al volver.

- `src/renderer/src/styles/app.css`
  - Capa de estilos UI-REDESIGN-07 (overrides): fondo con profundidad, paneles glass, blur, bordes/sombras suaves.
  - Top bar con buscador integrado.
  - Sidebar colapsable y estilo launcher.
  - Tarjetas cuadradas tipo biblioteca visual.
  - Layout de detalle 58/42 (desktop), galería controlada, paneles.
  - Modal de editor de portada.
  - Ajustes responsive (desktop/ventanas estrechas) y `prefers-reduced-motion`.

- `src/shared/types.ts`
  - Se agregaron campos de encuadre de portada: `coverOffsetX`, `coverOffsetY`, `coverScale` en `Asset` y `AvatarBase`.
  - Se agregaron métodos API `setAssetCover` / `setBaseCover`.

- `src/main/database/database.ts`
  - Migración SQLite v3 (aditiva, preserva datos): columnas de encuadre de portada para `assets` y `avatar_bases`.
  - Mapeo de nuevos campos en assets/bases.
  - Funciones `setAssetCover` / `setBaseCover` (validación/clamp + persistencia).

- `src/main/ipc/register.ts`
  - Handlers IPC para guardar encuadre de portada de asset/base.

- `src/preload/index.ts`
  - Bridge expuesto: `setAssetCover` / `setBaseCover`.

## Cambios funcionales/UX importantes
- **No tienda/no marketplace:** se eliminó la UI de precio/etiqueta comercial de las fichas y formularios de asset/base. No hay carrito, compra, moneda, promociones ni CTA comercial.
- **Portadas cuadradas en catálogo:** cards con proporción 1:1 y `object-fit: cover`.
- **Ajuste manual de portada:** modal para mover/zoom/restablecer/guardar encuadre (solo miniatura; no modifica el archivo original).
- **Detalle inmersivo:** sidebar oculto en detalle, botón volver, breadcrumbs, layout amplio.
- **Galería:** imagen principal completa con `object-fit: contain`, backdrop difuso para imágenes verticales/cuadradas (la imagen original queda al frente), miniaturas, navegación, contador y lightbox.
- **Estados/acciones:** botón principal adapta (abrir ubicación / descargar asset / abrir página original / sin origen). Estados locales/nube visibles.
- **Compatibilidad y relacionados:** chips de base abren ficha de base; sección inferior con relacionados/compatibles.

## Pruebas ejecutadas (reales)
- `npx tsc --noEmit -p tsconfig.json` ✅ PASS
- `npx tsc --noEmit -p tsconfig.node.json` ✅ PASS
- `npx vitest run` ✅ PASS (1 archivo, 6 tests)
- `npx electron-vite build` ✅ PASS
- `npm run dist:portable` ✅ PASS (portable + win-unpacked generados; firma omitida por configuración)

## Smoke/E2E visual automatizado (real)
Se ejecutó la app empaquetada `release\win-unpacked\VRChat Asset Library.exe` con CDP (viewport 1366x728) y se generaron capturas reales:
- `screenshots/ui-redesign-07/catalog-home-1366x728.png`
- `screenshots/ui-redesign-07/asset-detail-1366x728.png`
- `screenshots/ui-redesign-07/asset-detail-bottom-1366x728.png`
- `screenshots/ui-redesign-07/bases-catalog-1366x728.png`
- `screenshots/ui-redesign-07/base-detail-1366x728.png`

Comprobación smoke automatizada observada: la app cargó, renderizó catálogo/bases/detalles y permitió navegación por clicks automatizados para captura.

## Validación pendiente / no completada
- **No hubo recorrido manual completo** en la GUI (solo smoke automatizado + capturas CDP).
- No se validó manualmente:
  - interacción completa del editor de encuadre (guardar y ver resultado en tarjeta) en sesión GUI real,
  - favoritos/hover/selección en todos los casos,
  - cambio manual de miniaturas y lightbox por teclado/ratón en uso real,
  - descarga real externa (inicio/cancelación/reanudación) con un archivo real,
  - flujo real R2/B2 con credenciales reales (backup/restore/sync),
  - desconexión real de disco externo y estados resultantes,
  - abrir ubicación/archivos locales en todos los escenarios.
- Responsive visual no verificado con capturas en **1920x1080** y **1024x768** (solo 1366x728 capturado).
- No se probaron cargas reales de imágenes del usuario en todos los formatos (vertical/horizontal/cuadrada/panorámica) dentro de esta pasada; la galería implementa `contain` + backdrop difuso y las portadas usan crop configurable.
- No se ejecutó `npm run dist:win` (instalador NSIS).
- No se implementó reproductor de video en galería (no hay modelo/flujo real de video en la app actual; no se inventó contenido). Los archivos descargables siguen separados de imágenes.

## Notas / riesgos
- La UI elimina precio/comercial de la interfaz, pero los campos `priceType/priceLabel` siguen existiendo en el modelo por compatibilidad (se guardan como "Desconocido"/vacío desde la UI).
- La base de datos recibe migración aditiva v3 para encuadre de portada; probado por compilación/ejecución empaquetada smoke, pero conviene validar con una copia real de DB de usuario.
- Hay estilos antiguos + overrides nuevos en `app.css` (funciona, pero sería recomendable una limpieza futura).
- "Inicio" y "Todos los assets" apuntan al catálogo principal (Inicio resetea filtros/búsqueda); se puede separar más si se desea una pantalla de inicio distinta.

## Estado
- Rediseño UI-REDESIGN-07 aplicado en código.
- Compilación/tests/build/portable: OK.
- Capturas reales: generadas.
- **Pendiente validación manual completa** antes de darlo por cerrado al 100%.
