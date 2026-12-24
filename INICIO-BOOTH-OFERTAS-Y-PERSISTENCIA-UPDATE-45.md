# Update 45 — Ofertas de BOOTH en Inicio y persistencia del catálogo

## Cambios incluidos
- Inicio incluye una sección compacta de BOOTH con hasta cuatro publicaciones de la categoría 3D Models marcadas como `Sale`.
- La sección de Inicio excluye publicaciones gratuitas y utiliza el filtro de contenido apto para todas las edades que ya aplica el servicio de catálogo.
- Cada oferta abre su publicación original en BOOTH. El enlace `Explorar BOOTH` lleva al catálogo integrado.
- La selección de ofertas de Inicio se conserva en caché local durante 30 minutos para evitar consultas constantes al volver a Inicio.
- La vista principal de BOOTH conserva búsqueda, categoría, modo, orden, filtros de precio, tarjetas ya cargadas, página y metadatos en `localStorage`.
- Al volver a BOOTH restaura el último estado guardado y no ejecuta automáticamente otra búsqueda si ya tiene una consulta completada. El botón `Actualizar` sigue permitiendo una consulta manual.

## Alcance
- No se modificó el servicio de descarga ni la base de datos.
- No se alteró el catálogo de Assets, Bases, favoritos ni el proceso de importación.
- No se cambió la clasificación de seguridad existente en BOOTH.

## Verificaciones
- Transpilación de sintaxis TypeScript/TSX en 20 archivos de `src`: 0 errores de sintaxis.
- Parseo PostCSS de `app.css` y `stitch-remake.css`: correcto.
- Versiones de `package.json` y `package-lock.json`: `0.1.35`.
- Integridad del archivo ZIP: comprobada al crear el paquete.

## Pendiente de verificar en Windows
No se ejecutaron el typecheck completo, Vitest, el build Electron/Vite ni una prueba visual en Windows. El proyecto no contiene `node_modules`, por lo que estas comprobaciones deben ejecutarse tras instalar dependencias en el entorno de desarrollo.
