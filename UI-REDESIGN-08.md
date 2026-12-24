# UI-REDESIGN-08 — Aurora Glass Launcher

## Dirección visual aplicada

Se reemplaza la presentación visual anterior por una dirección de launcher/dashboard Glassmorphism, inspirada en interfaces de escritorio con paneles de cristal flotantes y dashboards de contenido.

La interfaz conserva la identidad propia de VRChat Asset Library: fondo azul-negro/ciruela, iluminación ambiental lavanda, superficies translúcidas, bordes claros discretos y controles compactos. No se agregan marcas de terceros ni elementos comerciales.

## Cambios en la pantalla de inicio

- Nuevo bloque de bienvenida horizontal con el mensaje «Todo tu contenido. Un solo lugar.»
- Módulo destacado enlazado al primer asset visible del catálogo; utiliza únicamente la portada que ya tiene el asset.
- Métricas basadas en datos reales: cantidad de assets, bases y archivos disponibles localmente.
- Accesos rápidos a Bases, Compartidos y Centro de descargas.
- Se evita usar imágenes inventadas: cuando no existe una portada personalizada, se muestra un placeholder visual.

## Catálogo

- Se mantiene la cuadrícula de portadas 1:1.
- La portada utiliza `object-fit: cover` solo dentro de su miniatura cuadrada; no modifica el archivo original.
- Se mantiene el encuadre configurable de la portada.
- Se simplifica la barra de filtros: la búsqueda global permanece en la barra superior y los filtros de categoría, creador y orden quedan en la zona de catálogo.
- Se refuerza la estética de tarjetas de biblioteca con cristal, sombra ligera y hover discreto.

## Fichas de asset y base

- Se conserva el modo inmersivo: el menú lateral se oculta temporalmente.
- Se mantiene la distribución editorial de galería izquierda e información derecha.
- La galería usa `object-fit: contain` para mostrar la imagen original completa.
- El fondo desenfocado puede acompañar a la imagen, pero no reemplaza ni recorta la fotografía original.
- Las miniaturas siguen siendo una tira horizontal independiente.

## Archivos modificados

- `src/renderer/src/App.tsx`
  - Se añadió `HomeDashboard`.
  - Se conectaron los accesos rápidos a las pantallas ya existentes.
  - Se retiró el buscador duplicado del toolbar de catálogo; la búsqueda global sigue disponible en la barra superior.
  - Se añadió un contador de resultados al toolbar.
- `src/renderer/src/styles/app.css`
  - Se añadió una capa `UI-REDESIGN-08` con la nueva dirección visual.
  - Se redefinieron fondo, barra superior, panel lateral, panel principal, botones, tarjetas, filtros, galería y fichas.
  - Se añadieron ajustes responsive y respeto a `prefers-reduced-motion`.

## Requisitos de imagen conservados

- Portada de catálogo: 1:1 y `object-fit: cover`.
- Galería de detalles: proporción original y `object-fit: contain`.
- La portada y la galería siguen siendo referencias separadas en el modelo de datos.
- La imagen original no se estira, sobrescribe ni convierte en portada automáticamente.

## Verificaciones realizadas en este entorno

- Transpilación sintáctica de los 12 archivos TypeScript/TSX de `src`: sin errores de sintaxis.
- Balance básico de llaves CSS: 1.072 aperturas y 1.072 cierres.
- Confirmada en código la presencia de `HomeDashboard`.
- Confirmada la regla de portada cuadrada `aspect-ratio: 1 / 1`.
- Confirmada la regla de imagen de galería `object-fit: contain`.

## Verificaciones pendientes

No fue posible instalar las dependencias en este entorno: `npm ci --offline` no encontró un paquete en caché y el intento de instalación normal terminó con un error interno de npm. Por ello no se pudo ejecutar el typecheck semántico, Vitest, `electron-vite build`, ni abrir Electron para capturar la interfaz real.

La validación visual final debe hacerse en Windows después de instalar dependencias:

```powershell
npm install
npx install-electron --no
npm run typecheck
npm test
npm run build
npm run dev
```

## Nota

Esta entrega modifica la interfaz y conserva los servicios existentes. No activa ni afirma una integración real con Cloudflare R2 o Backblaze B2; esas funciones dependen de configurar y desplegar el servicio cloud.
