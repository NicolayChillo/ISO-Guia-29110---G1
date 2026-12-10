# ISO-Guía 29110

Sistema web para la consulta, autoevaluación por roles y seguimiento del estado de aplicación de la familia de normas **ISO/IEC 29110** (entidades muy pequeñas — VSE).

Proyecto desarrollado para la asignatura de **Aseguramiento de la Calidad del Software** (NRC 36844) — Departamento de Ciencias de la Computación, Carrera de Ingeniería de Software, **Universidad de las Fuerzas Armadas ESPE**.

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
* **Backend (Lógica de Negocio):** Node.js + Express + TypeScript (validación mediante Value Objects, control de acceso por roles de plataforma y roles VSE, servicio puro `CalculadoraCumplimiento`, exportación `.xlsx`/`.csv` con ExcelJS y suite de 69 pruebas automatizadas con Vitest + Supertest).
* **Base de Datos y Almacenamiento (Datos):** [Supabase](https://supabase.com/) (PostgreSQL con Row Level Security, Supabase Auth con contraseñas cifradas bcrypt y Supabase Storage bucket `evidencias`), más motor portable `LocalSeedStore` (`DATA_SOURCE=local`) para instalaciones autónomas sin conexión (`RNF-06`).

---

## Estructura del Repositorio

```text
├── docs/                      # Informe Técnico (APA 7), Manuales y carpeta PerfilBasico/ (GP/IS)
├── frontend/                  # Interfaz web (M1 Biblioteca, M2 Ficha, Mapa, M4 Checklist, M5 Tablero, M7 Admin)
├── backend/                   # API REST en TypeScript (domain, application, infrastructure, presentation, tests)
├── supabase/                  # Scripts SQL numerados (01..09) y catálogo JSON verificado de las 14 normas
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
npm --prefix backend test            # Ejecuta las 69 pruebas automatizadas (Vitest + Supertest)
npm --prefix backend run dev         # Inicia Frontend + API REST en http://localhost:4000
```

---

## Despliegue en la Nube (Render / Railway / Docker)

El backend sirve estáticamente la carpeta `frontend/` bajo el mismo dominio, por lo que **un solo servicio web** publica todo el sistema sin problemas de CORS:

* **Render (Blueprint automático):** Conecta el repositorio en Render → *New Blueprint Instance* (`render.yaml`) y define en el panel las 3 variables secretas (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
* **Docker / Railway:** Usa el `Dockerfile` de la raíz:
  ```bash
  docker build -t iso-guia-29110 .
  docker run -p 4000:4000 --env-file backend/.env iso-guia-29110
  ```

---

## Credenciales de Prueba Oficiales (Incluye Usuario para el Docente)

Las siguientes cuentas funcionan **tanto conectadas a Supabase como en el instalador local** (también disponibles con botón de autocompletado rápido en el panel *Iniciar Sesión*):

| Perfil / Propósito | Correo Electrónico | Contraseña | Rol Plataforma | Roles VSE Asignados | Qué puede evaluar en la demostración |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Usuario Docente (Ing. Diego Gamboa Mgtr.)** | `docente@espe.edu.ec` | `Espe2026!` | `evaluador` | `GP, LT, AN, DIS, PR, ET, CL` | Consultar biblioteca/fichas (M1–M3), crear organizaciones, realizar checklists en todos los roles VSE y adjuntar evidencias (M4), consultar tablero (M5) y exportar reportes Excel/CSV (M6). |
| **Administrador de Plataforma** | `admin@espe.edu.ec` | `Espe2026!` | `administrador` | `GP, LT, AN, DIS, PR, ET, CL` | Acceso total M1–M6 + consola **`05 ADMIN M7`** (crear nuevas familias como ISO/IEC 25010 sin tocar código, gestionar normas, apartados, ítems y usuarios). |
| **Evaluador del Equipo VSE** | `evaluador@espe.edu.ec` | `Espe2026!` | `evaluador` | `GP, LT, AN, DIS, PR, ET` | Evaluar listas de verificación, registrar observaciones, brechas, acciones de mejora y evidencias en sus organizaciones. |
| **Cliente / Consultor (`Finca JIRAH`)** | `cliente@fincajirah.ec` | `Espe2026!` | `consultor` | `CL` | Acceso de **solo lectura** (`RNF-03`): visualización del tablero ejecutivo M5, brechas pendientes, historial y descarga de reportes M6. |

---

## Declaración de Integridad Académica

Las descripciones e introducciones de las 14 normas de la familia ISO/IEC 29110 han sido redactadas con paráfrasis propia del equipo citando las fuentes oficiales verificadas. El uso de herramientas de Inteligencia Artificial como apoyo en el desarrollo y documentación se declara detalladamente en el Informe Técnico conforme a la sección 10 de la guía de actividad.
