# Google Drive Update 13 — Fix de historial de descargas

## Corrección
Se corrigió el mapeo del campo `fileName` del modelo TypeScript a la columna SQLite `file_name` al actualizar registros de descarga. Esto evita el error `no such column: fileName` que detenía las descargas de Google Drive después de recibir el nombre del archivo.

## Datos existentes
No requiere borrar ni recrear la base de datos. La corrección conserva los assets, bases, enlaces y el historial existente.

## Aplicación
Reemplaza la versión anterior por esta actualización y vuelve a iniciar la aplicación. Si una descarga anterior quedó marcada como error, vuelve a pulsar Descargar.
