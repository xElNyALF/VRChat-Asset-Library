# Update 24 — Integración de mejoras de interfaz

## Base
- Parte del proyecto completo VRChat Asset Library Update 23 (0.1.12, biblioteca local).
- Conserva la biblioteca local, categorías visibles, F5, detección periódica de instalaciones, descargas, extracción, Google Drive por enlace y Gemini.

## Integraciones de CAMBIOS-UI.zip
- Menú `•••` para administrar tarjetas de assets y bases (solo visible en modo administrador).
- Indicadores unificados de estado de instalación.
- Navegación de regreso que conserva pantalla, filtros, búsqueda, orden y posición del catálogo; pila de detalles para abrir recursos relacionados.
- Accesibilidad de modales: foco, teclado Escape/Tab y confirmación al cerrar formularios con cambios sin guardar.
- Confirmaciones visuales para eliminar la API Key de Gemini y limpiar el historial.
- Mejoras de tema claro/oscuro, colores de acento, foco visible y estilos del centro de descargas.
- Filtros activos visibles y atajo Ctrl+F para enfocar la búsqueda.

## Correcciones realizadas durante la integración
- Si una instalación falta o tiene errores y no existe un enlace directo de descarga, la ficha ofrece abrir la publicación original cuando hay `sourceUrl`.
- El menú de acciones de tarjetas no se renderiza para usuarios que no están en modo administrador.

## Validación
- CSS revisado con PostCSS cuando las dependencias estén disponibles.
- Typecheck, tests y build deben ejecutarse con `npm ci` seguido de `npm run verify`.
- No se incluye `node_modules`, la base de datos del usuario ni sus assets/descargas personales.
