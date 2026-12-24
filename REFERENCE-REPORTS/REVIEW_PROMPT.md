# Instrucciones para la IA revisora

Revisa este proyecto existente: **VRChat Asset Library**. Tu tarea es detectar y corregir errores, no reemplazar el proyecto ni crear otro desde cero.

1. Lee `README.md` y `PROJECT_SPEC.md` completos.
2. Inspecciona todos los archivos fuente antes de modificarlos.
3. Comprueba las versiones y compatibilidad de dependencias.
4. En Windows, ejecuta `npm install`, `npm run typecheck`, `npm test`, `npm run build`, `npm --prefix cloud-service install`, `npm run cloud:typecheck` y `npm run cloud:build`.
5. Ejecuta `npm run dev` y comprueba navegación, filtros, compatibilidad Miltina/Shinano, alta/edición de fichas, miniaturas, disco externo, importación, descargas, favoritos y ajustes. No declares exitosas las nubes sin configurar credenciales y probar con buckets reales.
6. Si detectas un error, describe cómo reproducirlo, corrige el código mínimo necesario y añade una prueba cuando sea razonable. No alteres los datos o archivos del usuario.
7. Comprueba que el ejecutable Portable guarda los datos según `PORTABLE_EXECUTABLE_DIR` y que el instalador NSIS usa el directorio de datos normal de usuario.
8. Revisa especialmente la seguridad de Electron: `contextIsolation`, `nodeIntegration`, `sandbox`, IPC, URL externas, enlaces de descarga, tokens y credenciales de R2/B2. Las claves maestras nunca deben incluirse en el ejecutable.
9. No cambies la identidad visual aprobada: tema oscuro violeta, sin marcas corporativas ni branding de Atlas.
10. No implementes scraping de tiendas ni elusión de pagos o controles de descarga. Respeta las licencias y permisos de los creadores.

Al finalizar, entrega un informe con: errores encontrados, archivos modificados, pruebas ejecutadas, resultado de cada prueba, comandos de inicio y cualquier limitación que no hayas podido verificar. Distingue expresamente entre pruebas de código, pruebas locales y pruebas contra servicios cloud reales.
