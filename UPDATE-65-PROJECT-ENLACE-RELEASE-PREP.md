# Update 65 — preparación de distribución de Proyecto Enlace

- Normalizada la configuración de cliente a `VRAL_SUPABASE_PUBLISHABLE_KEY`.
- Se conserva compatibilidad de desarrollo con la variable heredada `VRAL_SUPABASE_ANON_KEY`.
- Añadido `PREPARAR-UPDATE-65.bat` para solicitar la clave pública solo al desarrollador que prepara el instalador.
- El asistente escribe `.env.local` y conserva las demás variables locales existentes.
- Añadida validación previa al empaquetado para impedir crear un instalador sin configuración de Supabase.
- `BUILD_WINDOWS.bat` ahora prepara y valida Proyecto Enlace antes de ejecutar pruebas y empaquetado.
- Añadido `supabase/PROJECT-ENLACE-INSTALL.sql`, un único script que reúne las dos migraciones de Proyecto Enlace.
- Añadida guía de despliegue de la nube en `PROJECT-ENLACE-CLOUD-SETUP.md`.

Importante: esta entrega no despliega el esquema en el proyecto remoto ni contiene una clave pública real. El propietario del proyecto debe ejecutar el SQL una vez en el Dashboard y pegar la clave Publishable en el asistente local antes de compilar la distribución final.
