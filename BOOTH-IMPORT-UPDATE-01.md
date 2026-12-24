# BOOTH Import Update 01 — Importador de fichas por URL

## Objetivo

Añadir al Modo administrador un flujo de importación puntual desde una página pública de producto de BOOTH. El enlace de origen crea una ficha de biblioteca y recupera metadatos e imágenes de presentación. El archivo descargable del creador permanece como una acción separada.

## Flujo de uso

1. Activar **Modo administrador** en Configuración.
2. Pulsar **Importar URL** en la barra superior.
3. Pegar una dirección de producto, por ejemplo `https://booth.pm/en/items/6538026`.
4. Pulsar **Analizar enlace**.
5. Revisar la vista previa y corregir nombre, creador, descripción, categoría y formato.
6. Elegir si se registrará como **Asset / complemento** o **Base de avatar**.
7. Para un asset, confirmar manualmente una o varias bases compatibles. El texto de BOOTH solo sugiere; no demuestra compatibilidad técnica.
8. Importar la ficha. La página original queda guardada como `sourceUrl`.
9. Añadir después el `.unitypackage`, `.fbx`, `.zip` u otro archivo desde el gestor de archivos local o mediante un enlace directo autorizado.

## Datos recuperados

- Nombre/título del producto.
- Creador y, cuando se encuentra, URL de su tienda BOOTH.
- Descripción pública (prioriza el contenedor de descripción de la página sobre el resumen de redes sociales).
- URL original del producto.
- Categoría sugerida a partir del título y la descripción; el título tiene prioridad para evitar que los formatos incluidos cambien la categoría principal.
- Formatos sugeridos cuando se mencionan (Unity Package, FBX, Blend, VRM, ZIP, PSD y PNG).
- Una portada y hasta 20 imágenes públicas de presentación alojadas en `booth.pximg.net`.

No se importa ningún precio ni dato de compra. No hay carrito, pago ni descarga del archivo de producto durante este flujo.

## Imágenes: portada y galería separadas

La primera imagen válida se guarda como portada de catálogo (rendición optimizada independiente). Cada imagen detectada se guarda además como imagen de galería en su propio registro/rendición. Por eso la portada cuadrada del catálogo no reemplaza ni recorta la fotografía original usada en la ficha. Las imágenes se guardan localmente en la base SQLite como BLOBs dentro de `asset_previews`; no se enlazan externamente después de importar.

Se aceptan únicamente imágenes HTTPS de `booth.pximg.net` o sus subdominios, con una ruta que incluya el identificador de producto. Se excluyen derivaciones pequeñas `/c/...` y otros dominios. Máximo 20 imágenes por ficha, hasta 12 MB por imagen; las solicitudes se hacen secuencialmente y el contenido HTML también tiene un límite de lectura.

## Almacenamiento actual

La ficha, sus imágenes y sus archivos se guardan en la biblioteca local. La versión Local Only no crea copias remotas ni sincroniza fichas entre usuarios. El archivo descargable sigue siendo independiente y se añade desde un enlace autorizado o mediante importación local.

## Seguridad y límites

- Solo se aceptan enlaces HTTPS de `booth.pm`, `www.booth.pm` o subdominios de BOOTH que tengan ruta `/items/{id}` o una ruta localizada admitida.
- No se siguen redirecciones fuera de BOOTH.
- Una sola página BOOTH por operación; se impone un intervalo mínimo entre solicitudes. No es un crawler masivo.
- Las imágenes se descargan secuencialmente, desde el CDN público permitido y sin redirecciones.
- Si BOOTH devuelve HTTP 403 o 429, el importador no intenta eludir la restricción. Se puede completar la ficha manualmente.
- El parser es de mejor esfuerzo: algunos productos pueden usar una estructura distinta o no publicar todas las imágenes/descripcion; la vista previa permite corregir los campos antes de guardar.
- Esta entrega implementa BOOTH como primer proveedor. Otros marketplaces no están conectados todavía.

## Archivos principales

- `src/main/services/booth-importer.ts`: validación de URL, lectura de página, extracción de metadatos y generación de vista previa.
- `src/main/services/storage.ts`: descarga validada y almacenamiento local de las imágenes públicas.
- `src/main/ipc/register.ts`: protección por Modo administrador, prevención de duplicados e importación en SQLite.
- `src/preload/index.ts`: API segura para la vista previa e importación.
- `src/renderer/src/App.tsx`: botón y modal de importación con revisión manual.
- `src/renderer/index.html`: CSP para previsualizar el CDN público de BOOTH.
- `src/shared/types.ts`: tipos del flujo.
- `tests/booth-importer.test.ts`: pruebas del parser.

## Verificación realizada en este entorno

- Transpilación de sintaxis: 16 archivos TS/TSX, 0 errores de sintaxis.
- Pruebas directas del parser con fixture: 12/12 comprobaciones correctas (título, creador, descripción anidada, formatos, imágenes, portada, categoría japonesa, ausencia de precio, subdominios BOOTH y rechazo de host no permitido).
- Integridad del ZIP: se comprobará después de empaquetar.

## No verificado aquí

No se pudo completar `npm install`/`npm ci`, el typecheck completo, Vitest, build ni abrir Electron, porque el entorno no pudo descargar dependencias desde npm. El fetch directo de Node a BOOTH tampoco está disponible en esta sesión. La página pública de ejemplo sí fue inspeccionada externamente para confirmar la presencia de título, creador, descripción técnica y galería, pero eso no sustituye la prueba del importador desde Windows.

En Windows, ejecutar: `npm install`, `npx install-electron --no`, `npm test`, `npm run typecheck`, `npm run build` y luego `npm run dev`.
