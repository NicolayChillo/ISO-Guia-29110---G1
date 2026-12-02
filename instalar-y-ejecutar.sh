#!/usr/bin/env bash
set -euo pipefail

echo "============================================================================"
echo "  ISO-GUÍA 29110 (ESPE - NRC 36844/5 - GRUPO 1)"
echo "  Instalador y Ejecutor Unificado (Frontend + Backend API REST)"
echo "============================================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js no está instalado. Instala Node.js LTS (>= 20) desde https://nodejs.org/"
  exit 1
fi

echo "[OK] Node.js detectado: $(node -v)"

if [ ! -f "backend/.env" ]; then
  echo "[INFO] Creando backend/.env en modo portable (DATA_SOURCE=local)..."
  cat <<EOF > backend/.env
PORT=4000
CORS_ORIGIN=*
DATA_SOURCE=local
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=evidencias
EOF
fi

echo "[1/3] Instalando dependencias..."
npm --prefix backend install

echo "[2/3] Compilando TypeScript..."
npm --prefix backend run build

echo "[3/3] Iniciando sistema en http://localhost:4000 (Docente: docente@espe.edu.ec / Espe2026!)"
npm --prefix backend start
