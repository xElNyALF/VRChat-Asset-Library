# Download Manager Update 15

## Fix de extracción ZIP
- La descarga temporal se guarda como `.part` mientras está incompleta.
- Una vez finalizada y validada su firma ZIP, se renombra a `.zip` antes de invocar `Expand-Archive` en Windows.
- La extracción ya no intenta abrir directamente un archivo `.part`.
- El ZIP temporal se elimina únicamente después de extraer, registrar y almacenar correctamente el archivo principal.
- Si la extracción falla, el ZIP se conserva en la carpeta del asset para recuperación manual.

## Historial
- Añadido el botón **Limpiar historial** al centro de descargas.
- Elimina registros completados, fallidos y cancelados.
- Las descargas en cola, activas o en extracción se conservan.

## Interfaz
- Limita los nombres largos a dos líneas con puntos suspensivos.
- Los errores y rutas largas ahora se ajustan dentro de la tarjeta.
- Se añaden límites de anchura y reglas responsive para evitar que el texto estire el modal.

## Pruebas
- La compilación completa debe ejecutarse en Windows con `npm ci`, `npm run typecheck`, `npm test` y `npm run build`.
- Se recomienda probar un ZIP de Google Drive pequeño y otro grande en el equipo de destino.
