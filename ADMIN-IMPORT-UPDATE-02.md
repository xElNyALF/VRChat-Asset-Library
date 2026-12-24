# VRChat Asset Library — Admin / BOOTH Import Update 02

Esta actualización incorpora las correcciones solicitadas para administrar la biblioteca y comprender mejor los requisitos descritos en publicaciones japonesas de BOOTH.

## 1. Requisitos detectados en japonés

El importador ahora clasifica por separado:

- **Dependencia obligatoria** (`required`). Reconoce instrucciones como `予めインポートをお済ませください`, `必要`, `必須`, `ご使用ください` y `VRChat SDK3.70以降`.
- **Recomendación** (`recommended`). Reconoce expresiones como `推奨`, `任意` y equivalentes comunes en inglés.
- **Versión probada** (`tested-on`). Por ejemplo, `Unity 2022.3.22f1以外での動作は確認しておりません` se muestra como “Probado con Unity 2022.3.22f1”; no se clasifica como requisito mínimo.
- **Característica utilizada** (`feature`). `VRCConstraintを使用しているので` se interpreta como una característica/componente utilizado, no como un paquete adicional que el usuario deba instalar.
- **Mención sin contexto** (`mentioned`). Se conserva cuando la descripción nombra algo sin decir que sea obligatorio u opcional.

El parser normaliza texto japonés y versiones sin espacios, como `VRChatSDK3.70以降`. Una versión mínima `3.70以降` se guarda como `3.70+`.

## 2. Nombre canónico de bases

Cuando el título de BOOTH contiene un alias conocido, el importador sugiere un nombre legible en la biblioteca, conservando siempre el título original japonés en `originalTitle` / `source_title`.

Alias incluidos actualmente:

- `しなの` / `シナノ` / `信濃` → **Shinano**
- `ミルティナ` / `ミルテイナ` / `ミルティーナ` → **Miltina**
- También se reconocen aliases conocidos de Kikyo, Manuka, Selestia, Shinra, Rindo, Moe y Airi.

Esto es un diccionario de nombres conocidos, no una traducción automática universal. Si una base no está en el diccionario, el título original se conserva y el administrador puede editar el nombre mostrado.

## 3. Administrador: editar, borrar y ordenar

Con Modo administrador activo:

- Las operaciones de crear/editar bases y assets quedan protegidas también en IPC, no solo ocultas en la interfaz.
- Clic derecho sobre una tarjeta de asset o base abre la acción **Eliminar del catálogo**.
- Arrastrar y soltar permite reordenar bases.
- Arrastrar y soltar permite reordenar todos los assets desde el catálogo general con **Orden manual** seleccionado.
- El orden se guarda en SQLite mediante `sort_order` y sobrevive al reinicio.
- Eliminar una base elimina sus relaciones en el catálogo, pero no borra físicamente los archivos del disco.

La reordenación de assets se desactiva cuando hay filtros activos para evitar que una lista parcial sobrescriba el orden global.

## 4. Persistencia y migración

La migración de base de datos v6 agrega, si faltan:

- `source_title` para conservar el título publicado originalmente.
- `sort_order` para guardar el orden manual.
- `relation` en las tablas de requisitos.

Los registros existentes se mantienen y reciben un orden inicial estable.

## 5. Prueba específica del ejemplo japonés

Se añadió un caso de prueba para una descripción con:

- `liltoon`
- `VRChat SDK3.70以降`
- `VRCConstraintを使用しているので...`
- `unity2022.3.22f1以外での動作は確認しておりません`

El resultado esperado es:

| Texto detectado | Clasificación | Versión |
|---|---|---|
| lilToon | Obligatorio | — |
| VRChat SDK | Obligatorio | 3.70+ |
| VRC Constraint | Característica utilizada | — |
| Unity Editor | Versión probada | 2022.3.22f1 |

También se prueba que `しなの` sugiera **Shinano** y que se conserve el título japonés original.

## 6. Cómo ejecutar en Windows

Requisitos: Windows 10/11, Node.js 22.16.0 o superior y npm.

1. Extrae el ZIP.
2. Abre la carpeta `VRChat-Asset-Library-DEV`.
3. Ejecuta `INSTALL_AND_START.bat`.
4. Activa Modo administrador desde Configuración.
5. Usa **Importar URL** para probar una publicación BOOTH pública.
6. Revisa y confirma el tipo, nombre, requisitos y compatibilidad antes de guardar.

Para generar instalador NSIS y versión portátil, ejecuta `BUILD_WINDOWS.bat`.

## 7. Límites conocidos

- Los nombres japoneses solo se convierten automáticamente cuando coinciden con un alias conocido; no se llama a un servicio externo de traducción.
- El parser extrae metadatos públicos de la página. Si BOOTH bloquea una petición (por ejemplo, 403/429), no intenta eludir ese bloqueo.
- El importador de ficha no descarga un `.unitypackage`, `.fbx` ni archivo de pago. Los archivos se añaden por separado mediante importación local o un enlace directo autorizado.
- La disponibilidad de un requisito se compara con los recursos/archivos registrados en esta biblioteca. No inspecciona un proyecto Unity externo ni demuestra qué paquetes están instalados dentro de Unity.
- Este entorno permitió pruebas directas del parser y comprobación sintáctica TypeScript/TSX, pero no una instalación limpia de las dependencias ni un arranque/compilación Electron completa. La compilación debe verificarse en Windows mediante `BUILD_WINDOWS.bat`.
