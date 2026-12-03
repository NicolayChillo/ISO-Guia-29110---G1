@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

echo ============================================================================
echo   ISO-GUIA 29110 (ESPE - NRC 36844/5 - GRUPO 1)
echo   Instalador y Ejecutor Unificado (Frontend + Backend API REST)
echo ============================================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js no esta instalado en este equipo.
  echo Descarga e instala Node.js LTS ^(v20 o superior^) desde https://nodejs.org/
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Node.js detectado: !NODE_VER!

if not exist "backend\.env" (
  echo [INFO] No se encontro backend\.env. Creando configuracion portable ^(DATA_SOURCE=local^)...
  (
    echo PORT=4000
    echo CORS_ORIGIN=*
    echo DATA_SOURCE=local
    echo SUPABASE_URL=
    echo SUPABASE_ANON_KEY=
    echo SUPABASE_SERVICE_ROLE_KEY=
    echo SUPABASE_STORAGE_BUCKET=evidencias
  ) > "backend\.env"
  echo [OK] Archivo backend\.env generado automaticamente con datos semilla verificados.
) else (
  echo [OK] Se utilizara la configuracion existente en backend\.env.
)

echo.
echo [1/3] Instalando dependencias del servidor...
call npm --prefix backend install
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Fallo la instalacion de paquetes npm.
  pause
  exit /b 1
)

echo.
echo [2/3] Compilando TypeScript a produccion...
call npm --prefix backend run build
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Fallo la compilacion de TypeScript.
  pause
  exit /b 1
)

echo.
echo [3/3] Iniciando ISO-Guia 29110 en http://localhost:4000 ...
echo       Cuenta Docente: docente@espe.edu.ec  ^|  Clave: Espe2026!
echo       Cuenta Admin:   admin@espe.edu.ec    ^|  Clave: Espe2026!
echo       ^(Presiona Ctrl+C para detener el servidor^)
echo.

start "" "http://localhost:4000"
call npm --prefix backend start
