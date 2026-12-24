# VRChat Asset Library — Update 27

**Versión:** 0.1.16  
**Base:** Update 26 — Stitch Editorial Glass Remake

## Cambios

### Centro de descargas como pantalla independiente
- La vista de descargas ahora forma parte de la navegación principal; ya no es un modal superpuesto.
- Incluye filtros para todas, en curso, completadas y con error.
- Muestra actividad, velocidad total, destino, progreso, transferencia, estado de extracción y acciones disponibles.
- Permite abrir la ficha del recurso desde el historial y volver a Descargas usando la navegación de retorno.
- El indicador de Descargas permanece visible en la barra superior.

### Descargas en segundo plano durante la navegación
- Los procesos de descarga siguen gestionados por el proceso principal de Electron.
- El componente raíz de React mantiene el listener global de progreso.
- Cambiar a Assets, Modelos y Bases, Favoritos o Ajustes solo cambia la vista; no envía una orden de cancelación.
- Cerrar la vista de Descargas tampoco cancela la transferencia. La cancelación continúa siendo una acción explícita del usuario.

### Fichas de assets y modelos/bases
- Reorganizadas en una cabecera con galería e información resumida.
- La zona inferior separa descripción, compatibilidad, requisitos, publicación original, archivos vinculados y acciones administrativas.
- Se conservan las imágenes, archivos, estados y datos reales del catálogo; no se incorporan registros ficticios de Stitch.

## Conservación

Se conserva la arquitectura local, SQLite, almacenamiento, descargas Google Drive, extracción ZIP, detección local, importación manual/BOOTH, Gemini AI, favoritos y configuración de Update 26. No se incorpora Proyecto Enlace.
