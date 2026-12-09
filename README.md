# ISO-Guía 29110

Sistema web para la consulta, autoevaluación y seguimiento del estado de aplicación de la familia de normas **ISO/IEC 29110** (entidades muy pequeñas - VSE).

Proyecto desarrollado para la asignatura de **Aseguramiento de la Calidad del Software** (NRC 36844/5) — Departamento de Ciencias de la Computación, Carrera de Ingeniería de Software, **Universidad de las Fuerzas Armadas ESPE**.

---

## Equipo de Desarrollo y Roles (Perfil Básico)

| Integrante | Rol ISO/IEC 29110 | Responsabilidad Principal |
| :--- | :--- | :--- |
| **Nicolay Chillo** | Gestor de Proyecto (GP) / Analista (AN) | Gestión en Jira y Git, documentación GP/IS, fichas de normas (M1-M3). |
| **Justin Villarroel** | Líder Técnico (LT) / Diseñador (DIS) | Arquitectura de 3 capas, base de datos en Supabase, API de administración (M7) y despliegue. |
| **Ariel Morillo** | Programador (PR) / Equipo de Trabajo (ET) | Interfaz web (HTML/CSS/JS), vistas por rol, checklists (M4) y tablero de control (M5). |
| **Kenny Gavilanez** | Programador (PR) / Equipo de Trabajo (ET) | Lógica de cálculo, exportación de reportes (M6), carga de checklists y pruebas automatizadas. |

---

## Arquitectura y Tecnologías

El sistema sigue una **arquitectura de tres capas** con separación entre presentación, lógica de negocio y datos:

* **Frontend (Presentación):** HTML5, CSS3, JavaScript (consumo de API REST vía `fetch`).
* **Backend (Lógica de Negocio):** API REST independiente (validación de roles, cálculo de cumplimiento y generación de reportes).
* **Base de Datos y Almacenamiento (Datos):** [Supabase](https://supabase.com/) (PostgreSQL, Auth y Storage para evidencias).

---

## Estructura del Repositorio

```text
├── frontend/          # Interfaz web (HTML, CSS, JS) dividida por módulos y paneles de rol
├── backend/           # API REST, lógica de negocio, cálculo de estado y exportación
├── supabase/          # Scripts SQL de creación de tablas (schema) y datos iniciales (seed)
├── docs/              # Informe técnico (APA 7), manuales, diagramas y evidencias GP/IS
└── README.md          # Guía de instalación y uso del sistema
```

---

## Módulos del Sistema

* **M1. Biblioteca / Guía:** Índice navegable de la familia ISO/IEC 29110, buscador por palabra clave y mapa gráfico.
* **M2. Ficha de cada norma:** Detalle de edición, propósito, audiencia e introducción redactada por el equipo.
* **M3. Acceso al documento:** Enlace a la fuente oficial o catálogo institucional respetando derechos de autor.
* **M4. Lista de verificación:** Paneles diferenciados por rol (`GP`, `LT`, `AN`, `DIS`, `PR`, `ET`, `CL`) para marcar cumplimiento y adjuntar evidencias.
* **M5. Tablero de resultados:** Cálculo automático del porcentaje de cumplimiento, estado de aplicación, gráficos de avance y brechas pendientes.
* **M6. Reportes:** Exportación del estado de evaluación a formato de hoja de cálculo (`.xlsx` / `.csv`).
* **M7. Administración:** Gestión de normas, apartados, ítems de verificación y usuarios por rol.

---

## Instalación y Ejecución Local

### 1. Clonar el repositorio
```bash
git clone <URL_DEL_REPOSITORIO>
cd <NOMBRE_DE_LA_CARPETA>
```

### 2. Configurar la Base de Datos en Supabase
1. Ingresa a tu proyecto en [Supabase](https://supabase.com/) y abre el **SQL Editor**.
2. Ejecuta los scripts ubicados en la carpeta `/supabase`:
   * Primero el archivo `.sql` de esquema para crear las tablas, relaciones y políticas.
   * Luego el script `seed` para cargar las normas iniciales, checklists y usuarios de prueba.

### 3. Configurar variables de entorno (Backend)
Crea un archivo `.env` dentro de la carpeta `/backend` con las credenciales de tu proyecto en Supabase:
```env
SUPABASE_URL=tu_url_de_supabase
SUPABASE_KEY=tu_anon_o_service_key
PORT=3000
```

### 4. Ejecutar el Backend
```bash
cd backend
# Instalar dependencias y arrancar el servidor (completar según lenguaje elegido)
```

### 5. Ejecutar el Frontend
Abre `frontend/index.html` mediante un servidor local (por ejemplo, la extensión *Live Server* en VS Code o `npx serve frontend`).

---

## Credenciales de Prueba (Demo)

*(Completar antes de la entrega final con el usuario de prueba para el docente)*

* **URL del sistema:** `http://localhost:...`
* **Usuario Evaluador / Admin:** `pendiente@espe.edu.ec`
* **Contraseña:** `********`

---

## Declaración de Integridad Académica

Las descripciones de las normas han sido redactadas con paráfrasis propia citando las fuentes oficiales de ISO/IEC. Cualquier herramienta de Inteligencia Artificial utilizada como apoyo en el desarrollo y documentación se encuentra debidamente declarada en el Informe Técnico.