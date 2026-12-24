# VRChat Asset Library — Update 25

## Stitch Liquid Glass Remake

Esta actualización integra el lenguaje visual del diseño exportado desde Google Stitch en la aplicación Electron + React existente. El HTML estático de Stitch se utilizó como referencia visual; no se reemplazó la aplicación con páginas de muestra ni con datos ficticios.

### Cambios principales

- Nueva pantalla de Inicio con datos reales del catálogo local, modelos, favoritos y actividad de descargas.
- Navegación lateral actualizada con accesos a Inicio, Biblioteca, Modelos, Favoritos y Descargas.
- Nueva dirección visual oscura con acentos azul hielo y superficies Liquid Glass moderadas.
- Rediseño visual del catálogo, tarjetas, filtros, fichas de recursos, galería, diálogos, centro de descargas y ajustes.
- Adaptaciones para ventanas estrechas, tema claro y preferencia de movimiento reducido.
- Se conserva el comportamiento de Electron, IPC, SQLite, Google Drive, extracción, verificación local, F5, BOOTH, Gemini y administración de la versión base.

### Datos

El paquete contiene código fuente y recursos de la aplicación. No contiene la base de datos personal, ni la carpeta de descargas ni la biblioteca de archivos del usuario. No se deben reemplazar esas carpetas al actualizar.

### Verificación

- Transpilación sintáctica de archivos TypeScript/TSX: comprobada.
- Análisis sintáctico de CSS mediante PostCSS: comprobado.
- Integridad del ZIP: comprobada al empaquetar.
- Typecheck completo, pruebas Vitest y compilación Electron: pendientes; la instalación de dependencias no terminó en el entorno de preparación.
