# UPDATE-75 — electron-updater CommonJS interop hotfix

## Problema corregido

Al ejecutar `INSTALL_AND_START.bat`, el proceso principal de Electron terminaba con:

`SyntaxError: Named export 'autoUpdater' not found`

La causa era importar `autoUpdater` como export nombrado ESM desde `electron-updater` 6.8.12, que se entrega como módulo CommonJS en el entorno de ejecución observado.

## Cambio

`src/main/services/auto-updates.ts` ahora carga el paquete mediante `createRequire(import.meta.url)` y obtiene `autoUpdater` de `module.exports`. Esto evita depender de la detección heurística de exportaciones nombradas CommonJS que falló al iniciar.

No se cambió la lógica de comprobación, descarga o instalación de actualizaciones. Tampoco se cambió la versión de aplicación (`0.1.45`), para mantenerla alineada con el primer tag de publicación documentado (`v0.1.45`).

## Verificaciones realizadas

- Confirmada la eliminación de la importación nombrada problemática.
- Confirmada la presencia de `electron-updater` 6.8.12 en `package.json` y `package-lock.json`.
- Probado el patrón `createRequire` contra un módulo CommonJS de prueba: lectura de `module.exports.autoUpdater` correcta.
- Validado el JSON de `package.json` y `package-lock.json`.
- Validada la integridad del ZIP final.

No se afirma que el build completo de Electron haya sido ejecutado: esta sesión no contiene la dependencia `electron-updater` instalada para una compilación completa y no se ha iniciado la aplicación en Windows.
