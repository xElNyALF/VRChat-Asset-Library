@echo off
setlocal EnableExtensions
cd /d "%~dp0"

call :find_node
if not defined NODE_EXE (
  echo [ERROR] No se encontro Node.js.
  echo.
  echo Se buscaron ubicaciones del PATH y rutas habituales de Windows.
  echo Comprueba que Node.js este instalado y abre una nueva ventana de PowerShell.
  echo Descarga: https://nodejs.org/
  pause
  exit /b 1
)

for %%I in ("%NODE_EXE%") do set "NODE_DIR=%%~dpI"
set "PATH=%NODE_DIR%;%PATH%"

echo [OK] Node.js encontrado:
echo      %NODE_EXE%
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
  echo [ERROR] Se encontro Node.js, pero no npm.
  echo Repara la instalacion de Node.js desde https://nodejs.org/
  pause
  exit /b 1
)

if exist "%NODE_DIR%npx.cmd" (
  set "NPX_CMD=%NODE_DIR%npx.cmd"
) else (
  for /f "delims=" %%N in ('where.exe npx 2^>nul') do if not defined NPX_CMD set "NPX_CMD=%%N"
)

echo.
echo VRChat Asset Library - instalacion y desarrollo
echo.
echo [1/3] Instalando dependencias...
call "%NPM_CMD%" install
if errorlevel 1 (
  echo [ERROR] No se pudieron instalar las dependencias.
  pause
  exit /b 1
)

echo.
echo [2/3] Comprobando el binario de Electron...
if not exist "node_modules\electron\dist\electron.exe" (
  if not defined NPX_CMD (
    echo [ERROR] No se encontro npx para instalar Electron.
    pause
    exit /b 1
  )
  call "%NPX_CMD%" install-electron --no
  if errorlevel 1 (
    echo [ERROR] No se pudo descargar el binario de Electron.
    pause
    exit /b 1
  )
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo [ERROR] Electron sigue sin tener su ejecutable despues de la instalacion.
  pause
  exit /b 1
)

echo.
echo [3/3] Iniciando aplicacion...
call "%NPM_CMD%" run dev
if errorlevel 1 (
  echo [ERROR] La aplicacion no pudo iniciarse.
  pause
  exit /b 1
)
endlocal
exit /b 0

:find_node
set "NODE_EXE="
rem 1. Buscar Node.js en el PATH actual.
for /f "delims=" %%N in ('where.exe node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%N"
rem 2. Ubicaciones habituales de instalaciones oficiales de Windows.
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
rem 3. Gestores de versiones habituales.
if not defined NODE_EXE if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "NODE_EXE=%NVM_SYMLINK%\node.exe"
if not defined NODE_EXE if defined VOLTA_HOME if exist "%VOLTA_HOME%\bin\node.exe" set "NODE_EXE=%VOLTA_HOME%\bin\node.exe"
if not defined NODE_EXE if exist "C:\nodejs\node.exe" set "NODE_EXE=C:\nodejs\node.exe"
exit /b 0
