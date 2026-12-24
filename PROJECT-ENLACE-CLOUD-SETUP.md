# Proyecto Enlace — configuración única de la nube

Esta configuración se realiza UNA SOLA VEZ por quien prepara y publica VRChat Asset Library. Los usuarios finales solo crean su cuenta o inician sesión dentro de la aplicación. Nunca deben introducir URL, claves API ni ejecutar SQL.

## Página que utilizaremos

**Supabase Dashboard:** https://supabase.com/dashboard

El proyecto seleccionado para VRChat Asset Library es:

- URL: `https://gradbvpxnsgsnzvzxfqh.supabase.co`
- Project Ref: `gradbvpxnsgsnzvzxfqh`

En el Dashboard, abre ese proyecto.

## Paso 1 — instalar las tablas y permisos (una sola vez)

1. En el menú del proyecto, abre **SQL Editor**.
2. Selecciona **New query**.
3. Abre `supabase/PROJECT-ENLACE-INSTALL.sql` en el código fuente.
4. Copia el contenido completo, pégalo en el SQL Editor y pulsa **Run**.
5. Comprueba que el editor termina sin errores.

El archivo combinado incluye el esquema inicial y las invitaciones rotativas de 65 segundos. También conserva los permisos RLS y limita cada familia a 10 miembros. No necesitas ejecutar cada migración por separado.

Si el SQL Editor informa de un error, detente y comparte el mensaje exacto. No ejecutes scripts antiguos ni borres tablas para intentar arreglarlo.

## Paso 2 — copiar la clave pública (una sola vez para compilar)

1. En el proyecto, abre **Project Settings → API Keys**. También puedes usar el botón **Connect** del proyecto.
2. La clave Publishable del proyecto ya está configurada en el paquete de preparación privado de Update 66. Si vuelves a preparar una distribución desde una copia limpia, copia una clave que comienza por `sb_publishable_`.
3. No copies la clave Secret (`sb_secret_`). Tampoco uses `service_role`.

La clave Publishable está diseñada para incluirse en aplicaciones cliente. No sustituye las políticas RLS: son estas las que limitan qué datos puede leer o modificar cada cuenta.

## Paso 3 — preparar el instalador

En el equipo que prepara las versiones distribuibles:

1. Extrae el ZIP del código fuente.
2. Ejecuta `PREPARAR-UPDATE-66.bat`.
3. En este paquete la clave ya está guardada localmente; el asistente la valida y no debería volver a solicitarla. En una copia limpia, el asistente permite pegarla una vez.
4. El asistente guarda la configuración en `.env.local`, excluido del control de versiones. El paquete privado de preparación de Update 66 incluye ese archivo porque contiene únicamente la clave Publishable del proyecto del propietario.
5. Ejecuta `BUILD_WINDOWS.bat`. El script valida la configuración, instala dependencias si hacen falta, ejecuta las pruebas y genera instalador y versión portable.

La URL y la clave pública se incorporan al código compilado de la aplicación. No se distribuye `.env.local`. Cada usuario instala el programa normalmente y no ve pantallas para configurar Supabase.

El archivo `.env.local` puede contener otras variables locales de desarrollo: el asistente conserva las demás entradas y solo actualiza las dos variables de Proyecto Enlace. No introduzcas claves secretas ni contraseñas en él.

## Paso 4 — habilitar autenticación por correo

En **Authentication → Sign In / Providers**, comprueba que Email está habilitado. Durante pruebas, Supabase puede enviar un correo de confirmación según la configuración del proyecto. El usuario confirma su dirección y después inicia sesión en la aplicación.

Para una distribución pública amplia, configura también un proveedor SMTP propio desde la configuración de Auth para que los correos de verificación y recuperación sean fiables. No incluyas contraseñas SMTP en la aplicación de escritorio.

## Qué ve un usuario final

- Descargar e instalar VRChat Asset Library.
- Crear una cuenta o iniciar sesión.
- Crear una familia o introducir un código de invitación.
- Permanecer vinculado al grupo hasta salir o ser retirado.
- Consultar el último catálogo familiar sincronizado sin conexión.

Los códigos rotativos son solo invitaciones. La pertenencia se guarda en el servidor y no se pierde cuando el código cambia.

## Límites de esta versión

La sincronización compartida cubre fichas, roles, miembros, invitaciones y actividad. No sube automáticamente los archivos UnityPackage/ZIP ni miniaturas/galerías al almacenamiento cloud. Los enlaces compartidos se abren externamente. La copia familiar offline es de solo lectura y refleja la última sincronización confirmada; al volver Internet se valida de nuevo la pertenencia.

## Seguridad

- Nunca incluyas `sb_secret_`, `service_role`, contraseña de base de datos o token personal en el instalador.
- No compartas `.env.local`.
- Mantén RLS habilitado en las tablas familiares.
- La clave Publishable no es un permiso de usuario; las operaciones requieren la sesión de Auth y están acotadas mediante RLS y funciones SQL.
- Antes de publicar, prueba al menos dos cuentas y confirma que una cuenta ajena no puede leer ni modificar una familia en la que no participa.
