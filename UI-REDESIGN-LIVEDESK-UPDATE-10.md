# VRChat Asset Library — LiveDesk-inspired UI System (Update 10)

## Objetivo

Unificar la interfaz de escritorio con una estética dark premium discreta e inspirada en herramientas creativas profesionales. La identidad visual sigue perteneciendo a VRChat Asset Library; no se replica la marca ni los componentes de LiveDesk Studio.

## Cambios

- Navegación lateral única, contraída de forma predeterminada en instalaciones nuevas.
- Estado contraído/expandido persistido localmente.
- Navegación contraída con iconos outline de Lucide, alineación uniforme, estado activo discreto y tooltips/etiquetas accesibles.
- Barra superior compacta y superficies más sobrias.
- Retirada del banner de bienvenida de gran tamaño en Inicio.
- Inicio reorganizado alrededor de dos entradas principales con miniaturas reales: Assets y Bases.
- Vista de bases, categorías y accesos de favoritos construidos desde los datos reales de la biblioteca.
- Ajustes de apariencia locales: tema oscuro/claro, acento, densidad, radio de esquinas, animaciones y preferencia de navegación.
- Unificación de tarjetas, controles, paneles de detalle, diálogos, menús contextuales, formularios y scrollbars.
- Se mantiene un único sistema de iconos outline basado en `lucide-react`.

## Preferencias locales

Se guardan en `localStorage` del perfil de Electron:

- `vrchat-library.appearance.v1`
- `vrchat-library.sidebar-collapsed`

No se envían a Supabase ni a Cloudflare. No se modifica el almacenamiento de assets, la base SQLite, Cloudflare R2 ni el futuro esquema compartido.

## Validación

Se ejecutó transpilación sintáctica de los componentes TSX con la versión global de TypeScript disponible y una comprobación de balance de llaves del CSS. El entorno no tenía `node_modules`, por lo que el typecheck completo, Vitest y el build de Electron quedan pendientes de ejecutar tras `npm ci` en Windows.
