# VRChat Asset Library — Development Update 04

Fecha: 2026-12-18  
Base: `VRChat-Asset-Library-GEMINI-AI-UPDATE-02`  
Objetivo: corregir duplicación de imágenes, simplificar navegación y rediseñar Inicio/Configuración.

## Cambios

### 1. Limpieza segura de ejemplos
- Se eliminó la lista que insertaba assets ficticios en instalaciones nuevas.
- Al iniciar la aplicación se eliminan únicamente registros `assets.is_demo = 1` y `avatar_bases.is_demo = 1`.
- Se conservan assets y bases reales, preferencias, archivos, claves Gemini y datos de almacenamiento.
- Se elimina solo el registro ficticio «Ejemplo de creador» cuando ya no tiene fichas asociadas; no se eliminan creadores reales sin fichas.
- Se mantienen las categorías vacías para que la biblioteca siga preparada para nuevas importaciones.
- Se retiraron valores de portada/descripción de ejemplo que se asignaban por nombre a Miltina y Shinano, y diez SVG de muestra que ya no se utilizaban.

### 2. Imágenes sin duplicados
- BOOTH ahora procesa una sola versión de la primera imagen y reutiliza la misma clave para portada y galería. La galería omite esa clave porque la portada ya se muestra al principio.
- La vista previa de BOOTH muestra la portada a la izquierda y empieza las miniaturas desde la segunda imagen, evitando repetirla.
- La lectura de galerías compara huellas perceptuales de imágenes almacenadas para filtrar duplicados visuales, incluso cuando dos copias tienen distinto tamaño o compresión.
- Las huellas se almacenan en caché en memoria para evitar decodificar repetidamente las mismas imágenes durante la navegación.

### 3. Barra superior y navegación
- Retirados el buscador global y los textos de estado «Solo local»/«Descargas».
- El estado de administrador se representa únicamente con un icono de escudo junto a Configuración, sin etiqueta repetitiva.
- Se conserva un solo acceso al centro de descargas: un icono en la barra superior.
- Se quitaron entradas duplicadas de Descargas y los accesos inferiores redundantes a Configuración/Almacenamiento/Sincronización.

### 4. Centro de descargas y ventanas
- El centro de descargas es ahora una ventana modal compacta.
- Se cierra al pulsar fuera del panel y no incluye botón `X`.
- Los diálogos de selección Manual/WEB, importación BOOTH/WEB, formularios y ajuste de portada cierran al hacer clic fuera.
- Se quitaron los botones `X` de esos diálogos. Se mantienen los controles de cierre de la ventana principal y del visor de imágenes ampliadas.

### 5. Menú contextual de administrador
- Clic derecho sobre una tarjeta de asset o base abre el menú solo cuando `adminMode` está activo.
- Acciones: abrir ficha, editar información y eliminar del catálogo.
- Se actualizó el texto de ayuda para describir las acciones disponibles.

### 6. Inicio y Configuración
- Inicio ya no presenta Estado del sistema ni Últimos añadidos.
- La pantalla de Inicio funciona como portada independiente: muestra resumen real, bases existentes y categorías con sus cantidades; el botón «Explorar biblioteca» abre el catálogo. Si no hay bases, muestra un estado vacío sin sugerir ejemplos ficticios.
- Configuración se reorganizó en una cuadrícula: modo administrador, biblioteca local, nube, Gemini AI y copias/restauración.

## Archivos principales modificados

- `src/renderer/src/App.tsx`
- `src/renderer/src/styles/app.css`
- `src/main/database/database.ts`
- `src/main/services/storage.ts`
- `README.md`

## Validación y límites

- Transpilación sintáctica de 16 archivos TypeScript/TSX mediante el compilador TypeScript: 0 diagnósticos de sintaxis.
- Comprobación estática de cadenas y entradas de interfaz: se retiraron referencias visibles a estado «Solo local», búsqueda global, Descargas en navegación, Estado del sistema, Últimos añadidos y etiqueta repetitiva «Administrador».
- Se comprobó que el código de inicio elimina únicamente filas marcadas `is_demo = 1`; los registros reales no coinciden con ese filtro.
- Se comprobó el flujo de importación BOOTH: la primera imagen crea una única clave reutilizada como portada y referencia de galería.
- No fue posible ejecutar Vitest, `tsc --noEmit` completo ni el build Electron en este entorno porque `node_modules` no está disponible. `npm ci --offline` se detuvo con `ENOTCACHED` al faltar paquetes en la caché npm local.
- No se ejecutó una prueba visual en Windows ni se abrió una base SQLite real de usuario. El borrado de filas demo se ejecutará al próximo arranque de la app actualizada; la copia de seguridad incluida permite volver atrás.

## Prueba recomendada en Windows

Desde la raíz del proyecto:

```powershell
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Después: confirma que tus assets reales siguen presentes, que ya no aparecen ejemplos, abre una ficha con varias imágenes, importa una publicación BOOTH y comprueba que la portada no aparezca de nuevo como primera miniatura. Prueba clic derecho con el modo administrador activado y desactivado. También abre y cierra el centro de descargas y el selector Manual/WEB haciendo clic fuera de cada ventana.
