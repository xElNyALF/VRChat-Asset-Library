# ADMIN / IMPORT UPDATE 02 — Changelog

## Detección automática de requisitos BOOTH
- Reconocimiento de descripciones japonesas normalizadas (NFKC).
- `liltoon` + frases de importación previa se clasifica como dependencia obligatoria.
- `VRChat SDK3.70以降` se registra como VRChat SDK obligatorio, versión `3.70+`.
- `VRCConstraintを使用しているので` se clasifica como característica utilizada, no como herramienta de instalación.
- `Unity 2022.3.22f1以外での動作は確認しておりません` se registra como versión probada, no requisito mínimo.
- Conserva el texto de evidencia y permite que el administrador revise los resultados.

## Nombre canónico de bases
- Sugiere nombres reconocidos como `しなの` → `Shinano` y `ミルティナ` → `Miltina`.
- Conserva el título original de BOOTH en `source_title` / `originalTitle`.
- Incluye aliases conocidos para Kikyo, Manuka, Selestia, Shinra, Rindo, Moe y Airi.

## Herramientas de administrador
- Elimina assets/bases desde el menú contextual (clic derecho).
- Reordena bases mediante drag-and-drop.
- Reordena todos los assets desde el catálogo general con Orden manual.
- Persiste `sort_order` en SQLite.
- Valida las operaciones administrativas también en IPC/main process.
- Eliminar una base no borra los archivos físicos del disco.

## Base de datos
- Migración v6: añade source_title, sort_order y relation donde falten.
- Mantiene los títulos y relaciones previos.

## Validación realizada en el entorno de desarrollo
- 16 archivos TS/TSX transpilan sin errores de sintaxis.
- Parser BOOTH: ejemplo japonés comprobado directamente con las 4 clasificaciones esperadas.
- Alias Shinano y Miltina comprobados.
- CSS: llaves balanceadas.
- No se ejecutó una instalación npm limpia ni el arranque/build de Electron en este entorno; hacerlo en Windows con INSTALL_AND_START.bat / BUILD_WINDOWS.bat.
