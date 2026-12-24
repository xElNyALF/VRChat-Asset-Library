# Test report — Update 13

- Confirmado en el código: `downloads.file_name` es el nombre real de la columna SQLite.
- Corregido el mapeo `fileName` → `file_name` en `updateDownload`.
- Conservados los mapeos `receivedBytes` → `received_bytes` y `totalBytes` → `total_bytes`.
- No se modifica ni elimina la base de datos del usuario.
- No se pudo ejecutar la suite completa de npm en esta sesión; realizar prueba de descarga real al instalar.
