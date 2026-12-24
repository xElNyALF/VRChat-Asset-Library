# Update 63 — Proyecto Enlace

## Cambios

- Se agruparon **Assets** y **Bases** bajo la sección de navegación **Biblioteca**, con pestañas internas para conservar ambas vistas y sus funciones existentes.
- Se añadió **Biblioteca Familiar** como espacio privado separado.
- Se añadieron cuentas Supabase, creación de grupos, invitaciones reutilizables de 7 días, incorporación por código y máximo de 10 miembros.
- Se añadieron roles de propietario, administrador, editor, colaborador y lector.
- Se añadió un catálogo familiar combinado para Assets y Bases, con identificación de quién compartió cada entrada.
- Se puede compartir una entrada, publicar en bloque la biblioteca personal existente o habilitar la publicación automática de futuras incorporaciones desde este equipo.
- Los registros personales no se mueven ni se borran al compartir o salir del grupo.
- Se añadieron registros de actividad (publicaciones, actualizaciones y salidas/retiros de miembros), permisos RLS, funciones SQL de publicación/roles y almacenamiento cifrado de la sesión con Electron safeStorage.
- Se mantuvo la biblioteca personal local y no se volvió a introducir un catálogo global.
- Versión del paquete: `0.1.39`.

## Límites de esta primera entrega

- Requiere crear/configurar un proyecto Supabase y ejecutar `supabase/migrations/20261223060000_project_enlace.sql`.
- Los archivos originales, galerías y portadas locales todavía no se transfieren al grupo; solo se comparten datos de ficha y enlaces externos.
- El botón de descarga familiar abre el enlace externo; la importación automática al gestor de descargas local queda pendiente.
- La publicación automática requiere conectividad al guardar; si una incorporación se guarda sin conexión, puede necesitar volver a compartirse manualmente.
- La biblioteca familiar se actualiza al abrirla o usar **Actualizar**; las suscripciones push de Supabase Realtime no forman parte de esta entrega.
- Transferencia de propiedad/cierre del grupo todavía no está implementado.

## Validaciones realizadas en el entorno de trabajo

- ZIP original de Update 62: integridad validada antes de modificar.
- TypeScript/TSX: se ejecutó una pasada de transpile sintáctico. La comprobación completa de tipos no pudo ejecutarse porque la instalación de dependencias quedó incompleta y faltan `@types/node` y `vite/client`.
- Pruebas Vitest y compilación Electron: no validadas en este entorno por dependencias incompletas. Ejecutar `npm ci`, `npm run typecheck`, `npm test` y `npm run build` en Windows antes de distribuir.
- Supabase remoto: no probado; requiere el proyecto y las credenciales del propietario.
