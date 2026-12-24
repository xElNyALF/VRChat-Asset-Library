# VRChat Asset Library — Update 16

## Cambios
- Reintento de descargas fallidas o canceladas desde el centro de descargas, reutilizando el asset/base original.
- Acción para abrir la carpeta de instalación de cada descarga completada. La ruta se valida para impedir abrir ubicaciones fuera del destino configurado.
- Tiempo restante estimado durante la descarga cuando el servidor informa el tamaño total y existe una medición de velocidad.
- Mejor ajuste de rutas largas y acciones en el centro de descargas.
- Se conserva el limpiador de historial existente: elimina registros terminados/fallidos/cancelados, nunca archivos instalados ni transferencias activas.
- Se conserva la selección de destino de instalación existente en Configuración.

## Notas de alcance
Esta actualización amplía el centro de descargas existente; no incorpora todavía pausa/reanudación real, sincronización nueva de nube ni un rediseño completo de la biblioteca. Reintentar inicia una descarga nueva y no continúa desde los bytes parciales.

## Pruebas
Pendiente de ejecución de typecheck, pruebas Vitest y build en este entorno. No se ha probado una descarga real desde Google Drive ni el empaquetado Windows.
