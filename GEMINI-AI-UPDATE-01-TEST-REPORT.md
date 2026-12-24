# Informe de pruebas — Gemini AI Update 01

Fecha de revisión del paquete: 18 de diciembre de 2026.

## Comprobaciones realizadas

| Comprobación | Resultado | Evidencia / alcance |
|---|---|---|
| Integridad del ZIP recibido | Correcta | `zipfile.testzip()` terminó sin errores; 129 entradas. |
| Copia de seguridad | Creada | Se generó `VRChat-Asset-Library-ADMIN-IMPORT-UPDATE-02-BACKUP.zip` antes de las modificaciones. |
| Revisión de arquitectura | Realizada | Se inspeccionaron Electron, React, TypeScript, SQLite, preload, IPC, formulario manual e importador BOOTH. |
| Conservación de datos / esquema | Sin migración | La clave Gemini y el modelo usan la tabla de ajustes existente; no se modificó el esquema de assets ni se ejecutó una migración. |
| Sintaxis TypeScript/TSX | Correcta | Transpilación de 19 archivos de `src` y `tests`: 0 errores de sintaxis. |
| Tipado estricto del extractor | Correcto | `page-importer.ts` y tipos compartidos pasaron una comprobación estricta aislada con los tipos Node disponibles. |
| Tipado estricto de Gemini | Correcto con límites | `gemini.ts` pasó una comprobación estricta aislada usando contratos tipados de Electron, DB y extractor como stubs; no sustituye al typecheck completo del proyecto. |
| Extracción y validación de destinos | Smoke test correcto | Ejecución real en Node del extractor: 25 IP privadas/reservadas bloqueadas, 4 IP públicas aceptadas, metadatos/autor/formato extraídos, enlace de descarga limitado al mismo host, texto de scripts descartado y 6 URLs inseguras rechazadas. |
| Pruebas unitarias del extractor | Añadidas, no ejecutadas con Vitest | `tests/page-importer.test.ts` cubre IPv4/IPv6, metadatos, enlaces de descarga y URLs no permitidas. La lógica relevante sí se ejercitó con el smoke test Node anterior. |
| Pruebas existentes | Conservadas, no ejecutadas | Las suites existentes de catálogo, galería y BOOTH permanecen en el proyecto. |

## Bloqueo del entorno de compilación

Se intentó `npm ci --ignore-scripts --no-audit --no-fund`, pero la descarga de dependencias no pudo completarse: el registro `registry.npmjs.org` devolvió `EAI_AGAIN` (fallo de resolución DNS) y la instalación quedó incompleta. El `node_modules` parcial no contiene los paquetes ejecutables completos: no hay binarios disponibles de `vitest` ni `electron-vite`, y faltan las definiciones locales de Node y Vite requeridas por el proyecto.

Por ese motivo, **no se declara aprobado** `npm run typecheck`, `npm test`, `npm run build`, el inicio real de Electron ni las pruebas de integración contra Google Gemini. Los comandos de proyecto se intentaron y quedaron bloqueados por la instalación incompleta (`vitest: not found`, `electron-vite: not found` y tipos locales `node` / `vite/client` ausentes). Se necesita un entorno con acceso al registro npm para ejecutar esas comprobaciones.

## Pruebas pendientes con entorno completo

1. `npm ci` e instalación de Electron.
2. `npm run typecheck` completo.
3. `npm test` (incluidas las nuevas pruebas de `page-importer`).
4. `npm run build` y arranque real de Electron.
5. Configuración, guardado, reapertura y eliminación de una API Key de prueba con `safeStorage` del sistema objetivo.
6. Prueba real de conexión con una API Key de Gemini válida y análisis de una página pública que el usuario elija.
7. Verificación manual en la UI: BOOTH, importación manual, importación mediante URL, duplicados, actualización y conservación de assets existentes.

## Límites conocidos de esta entrega

- No se ha podido verificar el backend `safeStorage` en el Windows del usuario; la app informa el backend disponible en tiempo de ejecución y bloquea el backend `basic_text`.
- El extractor de páginas es estático y no renderiza JavaScript. Algunas tiendas dinámicas pueden no exponer toda su información.
- Las páginas que rechacen solicitudes automatizadas, requieran autenticación o captcha deben completarse mediante importación manual.
- Plataforma, etiquetas, tipo de contenido, compatibilidad, versión y advertencias se conservan en Notas por limitaciones del esquema existente.
- La API Key y el acceso real a Gemini dependen de que el usuario configure sus propias credenciales y de la cuota/estado de su proyecto de Google.


## Corrección de compatibilidad Gemini — 18 de diciembre de 2026

Se corrigió el modelo seleccionado por defecto y el endpoint de análisis después de recibir el error de que `gemini-2.5-flash` ya no está disponible para nuevas cuentas.

- Modelo predeterminado actualizado a `gemini-3.5-flash-lite`.
- Preferencias antiguas que contienen `gemini-2.5-*` se migran automáticamente al modelo recomendado sin borrar ni pedir de nuevo la API Key cifrada.
- El análisis y la prueba de conexión usan `POST /v1beta/interactions`, `x-goog-api-key`, `store: false` y `system_instruction`.
- La salida del análisis usa `response_format` con esquema JSON y se lee desde los pasos `model_output` de la respuesta REST.
- Se añadieron pruebas unitarias para la migración del modelo y extracción del texto final.

**Verificación limitada:** la estructura se revisó estáticamente y se ejecutaron pruebas puras de los ayudantes en Node. No fue posible realizar una solicitud real a Google desde el entorno de construcción ni ejecutar Vitest/compilación del proyecto porque `node_modules` no está disponible y el registro npm no pudo resolverse durante la sesión. La prueba real contra la API queda por validar desde el equipo del usuario con su clave ya guardada.
