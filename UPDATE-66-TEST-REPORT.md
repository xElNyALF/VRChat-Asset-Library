# Update 66 — informe de verificación

## Correcto

- URL de Supabase actualizada al proyecto `gradbvpxnsgsnzvzxfqh` en la configuración principal, el servicio familiar y los validadores.
- Clave Publishable del propietario almacenada en `.env.local` para preparar esta distribución.
- `node scripts/check-enlace-release.mjs`: correcto.
- `node --check` de los scripts `.mjs`: correcto.
- `package.json` y `package-lock.json`: ambos en versión `0.1.42`.
- Búsqueda de la URL del proyecto anterior en el código fuente: sin coincidencias.

## No verificado en este entorno

- Conexión HTTP real: el entorno de trabajo no pudo resolver el dominio `gradbvpxnsgsnzvzxfqh.supabase.co` (fallo DNS/red), por lo que no se puede confirmar desde aquí que el endpoint responda.
- `npm run verify`: bloqueado por definiciones ausentes `@types/node` y `vite/client`.
- `npm test`: `vitest` no está instalado.
- `npm run build`: `electron-vite` no está instalado.

## Instrucción de prueba en el PC del propietario

Extraer el paquete y ejecutar `BUILD_WINDOWS.bat`. Una vez instaladas las dependencias, abrir la aplicación y probar registro/inicio de sesión. Después, probar creación de familia e invitación desde una segunda cuenta. No publicar el ZIP de preparación en repositorios públicos; contiene la clave Publishable del proyecto del propietario (no contiene claves secretas ni contraseña de base de datos).
