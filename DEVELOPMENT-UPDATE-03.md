# VRChat Asset Library — Development Update 03

Fecha: 2026-12-17  
Base: `VRChat-Asset-Library-DEV` (UI Update 02)

## Objetivo

Simplificar la biblioteca para el uso cotidiano, mover las acciones de mantenimiento a un modo administrador explícito y reducir el coste de renderizado durante el desplazamiento por catálogos extensos.

## Cambios implementados

### 1. Navegación
- Eliminada la entrada redundante **Todos los assets** del menú lateral. La pantalla **Inicio** sigue siendo la entrada principal; la búsqueda global y las categorías permiten consultar el catálogo.
- El título de la vista de catálogo general pasa a ser **Biblioteca**.
- Inicio permanece resaltado mientras se consultan resultados de búsqueda o filtros dentro de la vista principal.

### 2. Modo administrador
- Añadido un interruptor **Modo administrador** en Configuración.
- El ajuste se guarda en la tabla `settings` de SQLite con la clave `adminMode`; por defecto está desactivado.
- El estado se carga al iniciar y persiste después de cerrar y volver a abrir la aplicación.
- Con el modo desactivado se ocultan las acciones para agregar bases y assets, editar fichas, cambiar/ajustar portadas, añadir imágenes a galerías, importar archivos al catálogo, eliminar assets y respaldar archivos individuales desde las fichas.
- La gestión de demostraciones también queda bajo el modo administrador.
- Al activarlo aparece un indicador discreto en la barra superior.
- Los manejadores de acciones administrativas comprueban el modo antes de modificar el catálogo.

**Nota:** este modo es una separación de interfaz para el uso normal de la aplicación, no un sistema de autenticación ni una frontera de seguridad frente a alguien que controle el equipo o las herramientas de desarrollo de Electron.

### 3. Optimización de desplazamiento
- Se eliminó el `backdrop-filter` de las tarjetas repetidas del catálogo, tarjetas de bases, tarjetas relacionadas, botones pequeños y chips. Se conserva el aspecto translúcido mediante fondos, bordes y sombras.
- Se redujo el desenfoque de paneles grandes para mantener Glassmorphism con menos trabajo de composición.
- Se añadieron `content-visibility: auto`, `contain` y un tamaño intrínseco estimado para diferir el trabajo de presentación de tarjetas fuera de pantalla.
- Se redujeron las transiciones de tarjetas: ya no animan transformaciones ni sombras grandes durante hover.
- Se quitó una segunda representación desenfocada de la imagen destacada del inicio, evitando decodificar/pintar dos veces el mismo recurso.
- Se añadieron `decoding="async"` a imágenes de tarjetas, miniaturas y galería, manteniendo carga diferida donde corresponde.
- El filtro de catálogo utiliza `useDeferredValue` para que escribir en el buscador no obligue a recalcular toda la lista en cada pulsación.
- Se memoizaron `AssetCard` y `BaseCard`, de modo que los eventos de progreso de descarga no fuerzan el renderizado completo de cada tarjeta cuando sus datos no cambiaron.
- Se precalculan los contadores de assets por base y categoría con `useMemo`, evitando repetir filtros dentro del menú lateral.
- Se añadió `scrollbar-gutter: stable` y `overscroll-behavior: contain` al área de catálogo.

## Validaciones ejecutadas

- Parser oficial de TypeScript: 15 archivos `.ts`/`.tsx`, 0 diagnósticos de sintaxis.
- Balance de llaves CSS: correcto.
- Comprobaciones estáticas del cambio: 11/11 aprobadas, incluyendo eliminación de la entrada redundante, persistencia de `adminMode`, controles condicionados al modo administrador y reglas de optimización.

## Validaciones no ejecutadas

- `npm ci --ignore-scripts --no-audit --no-fund`: agotó el tiempo de espera del entorno.
- `tsc --noEmit -p tsconfig.json`: no pudo iniciar la comprobación completa porque faltan las definiciones `@types/node` y `vite/client` en esta sesión.
- Vitest, build de Electron y captura visual real: no ejecutados por falta de dependencias instaladas.

No se declara compilación ni ejecución visual aprobada en esta entrega.

## Archivos modificados

- `src/renderer/src/App.tsx`
- `src/renderer/src/styles/app.css`
- `src/shared/types.ts`
- `src/main/ipc/register.ts`
- `README.md`

## Pasos de verificación en Windows

Desde la raíz del proyecto:

```powershell
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Después abre Configuración, activa y desactiva Modo administrador y comprueba que el estado se conserva al reiniciar. Desactiva el modo y verifica que no aparecen las acciones de agregar/editar. Actívalo y comprueba que vuelven a aparecer.

Para evaluar rendimiento, desplázate por un catálogo grande mientras se ejecuta una descarga y compara el desplazamiento antes y después de esta actualización.
