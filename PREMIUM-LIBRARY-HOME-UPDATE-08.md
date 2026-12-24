# Premium Library Home — Update 08

## Objetivo
Reemplazar la portada de Inicio por una experiencia de biblioteca personal, visual y tranquila. Se conserva la navegación y el catálogo existentes; no se crea una pantalla paralela ni se agregan datos ficticios.

## Diseño
- Hero editorial con el banner local `atlas-vrchat-banner.webp`, mensaje de bienvenida y dos acciones principales: Explorar biblioteca y Ver bases.
- Dos accesos visuales principales: Assets y complementos, y Bases de avatar.
- Las imágenes de las tarjetas se obtienen de las portadas reales guardadas en la biblioteca. Cuando no hay imágenes, se utiliza un icono de respaldo.
- Se eliminan las métricas, los contadores administrativos y el resumen de estado de Inicio.
- Acceso compacto a Favoritos.
- Sección Tus bases con miniaturas reales (hasta cinco, con navegación a la base seleccionada).
- Categorías existentes como accesos compactos.
- Se evita repetir una misma portada en las composiciones visuales.
- Se conservan las acciones y rutas existentes para catálogo, bases, favoritos y categorías.

## Archivos modificados
- `src/renderer/src/App.tsx`: reemplazo de `HomeDashboard`, conexión de Favoritos y accesos a pantallas existentes.
- `src/renderer/src/styles/app.css`: estilos Premium Library, composición adaptable y estados hover discretos.

## Datos y compatibilidad
- Sin cambios en SQLite ni en el formato de datos.
- Sin nuevas dependencias.
- No se crean categorías, assets, bases ni colecciones ficticias.
- La importación sigue estando en la barra superior para evitar duplicar el botón dentro de Inicio.

## Verificaciones ejecutadas
- Transpilación de 16 archivos TypeScript/TSX: sin errores de sintaxis.
- Comprobación estática de los componentes, rutas y recursos visuales de la nueva portada: 6/6.
- Balance de llaves CSS: correcto.
- Comprobación de que el bloque anterior de métricas de Inicio no se utiliza: correcta.

## Pendiente
- `npm run typecheck`: no ejecutable en este entorno porque faltan `@types/node` y `vite/client` en `node_modules`.
- `npm test`: no ejecutable porque `vitest` no está instalado (`vitest: not found`).
- `npm run build`: no ejecutable porque `electron-vite` no está instalado (`electron-vite: not found`).
- No se pudo abrir Electron para realizar una captura real en Windows. La revisión visual final debe hacerse en el equipo de destino.
