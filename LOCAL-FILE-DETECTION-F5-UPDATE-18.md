# Update 18 — detección de archivos locales y F5

- La lista de descargas informa si la carpeta de instalación registrada sigue existiendo y contiene archivos.
- Si una carpeta extraída se elimina o queda vacía, el asset/base muestra `Archivo eliminado · Descargar de nuevo`, aunque el ZIP original siga conservado en la biblioteca administrada.
- La comprobación se repite cada 5 segundos mientras la aplicación está abierta.
- F5 fuerza una actualización inmediata de la biblioteca, almacenamiento y disponibilidad local sin recargar Chromium ni reiniciar Electron.
- La comprobación ignora enlaces simbólicos y limita el recorrido de carpetas para evitar ciclos o exploraciones excesivas.

## Verificación
- Se revisaron las rutas de IPC, tipos compartidos y estado del renderer.
- `npm run typecheck` no pudo ejecutarse porque este paquete de trabajo no contiene `node_modules` (faltan `@types/node` y `vite/client`). No se afirma que el build esté validado.
