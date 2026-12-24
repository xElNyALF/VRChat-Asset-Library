# Sidebar Navigation Update 01 — Bases

## Objetivo
Eliminar la fila de navegación redundante «Todas las bases» sin perder el acceso al catálogo completo ni los accesos directos a cada base.

## Nuevo comportamiento
- El encabezado de sección `BASES` mantiene el contexto de la sección.
- A su derecha aparece una acción compacta `Ver todas` con un contador del número de bases registradas.
- `Ver todas` abre el catálogo general de bases.
- Debajo permanecen Miltina, Shinano y las demás bases como accesos directos que filtran el catálogo por la base seleccionada.
- `Compartidos` continúa siendo una vista separada para recursos relacionados con más de una base.
- `Agregar base` continúa apareciendo únicamente cuando está activado el Modo administrador.
- En la barra lateral contraída, `Ver todas` se convierte en un icono accesible con tooltip/aria-label.

## Archivos modificados
- `src/renderer/src/App.tsx`
- `src/renderer/src/styles/app.css`

## Verificaciones realizadas
- La antigua fila independiente `Todas las bases` fue eliminada.
- La acción agregada `Ver todas` conserva el acceso a la pantalla `bases`.
- Se mantienen los accesos individuales generados desde `bases.map`.
- Se mantiene el acceso `Compartidos`.
- `Agregar base` sigue condicionado a `adminMode`.
- `App.tsx` se analizó con el parser de TypeScript: sin errores sintácticos.
- Balance de llaves CSS: correcto.

## Pendiente
No se ejecutaron Electron, Vitest ni el typecheck completo porque esta copia no contiene `node_modules`. Ejecutar en Windows:

```powershell
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```
