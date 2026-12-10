# ISO-Guía 29110

Sistema web para la consulta, autoevaluación por roles y seguimiento del estado de aplicación de la familia de normas **ISO/IEC 29110** (entidades muy pequeñas — VSE).

Proyecto desarrollado para la asignatura de **Aseguramiento de la Calidad del Software** (NRC 36844) — Departamento de Ciencias de la Computación, Carrera de Ingeniería de Software, **Universidad de las Fuerzas Armadas ESPE**.

> **Sistema Desplegado en Producción (En Vivo · Vercel + Supabase):**  
> **URL pública:** https://iso-guia-29110-g1-backend.vercel.app/  
> **Estado de API (`/api/health`):** https://iso-guia-29110-g1-backend.vercel.app/api/health  
> **Usuario de prueba para el docente:** `docente@espe.edu.ec` · **Contraseña:** `Espe2026!` *(ver tabla completa de los 8 perfiles al final de este documento).*

---

## Equipo de Desarrollo y Roles (Perfil Básico)

| Integrante | Rol ISO/IEC 29110 | Responsabilidad Principal |
| :--- | :--- | :--- |
| **Nicolay Chillo** | Gestor de Proyecto (GP) / Analista (AN) | Gestión en Jira y Git, documentación GP/IS, fichas de normas (M1–M3). |
| **Justin Villarroel** | Líder Técnico (LT) / Diseñador (DIS) | Arquitectura de 3 capas, base de datos en Supabase, módulo M7 (Admin) y despliegue. |
| **Ariel Morillo** | Programador (PR) / Equipo de Trabajo (ET) | Interfaz web (HTML/CSS/JS), vistas por rol, checklists (M4) y tablero de control (M5). |
| **Kenny Gavilanez** | Programador (PR) / Equipo de Trabajo (ET) | Lógica de cálculo, exportación de reportes (M6), carga de checklists y pruebas automatizadas. |

---

## Arquitectura y Tecnologías

El sistema sigue una **arquitectura de tres capas** desacoplada con inversión de dependencias (principios **SOLID**):

