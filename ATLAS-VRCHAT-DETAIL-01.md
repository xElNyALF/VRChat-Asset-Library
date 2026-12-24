# Atlas x VRChat — Detail Workspace 01

## Qué cambia

Esta actualización sustituye la ficha individual de una base por un espacio de trabajo de tres zonas:

- La navegación lateral de la biblioteca permanece visible y marca la base abierta.
- La columna central presenta un banner ilustrado VRChat/Atlas, seguido de una cuadrícula de assets compatibles con portadas cuadradas.
- El panel derecho concentra la información de la base y ofrece pestañas de Información, Galería y Archivos.

El banner utiliza una ilustración anime original de ambientación VRChat con geometría gráfica Atlas. No utiliza helicópteros, vehículos ni ciudades militares. La portada real de la base, cuando existe, se muestra como imagen secundaria del banner y mantiene su proporción.

## Interacciones

- Volver conserva el catálogo anterior.
- Abrir un asset desde la colección de una base y volver devuelve a esa base.
- Las tarjetas del centro abren la ficha del asset seleccionado.
- Las pestañas del panel derecho cambian entre información, galería y archivos.
- La descarga, importación, apertura de ubicación y respaldo conservan los handlers existentes.
- Las herramientas de edición continúan sujetas al Modo administrador.

## Archivos modificados

- `src/renderer/src/App.tsx`
- `src/renderer/src/styles/app.css`
- `src/renderer/public/assets/atlas-vrchat-banner.webp` (nuevo)

## Validación realizada en este entorno

- Transpilación/sintaxis TypeScript de App.tsx, main.tsx, main/index.ts y preload/index.ts: correcta.
- Balance de llaves CSS: correcto.
- JSON de package.json: correcto.
- El paquete no incluye `node_modules` incompleto.

## Pendiente de validar en Windows

No se pudo completar `npm ci` en este entorno por timeout durante la descarga de dependencias. Por tanto, no se afirma que Electron se haya ejecutado, ni que se haya generado un instalador. Ejecutar `INSTALL_AND_START.bat` en Windows para instalar dependencias y abrir Electron; después ejecutar `npm run verify` y `BUILD_WINDOWS.bat` para completar la validación y compilación.

## Nota de datos

El banner es arte ambiental genérico para el launcher, no una fotografía que identifique una base concreta. La ficha continúa mostrando las portadas y galerías reales registradas para cada base o asset.
