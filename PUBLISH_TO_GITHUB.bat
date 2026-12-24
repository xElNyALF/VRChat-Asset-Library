@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title VRChat Asset Library - Publicar en GitHub

set "REPO_URL=https://github.com/xElNyALF/VRChat-Asset-Library.git"

echo ==========================================================
echo   VRChat Asset Library - Publicar codigo en GitHub
echo ==========================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git no esta instalado o no esta en PATH.
  echo Instala Git for Windows y vuelve a ejecutar este archivo.
  pause
  exit /b 1
)

if not exist ".git" (
  echo [INFO] Inicializando repositorio local...
  git init -b main
  if errorlevel 1 goto :error
)

 git check-ignore -q .env.local
if errorlevel 1 (
  echo [ERROR] .env.local no esta protegido por .gitignore.
  echo No se subira ningun archivo. Revisa .gitignore antes de continuar.
  pause
  exit /b 1
)

 git ls-files --error-unmatch .env.local >nul 2>nul
if not errorlevel 1 (
  echo [ERROR] .env.local ya esta siendo seguido por Git.
  echo Ejecuta: git rm --cached .env.local
  echo Luego confirma el cambio antes de publicar.
  pause
  exit /b 1
)

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  echo [INFO] Conectando con el repositorio remoto...
  git remote add origin "%REPO_URL%"
  if errorlevel 1 goto :error
) else (
  for /f "delims=" %%R in ('git remote get-url origin') do set "CURRENT_REMOTE=%%R"
  if /i not "!CURRENT_REMOTE!"=="%REPO_URL%" (
    echo [ERROR] Ya existe un remoto origin diferente:
    echo !CURRENT_REMOTE!
    echo No lo cambiare automaticamente para proteger tu repositorio.
    pause
    exit /b 1
  )
)

echo.
echo [INFO] Preparando archivos. .env.local y node_modules quedan excluidos por .gitignore.
git add -A
if errorlevel 1 goto :error

echo.
echo [INFO] Archivos preparados:
git status --short

echo.
rem Git necesita user.name y user.email para crear commits.
rem Configuramos una identidad asociada a GitHub solo en este repositorio,
rem sin modificar la configuracion global ni otros proyectos.
set "GIT_USER_NAME="
set "GIT_USER_EMAIL="
for /f "delims=" %%N in ('git config --local --get user.name 2^>nul') do set "GIT_USER_NAME=%%N"
for /f "delims=" %%E in ('git config --local --get user.email 2^>nul') do set "GIT_USER_EMAIL=%%E"

if not defined GIT_USER_NAME (
  git config --local user.name "xElNyALF"
  if errorlevel 1 goto :error
  set "GIT_USER_NAME=xElNyALF"
)
if not defined GIT_USER_EMAIL (
  git config --local user.email "185184716+xElNyALF@users.noreply.github.com"
  if errorlevel 1 goto :error
  set "GIT_USER_EMAIL=185184716+xElNyALF@users.noreply.github.com"
)

echo [INFO] Identidad Git local: !GIT_USER_NAME! ^<!GIT_USER_EMAIL!^>
echo [INFO] Esta identidad solo se aplica a este repositorio.
echo.
echo [INFO] Creando commit inicial...
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Initial VRChat Asset Library source and GitHub updater setup"
  if errorlevel 1 goto :error
) else (
  echo [INFO] No hay cambios nuevos para confirmar.
)

git branch -M main
echo.
echo [INFO] Subiendo el proyecto a GitHub...
git push -u origin main
if errorlevel 1 goto :error

echo.
echo [OK] Codigo publicado en:
echo https://github.com/xElNyALF/VRChat-Asset-Library
echo.
echo Siguiente paso: abre GITHUB-AUTO-UPDATES.md y configura el secreto de Actions.
pause
exit /b 0

:error
echo.
echo [ERROR] Git no pudo completar la operacion. No se borro ningun archivo local.
pause
exit /b 1
