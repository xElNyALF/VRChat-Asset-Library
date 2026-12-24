# Fase 2 — Storage & Unified Scale (Update 09)

## Objetivo

Cerrar la primera implementación de una ubicación central para el contenido binario de la biblioteca y ajustar las fichas de assets/bases a la escala visual del Inicio Premium Library.

## Escala visual

- La ventana Electron mantiene una escala global de 92 % para Inicio, catálogos, detalles, importadores y configuración.
- Las galerías de las fichas se limitan ahora a `clamp(230px, 42vh, 465px)` con un máximo relativo a la ventana.
- Las fichas conservan un ancho máximo de lectura y distribuciones adaptables; no se amplía la vista al abrir un asset o una base.

## Ubicación central del contenido

La carpeta configurada por el usuario almacena:

- `objects/`: originales de assets/bases y archivos descargados, direccionados por SHA-256.
- `previews/`: portadas y galerías.
- `.incoming/`: descargas/restauraciones temporales.
- `backups/`: destino reservado para futuras copias locales.
- `exports/`: destino reservado para futuras exportaciones.
- `library-manifest.json`: versión del formato y mapa de carpetas, sin secretos.

El catálogo SQLite, los metadatos (nombres, descripciones, categorías, favoritos y referencias) y las credenciales cifradas con Electron `safeStorage` permanecen en el perfil local de Windows. Esto permite abrir el catálogo cuando una unidad externa no está conectada y evita transportar secretos cifrados ligados al equipo.

## Migración entre ubicaciones

1. Se detiene el cambio si hay descargas activas escribiendo en `.incoming/`.
2. La aplicación copia cada archivo registrado a `objects/` y verifica su SHA-256.
3. Copia portadas/galerías a `previews/` y verifica que el nombre hash coincide con el contenido.
4. Actualiza en una transacción las rutas de `stored_files`, el historial de descargas y los ajustes de ubicación.
5. Conserva la carpeta anterior. No borra automáticamente ninguna copia antigua.
6. Informa archivos originales o imágenes que no estuvieran disponibles y conserva sus referencias previas para evitar pérdida silenciosa.

Al recuperar una unidad externa que estuvo desconectada, la aplicación intenta migrar las imágenes que hayan quedado temporalmente en el perfil local hacia `previews/` antes de guardar nuevas imágenes.

## Límites

- La ubicación seleccionada contiene archivos originales, imágenes y temporales; el archivo SQLite y las claves no se trasladan.
- `backups/` y `exports/` quedan reservadas en esta fase; no significan que la copia/ exportación completa de toda la biblioteca esté ya implementada.
- Una unidad desconectada impide abrir sus binarios; el catálogo y sus metadatos permanecen disponibles localmente.
- No se elimina la carpeta anterior después de migrar. El usuario debe comprobar el resultado antes de borrarla manualmente.
