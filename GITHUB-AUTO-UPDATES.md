# GitHub: publicación y actualizaciones automáticas

Este proyecto publica versiones estables en GitHub Releases y utiliza `electron-updater` para que las instalaciones Windows NSIS detecten, descarguen e instalen versiones nuevas.

El proceso principal carga `electron-updater` mediante `createRequire(import.meta.url)` porque la versión 6.8.x se ejecuta como CommonJS. No cambies esa carga por `import { autoUpdater } from 'electron-updater'`: puede provocar `Named export 'autoUpdater' not found` en Electron.

## Requisitos iniciales del repositorio

Repositorio público: https://github.com/xElNyALF/VRChat-Asset-Library

1. Sube la carpeta del proyecto a la rama `main` (no subas `.env.local`).
2. En GitHub abre **Settings → Secrets and variables → Actions → New repository secret**.
3. Crea `VRAL_SUPABASE_PUBLISHABLE_KEY` con la clave pública `sb_publishable_...` de Proyecto Enlace. No uses nunca `sb_secret_`, `service_role`, contraseñas ni tokens personales.
4. En **Settings → Actions → General → Workflow permissions**, permite que los workflows tengan permisos de lectura y escritura si la política del repositorio lo requiere. El workflow de Release declara `contents: write` y utiliza el `GITHUB_TOKEN` temporal de Actions; no hay que guardar un PAT.
5. Espera a que la acción **CI · Validate project** termine correctamente.

## Primera publicación

La versión fuente inicial queda en `0.1.45`. Después de subir `main` y configurar el secreto, desde PowerShell en la carpeta del proyecto:

```powershell
git tag v0.1.45
git push origin v0.1.45
```

La acción **Release · Windows installer and auto-updates** comprobará el tag, instalará dependencias, ejecutará typecheck, pruebas y build, y publicará el instalador NSIS junto con `latest.yml` y el `.blockmap` en GitHub Releases.

## Publicar futuras versiones

1. Cambia `version` en `package.json` (por ejemplo, de `0.1.45` a `0.1.46`).
2. Actualiza `package-lock.json` con `npm install --package-lock-only` y confirma ambos archivos.
3. Sube los cambios a `main` y espera a que CI pase.
4. Crea y sube un tag que coincida exactamente con `package.json`:

```powershell
git tag v0.1.46
git push origin v0.1.46
```

GitHub Actions publicará la nueva versión. No publiques dos builds distintos con el mismo número.

## Cómo recibe las actualizaciones el usuario

- El instalador **NSIS x64** comprueba si hay versiones nuevas unos 15 segundos después de abrir y luego cada 6 horas.
- Si hay una versión estable nueva, la descarga en segundo plano.
- Al terminar, Windows muestra una notificación. Al cerrar la aplicación, el instalador aplica la actualización; el usuario también puede hacer clic en la notificación para instalar y reiniciar.
- Si no hay conexión o GitHub no responde, la aplicación sigue abriendo normalmente y vuelve a comprobarlo más tarde.
- La versión **portable** no se autoactualiza; debe seguir descargándose manualmente. La publicación automática produce el instalador NSIS, que es el formato previsto para usuarios que desean autoactualizaciones.

## Seguridad y distribución

- El código fuente permanece público; los Releases son públicos y cualquier usuario puede descargar el instalador.
- `.env.local` permanece excluido mediante `.gitignore`. La clave publishable se entrega al workflow mediante un secreto de Actions y se incorpora al paquete final porque está diseñada para clientes; las reglas RLS de Supabase siguen siendo la protección real.
- `GITHUB_TOKEN` se crea automáticamente para cada ejecución y solo se utiliza durante la publicación. Nunca se incorpora al ejecutable.
- La actualización automática requiere que los usuarios instalen al menos una vez un build NSIS que ya incluya `electron-updater`. Las versiones anteriores sin ese componente no pueden autoactualizarse mágicamente.
