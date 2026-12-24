# Optimization Update 06 — Offline responsiveness and Gemini resilience

## Qué cambió

### 1. Guardado local

Antes, cada operación administrativa exportaba el archivo SQLite completo y lo escribía sincrónicamente. Como las imágenes también estaban almacenadas como BLOBs, cambiar un nombre podía volver a serializar todas las portadas y galerías.

Ahora:
- Las escrituras se agrupan con una ventana de 180 ms (debounce/coalescing).
- Se conserva el reemplazo atómico del archivo de base de datos.
- Las modificaciones pendientes se fuerzan mediante `flushPendingPersistence()` al cerrar la aplicación y antes de restaurar un backup.
- Las imágenes se guardan separadas en `userData/asset-previews` usando nombres derivados de SHA-256.
- La migración v7 convierte automáticamente los BLOB existentes en archivos locales y deja referencias `file_path` en SQLite.
- Los snapshots de catálogo reinsertan los bytes de imágenes temporalmente, para no romper la portabilidad de copias cloud.

### 2. Inicio y navegación offline

- `app:initial` devuelve datos locales sin esperar una petición al servicio cloud ni el inventario de volúmenes de Windows.
- Los estados de almacenamiento y nube se consultan como tareas separadas en segundo plano.
- El resultado del inventario de discos se almacena 30 segundos y se reutiliza al navegar.
- Los estados definitivos de archivos se envían después mediante `catalog:file-statuses-changed`.
- El monitor de almacenamiento pasa de 10 a 60 segundos.
- El contador de archivos almacenados usa `COUNT(*)`, sin hidratar todos los registros solo para contar.

### 3. Gemini y HTTP 503

- Se conserva `gemini-4-hydrogen` como modelo predeterminado y el sistema de fallbacks configurado.
- HTTP 500/502/503/504 y fallos temporales de red se clasifican como transitorios.
- El modelo seleccionado obtiene hasta dos reintentos con espera progresiva y respeto limitado de `Retry-After`.
- Los modelos alternativos se prueban una vez cada uno, para evitar que un bloqueo remoto deje una espera excesivamente larga.
- Los fallbacks no sustituyen silenciosamente la preferencia del usuario si el problema es una saturación temporal.
- El timeout por solicitud se reduce de 120 a 75 segundos.
- El mensaje final aclara que la biblioteca local continúa funcionando y que el contenido ya extraído se conserva.

## Qué funciona sin Internet

- Consultar y filtrar fichas locales.
- Crear y editar assets y bases.
- Favoritos, categorías, organización y galerías locales.
- Consultar archivos guardados en discos conectados.
- Mantener los ajustes locales.

## Qué requiere Internet

- Leer páginas públicas para importación WEB/BOOTH.
- Enviar texto e imágenes a Gemini y recibir su análisis.
- Respaldo/restauración mediante el servicio cloud.

Un HTTP 503 de Gemini es una respuesta del servicio remoto que indica que no pudo atender la solicitud temporalmente. No es una latencia de SQLite ni demuestra por sí solo que la API Key sea incorrecta. La aplicación ahora reintenta y prueba modelos alternativos; si Google tiene saturación general, el análisis puede seguir sin estar disponible.

## Datos y compatibilidad

- Se añade la migración SQLite v7 para las vistas previas file-backed.
- No se cambia el modelo de las fichas de assets/bases ni se elimina información de usuario.
- Las imágenes antiguas se mueven automáticamente desde BLOB a `asset-previews` al iniciar.
- Los backups exportados continúan incluyendo las imágenes.
- La carpeta `asset-previews` debe conservarse junto al archivo `library.sqlite` dentro del directorio de datos de la aplicación. No borrar manualmente esa carpeta.

## Limitaciones conocidas

- La escritura usa SQL.js; el `export()` de la base de datos sigue siendo una operación síncrona, pero ahora se ejecuta una vez por grupo de cambios y sin BLOBs de imágenes. Para catálogos enormes, una migración futura a SQLite nativo (`better-sqlite3` o equivalente compatible con Electron) podría reducir aún más el coste de serialización, pero requiere empaquetado y pruebas nativas específicas.
- Un error HTTP 503 general de Google no puede resolverse desde el cliente si todos los modelos/API están temporalmente saturados.
