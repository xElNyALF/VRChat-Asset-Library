# Update 66 — configuración del proyecto Supabase

Versión de aplicación: `0.1.42`.

## Configuración aplicada

- Proyecto Supabase configurado: `gradbvpxnsgsnzvzxfqh`.
- URL configurada: `https://gradbvpxnsgsnzvzxfqh.supabase.co`.
- Se incorporó la clave `sb_publishable_` entregada por el propietario en `.env.local` para compilar esta distribución.
- Se actualizaron los valores predeterminados de `electron.vite.config.ts` y del servicio principal de Proyecto Enlace para evitar que la aplicación apunte al proyecto anterior.
- Se actualizaron los validadores y las guías de preparación para comprobar el nuevo Project Ref.

## Seguridad

La clave incluida es una **publishable key**, diseñada para uso en clientes. No es una `sb_secret_`, `service_role`, contraseña PostgreSQL ni token personal. Los permisos efectivos dependen de Auth, RLS y las funciones SQL del proyecto.

El archivo `.env.local` se incluye en este paquete privado de preparación para que el propietario no tenga que volver a pegar la clave al compilar. No publiques este ZIP en un repositorio público. No agregues claves secretas ni contraseñas a `.env.local`.

## Estado de verificación

- `scripts/check-enlace-release.mjs`: correcto.
- Sintaxis de los scripts de preparación: correcta.
- `npm run verify`: bloqueado en `typecheck` por la ausencia de `@types/node` y `vite/client` en el entorno.
- `npm test`: no ejecutable aquí porque `vitest` no está instalado.
- `npm run build`: no ejecutable aquí porque `electron-vite` no está instalado.
- Prueba HTTP directa: no disponible desde este entorno porque no pudo resolver el dominio del proyecto. La conexión real debe comprobarse desde el equipo del propietario.

## Siguiente paso en Windows

1. Extraer el ZIP.
2. Ejecutar `BUILD_WINDOWS.bat`.
3. Dejar que instale las dependencias, ejecute las comprobaciones y genere el instalador si todas pasan.
4. Abrir la aplicación y comprobar registro/inicio de sesión con una cuenta de prueba.
5. Comprobar creación de familia e invitación entre dos cuentas.
