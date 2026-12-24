# UPDATE 72 — Separación de catálogos Assets / Bases

Versión de la aplicación: `0.1.43`
Base de trabajo: `UPDATE-71-DOCK-FIX`

## Problema corregido

Las pestañas `Assets` y `Bases` estaban anidadas dentro del primer bloque de `.main-header`. La disposición visual heredada oculta ese bloque mediante `.main-header > div:first-child { display: none !important; }`, por lo que el cambio entre catálogos quedaba invisible, especialmente al explorar Assets filtrados por una Base.

## Cambios

- Se movió el selector de tipo de biblioteca fuera del encabezado ocultable.
- El selector permanece visible tanto al explorar Assets de todas las Bases como al filtrar por una Base concreta.
- La vista de Bases se identifica explícitamente como `Bases`, no como una biblioteca combinada.
- Ambas pestañas muestran el número de registros de su catálogo.
- Los encabezados dejan claro que Assets es un catálogo independiente y que los Assets asociados se filtran por Base; el selector también explica cuándo una Base todavía no tiene Assets vinculados.
- El catálogo de Assets continúa mostrando solo recursos; el filtro por Base enseña los Assets compatibles con esa Base.
- El catálogo de Bases sigue mostrando las fichas de modelos base de forma independiente.

## Relaciones y compatibilidad

- Sin cambios de esquema ni migraciones de SQLite.
- Se conserva la relación muchos-a-muchos `asset_bases`: un Asset puede ser compatible con varias Bases sin duplicar su ficha.
- Se conservan la navegación desde la ficha de una Base hacia sus Assets compatibles y el selector de Bases en los formularios de Assets.
- No se modifica `FamilyLibrary`: el grupo familiar sigue pudiendo compartir tanto Assets como Bases, identificándolos por tipo y manteniendo intactas las fichas personales.
- No se modifican descargas, archivos, requisitos, BOOTH, autenticación ni sincronización familiar.

## Verificación

Se revisaron las condiciones de renderizado y la regla CSS que ocultaba el selector. Este paquete no incluye `node_modules`; por ello, la compilación completa de Electron y las pruebas automatizadas deben ejecutarse en un entorno con dependencias instaladas mediante `npm run verify`.