* **Frontend (Presentación):** HTML5, CSS3 (diseño editorial Swiss-Grid con modo claro y modo oscuro accesible `RNF-07`), JavaScript ES Modules y Chart.js, servido de forma unificada por el servidor Express o por cualquier host estático.
* **Backend (Lógica de Negocio):** Node.js + Express + TypeScript (validación mediante Value Objects, control de acceso por roles de plataforma y roles VSE, entrega de Enunciado del Trabajo / SOW del Cliente al equipo, carga de evidencias por URL y archivo físico hasta 5 MB, servicio puro `CalculadoraCumplimiento`, exportación `.xlsx`/`.csv` con ExcelJS y suite de **71 pruebas automatizadas** con Vitest + Supertest).
* **Base de Datos y Almacenamiento (Datos):** [Supabase](https://supabase.com/) (PostgreSQL con Row Level Security, Supabase Auth con contraseñas cifradas bcrypt y Supabase Storage bucket `evidencias`), más motor portable `LocalSeedStore` (`DATA_SOURCE=local`) para instalaciones autónomas sin conexión (`RNF-06`).

---

## Estructura del Repositorio

```text
├── api/                       # Entrypoint Serverless de Vercel (api/index.js -> Express createApp)
├── docs/                      # Informe Técnico (APA 7), Manual de Usuario, Manual de Instalación, Presentación y PerfilBasico/ (GP/IS)
├── frontend/                  # Interfaz web (Biblioteca, Mapa de Familia, Ficha, Checklist por roles, Tablero Ejecutivo y Admin)
├── backend/                   # API REST en TypeScript (domain, application, infrastructure, presentation, tests)
├── supabase/                  # Scripts SQL numerados (01..09) y catálogo JSON verificado de las 14 normas
├── vercel.json                # Configuración de despliegue unificado en producción (Vercel + Supabase)
├── instalar-y-ejecutar.bat    # Instalador y lanzador local de 1 clic para Windows (RNF-06)
├── instalar-y-ejecutar.sh     # Instalador y lanzador local para Linux / macOS
├── Dockerfile                 # Imagen Docker unificada (Frontend + Backend en puerto 4000)
├── render.yaml                # Blueprint de despliegue en la nube (Render Web Service)
└── README.md                  # Guía de instalación, despliegue y credenciales de prueba
```

---

## Opción A — Instalación Rápida de 1 Clic (Portable / Otro Equipo · `RNF-06`)

Requisito único: tener instalado **Node.js v20 LTS o superior** ([nodejs.org](https://nodejs.org/)).

1. Clonar o descomprimir el proyecto:
   ```bash
   git clone https://github.com/NicolayChillo/ISO-Guia-29110---G1.git
   cd ISO-Guia-29110---G1
   ```
2. Ejecutar el instalador según el sistema operativo:
   * **Windows:** doble clic sobre `instalar-y-ejecutar.bat` (o ejecutar `.\instalar-y-ejecutar.bat` en terminal).
   * **Linux / macOS:** `chmod +x instalar-y-ejecutar.sh && ./instalar-y-ejecutar.sh`

El instalador verifica Node.js, genera automáticamente `backend/.env` en modo portable (`DATA_SOURCE=local`) si no existe, instala dependencias, compila TypeScript y abre la aplicación completa (Frontend + Backend) en **`http://localhost:4000`**.

---

## Opción B — Instalación Conectada a Supabase (Entorno en la Nube)

### 1. Ejecutar scripts SQL en Supabase
En tu proyecto de [Supabase](https://supabase.com/) → **SQL Editor**, ejecuta en orden los scripts de `supabase/sql/`:
1. `01_tablas_modelo_datos.sql` (9 entidades de la Tabla 5 + `organizacion_usuario`).
2. `02_auth_y_rls.sql` (trigger `auth.users` → `public.usuario` y políticas RLS).
3. `03_storage_bucket.sql` (bucket privado `evidencias` y políticas de Storage).
4. `04_seed_familia_normas.sql`, `05_seed_perfil_basico_5_1_2.sql` y `06_seed_items_otras_partes.sql` (14 partes de la Tabla 6 y 105 ítems).
5. `09_activar_permisos_y_demo_docente.sql` (consolida permisos `GRANT` de lectura/escritura y M7, enlaces oficiales verificados y organizaciones de demostración).

### 2. Configurar `backend/.env`
Copia `backend/.env.example` a `backend/.env` y coloca las credenciales del proyecto Supabase:
```env
PORT=4000
CORS_ORIGIN=*
DATA_SOURCE=supabase

SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_ANON_KEY=tu-publishable-o-anon-key
SUPABASE_SERVICE_ROLE_KEY=tu-secret-o-service-role-key
SUPABASE_STORAGE_BUCKET=evidencias
```

### 3. Aprovisionar cuentas de prueba, probar y levantar el sistema
```bash
npm --prefix backend install
npm --prefix backend run seed:demo   # Crea/actualiza las cuentas en Supabase Auth + evaluación Finca JIRAH
npm --prefix backend test            # Ejecuta las 71 pruebas automatizadas (Vitest + Supertest)
npm --prefix backend run dev         # Inicia Frontend + API REST en http://localhost:4000
```

---

## Despliegue en la Nube (Vercel + Supabase / Render / Docker)

El sistema unifica la interfaz estática (`frontend/`) y la API REST (`/api`) bajo el mismo dominio, evitando problemas de CORS:

* **Producción actual (Vercel + Supabase):** https://iso-guia-29110-g1-backend.vercel.app/ (configurado mediante [`vercel.json`](vercel.json) y [`api/index.js`](api/index.js)):
  1. Importa el repositorio en Vercel dejando el **Root Directory** en `./` y **Framework Preset** en `Other`.
  2. Configura en **Environment Variables**: `DATA_SOURCE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=evidencias` y `CORS_ORIGIN=*`.
  3. Despliega y valida `https://iso-guia-29110-g1-backend.vercel.app/api/health`. *(Nota: las funciones serverless de Vercel admiten un máximo de 4.5 MB por petición, por lo que en archivos adjuntos Base64 el límite efectivo es ~3.2 MB).*
* **Render (Blueprint automático):** Conecta el repositorio en Render → *New Blueprint Instance* (`render.yaml`) y define en el panel las 3 variables secretas (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
* **Docker / Railway:** Usa el `Dockerfile` de la raíz:
  ```bash
  docker build -t iso-guia-29110 .
  docker run -p 4000:4000 --env-file backend/.env iso-guia-29110
  ```

---

## Documentación y Entregables (`docs/`)

* **Informe Técnico (APA 7):** [`docs/Informe_Tecnico_ISO29110.pdf`](docs/Informe_Tecnico_ISO29110.pdf)
* **Manual de Usuario (APA 7 con capturas reales):** [`docs/Manual_de_Usuario_ISO29110.pdf`](docs/Manual_de_Usuario_ISO29110.pdf)
* **Manual Técnico de Instalación:** [`docs/Manual_Instalación.pdf`](docs/Manual_Instalación.pdf)
* **Presentación del Proyecto:** [`docs/iso-guía-29110-presentación.pptx`](docs/iso-guía-29110-presentación.pptx)
* **Evidencias del Perfil Básico (GP / IS):** [`docs/PerfilBasico/`](docs/PerfilBasico/) (Plan GP, Cronograma Jira, SRS, Diseño y Trazabilidad, Informe de Pruebas y Actas de Reunión / Cierre)
* **Reporte de Ejemplo generado por el sistema:** [`backend/docs/evidencia-reportes/`](backend/docs/evidencia-reportes/) (`.xlsx` y `.csv`)

---

## Credenciales de Prueba Oficiales (Incluye Usuario para el Docente)

Las siguientes cuentas funcionan **tanto conectadas a Supabase como en el instalador local**. Por seguridad y realismo en la demostración, el formulario de inicio de sesión solicita ingresar el correo y la contraseña manualmente:

| Perfil / Propósito | Correo Electrónico | Contraseña | Rol Plataforma | Roles VSE Asignados | Alcance en la plataforma |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Usuario Docente (Ing. Diego Gamboa Mgtr.)** | `docente@espe.edu.ec` | `Espe2026!` | `evaluador` | `GP, LT, AN, DIS, PR, ET, CL` | Acceso integral de evaluación: biblioteca/fichas (M1–M3), creación de organizaciones, checklist en todos los roles VSE con evidencias URL/archivo (M4), tablero (M5) y exportación Excel/CSV (M6). |
| **Administrador de Plataforma** | `admin@espe.edu.ec` | `Espe2026!` | `administrador` | `GP, LT, AN, DIS, PR, ET, CL` | Acceso total M1–M6 + consola **`05 ADMIN`** (crear nuevas familias como ISO/IEC 25010 sin tocar código, gestionar normas, apartados, ítems y usuarios). |
| **Cliente / Consultor (`Finca JIRAH`)** | `cliente@fincajirah.ec` | `Espe2026!` | `consultor` | `CL` | Envía el **Enunciado del Trabajo (SOW)** con documento adjunto; audita en **solo lectura** (`RNF-03`) únicamente cortes publicados (`cerrada`) en su tablero M5 (5 gráficos, línea de tiempo y aportes por rol) y exporta reportes M6. Sin acceso a borradores ni al checklist editable. |
| **Gestor de Proyecto / Analista** | `gp@espe.edu.ec` | `Espe2026!` | `evaluador` | `GP, AN` | Recibe el SOW del Cliente, evalúa ítems de `GP`/`AN`, accede a la vista consolidada `TODOS` y **cierra/publica cortes** hacia el Cliente. |
| **Líder Técnico / Diseñador** | `lt@espe.edu.ec` | `Espe2026!` | `evaluador` | `LT, DIS` | Recibe el SOW del Cliente, evalúa ítems de `LT`/`DIS`, accede a `TODOS` y puede **cerrar/publicar cortes** al Cliente. |
| **Programador** | `pr@espe.edu.ec` | `Espe2026!` | `evaluador` | `PR, ET` | Acceso enfocado únicamente a sus ítems `PR`/`ET` en modo borrador colaborativo (sin acceso a `TODOS` ni a publicación). |
| **Equipo de Trabajo** | `et@espe.edu.ec` | `Espe2026!` | `evaluador` | `ET, PR` | Acceso enfocado a ítems de pruebas/actas (`ET`/`PR`) en modo borrador colaborativo (sin acceso a publicación). |
| **Evaluador Integral VSE** | `evaluador@espe.edu.ec` | `Espe2026!` | `evaluador` | `GP, LT, AN, DIS, PR, ET` | Perfil consolidado para evaluar cualquier rol interno del equipo VSE y publicar cortes. |

---

## Declaración de Integridad Académica

Las descripciones e introducciones de las 14 normas de la familia ISO/IEC 29110 han sido redactadas con paráfrasis propia del equipo citando las fuentes oficiales verificadas. El uso de herramientas de Inteligencia Artificial como apoyo en el desarrollo y documentación se declara detalladamente en el Informe Técnico conforme a la sección 10 de la guía de actividad.
