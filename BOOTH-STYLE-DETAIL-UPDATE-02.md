# BOOTH-style detail page — Atlas Update 02

## Objetivo
La ficha de una base o un asset debe comportarse como una página de presentación de producto digital inspirada en la estructura de BOOTH, adaptada a un launcher/biblioteca de VRChat.

## Cambios aplicados
- Se elimina la composición de ficha de base con tres zonas simultáneas: menú lateral, banner/cuadrícula central y panel estrecho de información.
- Al abrir cualquier asset o base, la navegación lateral se oculta temporalmente. La barra superior del launcher permanece.
- La página utiliza dos columnas: galería principal amplia a la izquierda e información del recurso a la derecha.
- La ficha de base ahora comparte la estructura visual de la ficha de asset.
- El botón principal (descargar/abrir ubicación/abrir publicación original) aparece inmediatamente después del nombre y el estado.
- Descripción, información técnica, enlaces y archivos se presentan en el panel de información.
- Los assets compatibles con una base se muestran en una sección inferior de recursos relacionados.
- El botón «Volver al catálogo» conserva la navegación interna existente.
- Si la galería de un elemento está vacía y existe una portada personalizada, esa portada se muestra como fallback visual. No se modifica la lista persistida de imágenes de galería.
- La portada cuadrada del catálogo y la galería de presentación siguen siendo campos independientes.
- No se muestran precios, carritos, compras ni funciones comerciales.
- Se conserva la identidad Atlas + VRChat: negro carbón, gris, blanco, rojo Atlas y detalles dorados, con imágenes VRChat/anime como contenido principal.

## Validación local
- Transpilación/sintaxis TypeScript y TSX de seis archivos: PASS.
- Conteo de llaves CSS: PASS.
- Instalación de dependencias, typecheck completo, build Electron y prueba visual en Windows: pendientes en este entorno porque no se pudieron instalar las dependencias npm.

## Prueba en Windows
1. Descomprime el paquete.
2. Abre `VRChat-Asset-Library-DEV`.
3. Ejecuta `INSTALL_AND_START.bat`.
4. Abre Miltina o Shinano desde el menú lateral.
5. Verifica que el menú lateral desaparece y que la ficha presenta una galería grande a la izquierda y datos a la derecha.
6. Selecciona «Volver al catálogo» y verifica que regresas a la colección anterior.
