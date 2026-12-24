# Update 64 — Proyecto Enlace: invitación persistente y modo offline

- La URL Supabase del proyecto se deja preconfigurada y la clave publishable se incorpora una sola vez en compilación mediante `.env.local`. Se retira de Biblioteca Familiar el formulario de conexión para usuarios finales y el botón «Cambiar conexión».
- Se documenta la sesión persistente cifrada: los miembros se autentican una sola vez por dispositivo y la membresía no depende del código de invitación.
- El código del grupo se renueva automáticamente cada 60 segundos; emitir uno nuevo revoca el anterior. El servidor permite una ventana de tolerancia aproximada de 65 segundos.
- Se añade la migración `20261223070000_project_enlace_rotating_invites.sql` con función protegida por roles, control de capacidad y revocación del código anterior.
- Se guarda localmente la última biblioteca familiar sincronizada, vinculada al ID de la cuenta, para mostrar fichas, miembros y actividad sin Internet.
- En modo sin conexión la biblioteca familiar es de solo lectura. Publicar, descargar enlaces nuevos, invitar y modificar permisos requiere Internet.
- Se actualiza automáticamente la biblioteca al regresar la conexión y periódicamente mientras la sección permanece abierta.
- Se incrementa la versión a 0.1.40.

## Requisitos pendientes para activar Supabase en instalaciones nuevas

Completar `.env.local` con la clave `sb_publishable_...` del proyecto, compilar y ejecutar ambas migraciones (o solo la segunda si la primera ya fue aplicada). La clave publicable no es una contraseña; nunca incluir una `sb_secret_`/`service_role`.

## Verificación

Pendiente de typecheck/build/test completo porque el entorno no tiene instalados `@types/node` ni `vite/client`; el proyecto de base ya había reportado dependencias incompletas. No se ha probado una conexión real contra Supabase.
