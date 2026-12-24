# VRChat Asset Library — Update 22: edición Local Only

## Decisión de producto
La aplicación se centra exclusivamente en una biblioteca local. Se retiran las funciones de cuenta, catálogo global compartido, publicación comunitaria, sincronización y respaldo remoto.

## Cambios
- Se elimina la entrada y pantalla «Multibase».
- Se elimina «Biblioteca global» y sus flujos de consulta/sincronización.
- Se eliminan inicio de sesión, registro, cierre de sesión y gestión de sesión compartida.
- Se eliminan publicar/retirar elementos de un catálogo remoto.
- Se eliminan las llamadas IPC y preload asociadas a Supabase, R2 y B2.
- Se retira el servicio cloud, la configuración Supabase, migraciones y Edge Function del proyecto.
- Se limpia el instalador de Windows para que solo instale las dependencias de la aplicación de escritorio.
- Se conserva la relación local entre cada asset y los modelos de avatar compatibles. No se borra: es parte esencial de encontrar complementos para una base.
- Se conservan las descargas individuales por enlace (por ejemplo, Google Drive), porque no requieren una cuenta ni catálogo global.
- Las bases de datos nuevas ya no crean columnas ni tablas de sincronización remota. Al iniciar, se retira la antigua tabla de trabajos de sincronización y se eliminan las columnas de metadatos cloud antiguas cuando la versión SQLite lo permite; si no, quedan inertes y sin uso.
- Al iniciar, se eliminan los ajustes obsoletos de nube y los archivos locales de sesión/credenciales cifradas pertenecientes a las integraciones retiradas.

## Datos
No es necesario borrar `library.sqlite`, la carpeta de biblioteca ni el destino de descargas. La versión actual no sincroniza ni publica esos datos en ningún servicio compartido.

## Validación
La transpilación de TypeScript/TSX se comprobó de forma estática. El `typecheck`, Vitest y el empaquetado Electron quedan pendientes porque la instalación de dependencias no completó en este entorno.
