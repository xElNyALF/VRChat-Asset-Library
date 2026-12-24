@echo off
setlocal
cd /d "%~dp0"
set "NODE_EXE="
for /f "delims=" %%N in ('where.exe node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%N"
if not defined NODE_EXE (
  echo [ERROR] Instala Node.js 22.16.0 o superior para preparar el build.
  echo https://nodejs.org/
  pause
  exit /b 1
)
"%NODE_EXE%" scripts\prepare-enlace-release.mjs
if errorlevel 1 goto failed
echo.
echo [OK] Clave publica guardada localmente en .env.local.
echo Ahora puedes ejecutar BUILD_WINDOWS.bat para verificar y generar el instalador.
pause
exit /b 0
:failed
echo.
echo [ERROR] No se pudo preparar Proyecto Enlace.
pause
exit /b 1
