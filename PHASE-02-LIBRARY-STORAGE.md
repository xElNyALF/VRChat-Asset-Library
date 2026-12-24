# Fase 2 — Almacenamiento central de VRChat Asset Library

## Ubicación gestionada

La carpeta elegida en **Configuración → Ubicación de la biblioteca** contiene todo el contenido binario administrado por la aplicación:

- `objects/`: archivos originales de assets y bases, incluidos los archivos descargados. Se almacenan por SHA-256 para evitar duplicados.
- `previews/`: portadas y galerías de assets y bases.
- `.incoming/`: archivos temporales durante descargas/restauraciones.
- `backups/`: carpeta reservada para copias locales.
- `exports/`: carpeta reservada para exportaciones.
- `library-manifest.json`: identifica el formato y la estructura de la biblioteca, sin credenciales.
- `library-manifest.json`: describe la estructura de la biblioteca.

## Qué permanece en el perfil local

El catálogo SQLite y las credenciales cifradas permanecen en el perfil local de Windows/Electron. Esto permite abrir y consultar el catálogo aunque una unidad externa esté desconectada, y evita transportar credenciales protegidas por el sistema operativo. Los archivos originales y las imágenes permanecen en la ubicación seleccionada.

## Cambiar de ubicación

1. Abre **Configuración → Ubicación de la biblioteca**.
2. Pulsa **Cambiar ubicación** y selecciona la carpeta destino.
3. Confirma la migración.
4. La aplicación copia los archivos registrados, verifica sus SHA-256, copia las portadas/galerías y actualiza las rutas.
5. La aplicación actualiza también las rutas de los archivos registrados y el historial de descargas dentro de la ubicación anterior. No permite cambiar la carpeta mientras haya descargas activas.
6. La carpeta anterior se conserva como respaldo; no se elimina automáticamente.

Si falta algún archivo original o una imagen en la carpeta actual, el cambio informa cuántos quedaron sin migrar y conserva esas referencias antiguas para no ocultar la incidencia. Los archivos ya presentes en el destino se verifican por SHA-256 antes de aceptarse.

## Estructura y coherencia visual

Las páginas de detalle de assets y bases utilizan ahora una escala común, con una galería limitada por el tamaño de la ventana y un ancho máximo de lectura. La escala global de Electron se mantiene en 92 % para Inicio, catálogo, detalles, importadores y configuración; los detalles reducen su galería para que no parezcan ampliados respecto a Inicio.
