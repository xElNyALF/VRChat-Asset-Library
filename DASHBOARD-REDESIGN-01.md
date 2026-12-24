# Dashboard Redesign 01 — Atlas Resource Library

## Objetivo
Sustituir el bloque central de bienvenida/promoción (“Centro de recursos VRChat”, texto explicativo y tarjeta grande del logotipo) por un componente funcional basado en contenido real de la biblioteca.

## Cambios
- El bloque principal ahora se titula **Recursos recientes**.
- Presenta hasta tres recursos de la biblioteca, ordenados por `updatedAt` y `createdAt` (más recientes primero; el ID sirve como desempate estable).
- Cada recurso muestra portada cuadrada pequeña, nombre, creador, categoría y estado local.
- Al pulsar una fila se abre la ficha inmersiva del asset correspondiente.
- El botón **Ver biblioteca** lleva al catálogo y conserva el flujo existente de navegación.
- Si no hay recursos, se muestra un estado vacío neutro; no se inventan elementos ni consejos.
- El panel **Estado del sistema**, las estadísticas, accesos rápidos y filtros existentes se conservan.

## Lo que se eliminó del centro
- Mensaje de bienvenida/promoción.
- Párrafo de consejos/instrucciones.
- Tarjeta grande del logotipo Atlas dentro del hero.
- Acciones redundantes “Explorar assets” y “Ver bases” dentro del banner.

## Archivos modificados
- `src/renderer/src/App.tsx`
- `src/renderer/src/styles/app.css`

## Validaciones realizadas
- Transpilación sintáctica de `App.tsx` con TypeScript global: correcta.
- Balance de llaves CSS: correcto.
- Se verificó que `HomeDashboard` recibe y utiliza `onOpenAsset`.
- Se verificó que el componente antiguo `atlas-hero` ya no está en el JSX de Inicio.

## Pendiente
No se ejecutó Electron ni el build completo: esta copia no contiene `node_modules` y la instalación npm no está disponible/estable en el entorno actual. El funcionamiento visual en Windows debe comprobarse con `npm ci` y `npm run dev`.
