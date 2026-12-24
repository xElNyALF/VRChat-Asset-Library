# Update 70 — Corrección real de logo, dock y acceso

## Cambios
- El logo original se conserva en la barra de marca, el estado de carga y el acceso.
- Se corrigen las rutas del recurso mediante imports de Vite para evitar URLs absolutas que puedan apuntar fuera del directorio de la aplicación empaquetada. También se procesan como recursos locales los fondos usados en otras pantallas.
- Se configura `base: './'` en el renderer y el favicon usa una ruta relativa.
- Se elimina el banner/fondo de imagen del acceso. La pantalla usa un fondo oscuro neutro y un panel centrado, sin cambiar la autenticación.
- Se reorganiza el dock inferior: alturas y anchos uniformes, iconos alineados, separación de marca y ajustes, estado activo más discreto, hover reducido y desplazamiento horizontal en ventanas estrechas.
- No se modifica la lógica de Supabase, inicio de sesión, registro, IPC ni persistencia.

## Validación
- El análisis sintáctico de TypeScript pasó para `App.tsx`, `AuthGate.tsx` y `electron.vite.config.ts`; los JSON de configuración son válidos y se verificó que los recursos importados existen.
- `npm ci` no pudo completar porque este entorno no pudo resolver `registry.npmjs.org`; por ello no se ejecutaron `npm run typecheck`, `npm test` ni `npm run build`. No se declara el instalador como probado.
