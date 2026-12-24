# VRChat Asset Library — Update 20

## Objetivo

Actualización integral centrada en que el estado local represente la instalación extraída de verdad, no solo el ZIP conservado dentro de la biblioteca administrada. También mejora el refresco, la lectura del estado en el catálogo y la presentación del inicio.

## Cambios

### Estado local fiable
- Cada descarga completada genera un manifiesto pequeño en `userData/install-manifests`, fuera de la carpeta que el usuario puede mover o borrar.
- El estado instalado se verifica contra la carpeta de destino, las entradas principales, el archivo principal y el inventario de archivos/subcarpetas.
- Si falta una ruta registrada o cambia el tamaño de un archivo, se considera que la instalación cambió o está incompleta y se vuelve a ofrecer la descarga.
- La comprobación detecta también la eliminación de archivos dentro de carpetas de texturas, no únicamente la desaparición de la carpeta raíz.
- Para instalaciones con más de 20.000 archivos regulares, el inventario completo se omite para evitar manifiestos enormes; se mantienen las verificaciones de la carpeta, las entradas de primer nivel y el archivo principal.
- Las instalaciones anteriores se migran al nuevo manifiesto la primera vez que se comprueba su estado, cuando la carpeta aún existe.
- Solo se vuelve a inspeccionar en disco la instalación completada más reciente de cada asset/base; las descargas anteriores quedan marcadas como historial. Esto evita escanear varias veces el mismo catálogo en cada actualización automática.

### Refresco
- F5 ejecuta una actualización completa de los datos de la biblioteca.
- Hay una comprobación local automática cada cinco segundos.
- Se evita iniciar dos refrescos F5 simultáneos.
- La revisión local no llama a Google Drive ni a servicios de nube.

### Catálogo e inicio
- Las fichas de assets y bases muestran el estado de su instalación descargada.
- Si la carpeta extraída falta, el estado vuelve a «Volver a descargar» aunque el ZIP siga almacenado internamente.
- La acción principal de una instalación válida abre la carpeta extraída.
- El inicio incluye un resumen compacto de assets instalados, bases instaladas y favoritos, además del atajo F5.

### Historial y almacenamiento
- Limpiar historial conserva la última descarga completada de cada asset/base, ya que ese registro es necesario para detectar si la instalación se eliminó.
- Se actualizó la versión a `0.1.9` en `package.json` y `package-lock.json`.

## Conservación de datos

La actualización no requiere borrar ni recrear la base de datos, la carpeta de datos de Electron ni la biblioteca administrada. Los manifiestos de instalación se guardan en `userData` y se conservan al limpiar el historial antiguo.

## Alcance

Esta actualización mejora la detección del estado local y la experiencia de catálogo/inicio. No sustituye una revisión futura de permisos de nube/administrador ni una modernización de todos los módulos de importación.
