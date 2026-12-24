@echo off
setlocal EnableExtensions
cd /d "%~dp0"

call :find_node
if not defined NODE_EXE (
  echo [ERROR] No se encontro Node.js.
  echo Se buscaron el PATH y las ubicaciones habituales de Windows.
  echo Descarga: https://nodejs.org/
  pause
  exit /b 1
)
for %%I in ("%NODE_EXE%") do set "NODE_DIR=%%~dpI"
set "PATH=%NODE_DIR%;%PATH%"
echo [OK] Node.js encontrado: %NODE_EXE%
"%NODE_EXE%" -v
"%NODE_EXE%" -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=16)?0:1)"
if errorlevel 1 (
  echo [ERROR] Se requiere Node.js 22.16.0 o superior.
  pause
  exit /b 1
)

if exist "%NODE_DIR%npm.cmd" (
  set "NPM_CMD=%NODE_DIR%npm.cmd"
) else (
  for /f "delims=" %%N in ('where.exe npm 2^>nul') do if not defined NPM_CMD set "NPM_CMD=%%N"
)
if not defined NPM_CMD (
  echo [ERROR] No se encontro npm junto a Node.js.
  pause
  exit /b 1
)
if exist "%NODE_DIR%npx.cmd" (
  set "NPX_CMD=%NODE_DIR%npx.cmd"
) else (
  for /f "delims=" %%N in ('where.exe npx 2^>nul') do if not defined NPX_CMD set "NPX_CMD=%%N"
)
if not defined NPX_CMD (
  echo [ERROR] No se encontro npx.
  pause
  exit /b 1
)

echo.
echo VRChat Asset Library - preparacion de nube y compilacion para Windows
echo.
echo [1/4] Preparando la clave publica de Proyecto Enlace...
"%NODE_EXE%" scripts\prepare-enlace-release.mjs
if errorlevel 1 goto :failed
call "%NODE_EXE%" scripts\check-enlace-release.mjs
if errorlevel 1 goto :failed
if not exist node_modules (
  echo [2/4] Instalando dependencias de escritorio...
  call "%NPM_CMD%" install
  if errorlevel 1 goto :failed
) else (
  echo [2/4] Dependencias de escritorio encontradas.
)
if not exist node_modules\electron\dist\electron.exe (
  echo.
  echo [INFO] Descargando el binario de Electron...
  call "%NPX_CMD%" install-electron --no
  if errorlevel 1 goto :failed
)
if not exist node_modules\electron\dist\electron.exe (
  echo [ERROR] No se encontro node_modules\electron\dist\electron.exe.
  goto :failed
)
echo.
echo [3/4] Ejecutando typecheck, pruebas y compilacion completa...
call "%NPM_CMD%" run verify
if errorlevel 1 goto :failed
echo.
echo [4/4] Generando instalador y version portable...
call "%NPX_CMD%" electron-builder --win nsis portable
if errorlevel 1 goto :failed
echo.
echo [OK] Compilacion completada. Busca los archivos en la carpeta release.
echo [INFO] La configuracion de Supabase queda incorporada en este build. No distribuyas .env.local.
pause
endlocal
exit /b 0

:failed
echo.
echo [ERROR] La compilacion no se completo. Revisa el mensaje anterior.
pause
endlocal
exit /b 1

:find_node
set "NODE_EXE="
for /f "delims=" %%N in ('where.exe node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%N"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "NODE_EXE=%NVM_SYMLINK%\node.exe"
if not defined NODE_EXE if defined VOLTA_HOME if exist "%VOLTA_HOME%\bin\node.exe" set "NODE_EXE=%VOLTA_HOME%\bin\node.exe"
if not defined NODE_EXE if exist "C:\nodejs\node.exe" set "NODE_EXE=C:\nodejs\node.exe"
exit /b 0
