# Update 31 — Informe de pruebas

## Comprobaciones realizadas

- Revisión de la lógica de filtrado por base y separación de requisitos obligatorios.
- Pruebas unitarias añadidas para recursos compatibles, correspondencias de requisitos, uso de un mismo asset en varias bases y nombres visibles de categorías.
- Revisión de la navegación desde la ficha del avatar al catálogo filtrado.
- Revisión de la preselección de la base actual en el formulario de assets.
- No se cambió el esquema de SQLite.

## Pendiente

No fue posible completar `npm ci` dentro del tiempo de ejecución disponible. La instalación quedó incompleta, por lo que `npm run typecheck` falló porque faltaban `@types/node` y `vite/client`; `npm test` no pudo iniciar porque Vitest no estaba instalado. No se ejecutó compilación Electron ni prueba visual en Windows.

No se declara una compilación completa como validada. El ZIP se comprueba por separado mediante `unzip -t`.
