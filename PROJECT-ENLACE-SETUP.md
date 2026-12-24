# Proyecto Enlace — configuración e instalación (Update 64)

Proyecto Enlace añade una biblioteca familiar privada a VRChat Asset Library. La biblioteca personal sigue siendo local y no se publica automáticamente al crear una cuenta. El proyecto Supabase se configura una sola vez al preparar la aplicación que se distribuirá; los miembros no deben escribir la URL ni la clave.

## 1. Configurar el servicio una sola vez

El proyecto configurado para esta aplicación utiliza `https://gradbvpxnsgsnzvzxfqh.supabase.co`.

1. En Supabase, abre **Project Settings → API Keys** y copia la clave pública **Publishable** (`sb_publishable_...`). También se admite la clave pública heredada `anon`.
2. Copia `.env.example` a `.env.local` en la raíz del proyecto.
3. Completa `VRAL_SUPABASE_ANON_KEY` con esa clave pública. La URL ya está preconfigurada en `.env.example`.
4. Ejecuta `npm run build` o genera el instalador. Electron Vite incorpora esos dos valores al proceso principal, por lo que no se muestra una pantalla de conexión al usuario.
5. Nunca uses `sb_secret_` ni `service_role` en una aplicación de escritorio. RLS debe permanecer activado; la clave publishable no concede por sí sola acceso a datos privados.

La clave publishable está diseñada para estar en aplicaciones cliente. La protección real de las tablas depende de las políticas RLS y de las funciones SQL incluidas aquí. No compartas contraseñas, refresh tokens ni claves secretas.

## 2. Preparar Supabase

En el **SQL Editor** del proyecto, ejecuta en este orden:

1. `supabase/migrations/20261223060000_project_enlace.sql`
2. `supabase/migrations/20261223070000_project_enlace_rotating_invites.sql`

La primera migración crea grupos, miembros, invitaciones, catálogo familiar, actividad y políticas RLS. La segunda agrega la función segura para emitir códigos de invitación rotativos y actualiza la aceptación de invitaciones para serializar correctamente una unión simultánea a la rotación. Si ya ejecutaste la primera migración con Update 63, ejecuta solamente la segunda.

## 3. Experiencia de los usuarios

- Cada persona crea una cuenta o inicia sesión una sola vez en su dispositivo.
- La sesión se conserva cifrada mediante Electron `safeStorage` y se renueva automáticamente con el refresh token.
- El propietario crea un grupo introduciendo un nombre.
- El propietario o un administrador comparte el código que aparece en **Miembros**. El código se renueva automáticamente cada 60 segundos.
- Un invitado introduce el código vigente una sola vez. Después queda registrado como miembro del grupo y no necesita volver a introducir códigos al abrir la aplicación.
- Cambiar el código no expulsa ni afecta a los miembros existentes.
- Cada grupo admite un máximo de 10 miembros, incluido el propietario. Cada cuenta puede pertenecer a un solo grupo activo en esta versión.

La invitación rotativa vence en aproximadamente 65 segundos para absorber pequeños retrasos de red. Al emitir el siguiente código, el anterior se revoca inmediatamente. La membresía persistente se almacena separada de los códigos de invitación.

## 4. Biblioteca y sincronización

- Los grupos reúnen en un mismo catálogo las fichas de Assets y Bases que los miembros comparten.
- Cada usuario puede compartir elementos individualmente o incorporar su biblioteca personal existente.
- La opción de publicación automática es local al equipo y publica las nuevas fichas cuando hay conexión y el usuario tiene permisos.
- Los registros personales nunca se mueven ni se eliminan al compartir.
- La sincronización de cambios se actualiza al abrir la sección, pulsar **Actualizar**, al recuperar Internet y periódicamente mientras la sección está abierta.

**No se sincronizan en esta versión:** archivos ZIP/UnityPackage originales, rutas locales de Windows, instalaciones, miniaturas ni galerías. La biblioteca compartida sincroniza metadatos y enlaces HTTP/HTTPS de origen/descarga. El botón de descarga abre el enlace externo.

## 5. Modo sin conexión

La última lista familiar sincronizada (grupo, miembros, fichas y actividad reciente) se guarda localmente en la base de datos de VRChat Asset Library. Cuando no hay conexión, la biblioteca familiar permanece visible en modo de solo lectura y muestra cuándo se sincronizó por última vez.

La biblioteca personal y los archivos que ya estén descargados en ese equipo siguen disponibles. No se pueden aceptar invitaciones, publicar elementos nuevos, cambiar permisos ni descargar enlaces externos sin Internet. Al recuperar la conexión, la aplicación actualiza la copia automáticamente; también puedes usar **Actualizar**.

Si un miembro fue expulsado mientras un equipo está desconectado, ese equipo no puede conocer el cambio hasta recuperar la conexión. Al reconectar, el servidor vuelve a validar la membresía y retira el acceso si corresponde.

## 6. Roles y salida del grupo

| Rol | Capacidades |
|---|---|
| Propietario | Control completo y administración del grupo |
| Administrador | Gestionar miembros, invitaciones y catálogo |
| Editor | Publicar, modificar y retirar contenido |
| Colaborador | Publicar contenido propio y retirar sus aportaciones |
| Lector | Consultar y descargar |

Al abandonar el grupo, el usuario conserva su biblioteca personal. Las fichas que ya aportó permanecen en la biblioteca familiar para los demás miembros. En esta versión, el propietario debe transferir la propiedad o resolver el grupo antes de salir.

## 7. Validación

Esta entrega incluye configuración de aplicación, rotación de códigos, membresía persistente y caché local de lectura. Para habilitar el servicio real en una compilación nueva debes completar `.env.local` con la clave publicable y ejecutar las migraciones SQL. El ZIP de código no contiene credenciales ni puede validar el proyecto Supabase remoto.
