# Backend Separado (API REST + Supabase Auth) - `ISO-05`

Servicio Backend independiente construido en **Node.js + Express + TypeScript** conectado a **Supabase (PostgreSQL + Supabase Auth + Storage)** para el sistema **ISO-Guía 29110**.

## Arquitectura por Capas y Principios SOLID

Siguiendo la sección `4.8` de la guía oficial, el backend separa estrictamente responsabilidades en capas desacopladas con inversión de dependencias (`DIP`):

- `src/domain/`:
  - **Value Objects**: `Email`, `IdentificadorUuid`.
  - **Servicios de Dominio**: `CalculadoraCumplimiento` (implementa la fórmula oficial `[(C + 0.5 * P) / (T - NA)] * 100` y la clasificación automática de estados de la `Tabla 4`) y `AccesoOrganizacion` (reglas puras de pertenencia y rol VSE).
  - **Puertos (`ports/repositories.ts`)**: contratos abstractos `IAuthGateway`, `INormaRepository`, `IEvaluacionRepository`.
- `src/application/use-cases/`:
  - Casos de uso con responsabilidad única (`SRP`): `LoginUseCase`, `ListarNormasUseCase`, `CrearEvaluacionUseCase`, `ObtenerTableroUseCase`, `CalcularCumplimientoUseCase`, `ExportarReporteUseCase`.
- `src/infrastructure/supabase/`:
  - Adaptadores concretos hacia Supabase (`SupabaseAuthGateway`, `SupabaseNormaRepository`, `SupabaseEvaluacionRepository`).
- `src/infrastructure/reportes/`:
  - Generadores de reportes (`ExcelReportGenerator` con `exceljs` y `CsvReportGenerator` con BOM UTF-8 y escape RFC 4180).
- `src/presentation/`:
  - Servidor HTTP Express, middlewares de autenticación JWT (`Bearer <token>`) y autorización por rol de plataforma (`administrador`, `evaluador`, `consultor`) y por organización/rol VSE, controlador de errores y rutas.

## Instalación y Configuración

1. Copiar `.env.example` a `.env` y completar las credenciales del proyecto Supabase:

```bash
cd backend
cp .env.example .env
npm install
```

2. Comandos disponibles:

```bash
npm run dev     # Ejecución en desarrollo con recarga automática (puerto 4000)
npm test        # Ejecuta pruebas unitarias y de integración (Vitest + Supertest)
npm run build   # Compila TypeScript a JavaScript en dist/
npm start       # Inicia el servidor compilado en producción
```

## Pruebas automatizadas y evidencia de reportes (ISO-12 / ISO-16)

La suite de pruebas cubre las reglas de dominio, los casos de uso y los endpoints HTTP:

- `tests/domain/calculadoraCumplimiento.test.ts`: fórmula oficial de cumplimiento y clasificación de estados.
- `tests/domain/accesoOrganizacion.test.ts`: los 7 roles VSE (`GP`, `LT`, `AN`, `DIS`, `PR`, `ET`, `CL`), bypass del administrador, organizaciones ajenas y roles no asignados.
- `tests/application/exportarReporte.test.ts`: generación real de `.xlsx` y `.csv` (BOM UTF-8, escape RFC 4180) y errores `400`, `403` y `404`.
- `tests/presentation/apiEndpoints.test.ts`: integración de los endpoints con Supertest.

```bash
cd backend
npm test                 # Ejecuta toda la suite (Vitest)
npm run demo:reporte     # Genera la evidencia de demostración en docs/evidencia-reportes/
```

El comando `npm run demo:reporte` simula una evaluación del Perfil Básico (`ISO/IEC 29110-5-1-2`) con ítems de Gestión de Proyectos (`GP.1`–`GP.4`) e Implementación de Software (`IS.1`–`IS.6`), y utiliza el `ExportarReporteUseCase` real para dejar como evidencia:

- `docs/evidencia-reportes/reporte-demo-29110-5-1-2.xlsx`
- `docs/evidencia-reportes/reporte-demo-29110-5-1-2.csv`

## Endpoints Base (`ISO-05`)

Todos los endpoints están disponibles tanto en la raíz (`/`) como bajo el prefijo `/api`:

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Público | Verifica estado activo del servicio. |
| `GET` | `/normas` | Público | Lista normas de la familia (filtros opcionales: `?tipo=guias`, `?familia_id=<uuid>`, `?q=29110-5-1-2`). |
| `POST` | `/login` | Público | Autentica `{ correo, password }` contra Supabase Auth y retorna `accessToken` + perfil y roles VSE. |
| `POST` | `/evaluaciones` | `Bearer JWT` (`administrador`, `evaluador`) + acceso a la organización | Registra una evaluación para `{ organizacion_id, norma_id, respuestas[] }`, valida que el usuario tenga el `rol_aportante` asignado en la organización y que el ítem permita ese rol VSE, y calcula automáticamente porcentaje y estado. |
| `GET` | `/tablero/:id` | `Bearer JWT` + acceso a la organización | Retorna el tablero de estado de la organización (o evaluación) `:id`: resumen global, avance por norma, desglose por proceso (`GP` / `IS`) y lista de brechas (`NC` / `P`) con acción de mejora. |
| `GET` | `/evaluaciones/:id/cumplimiento` | `Bearer JWT` (`administrador`, `evaluador`, `consultor`) + acceso a la organización | Retorna las métricas oficiales de cumplimiento de una evaluación: conteos `C`, `P`, `NC`, `NA`, porcentaje, avance de revisión, estado y datos de la evaluación. |
| `GET` | `/reportes/:evaluacionId/exportar` | `Bearer JWT` (`administrador`, `evaluador`, `consultor`) + acceso a la organización | Exporta el reporte de la evaluación en Excel `.xlsx` (hojas `Resumen` y `Detalle por Ítem`) o CSV UTF-8 con `?formato=csv`. Responde con `Content-Disposition: attachment`. |

### Exportación de reportes (M6)

`GET /reportes/:evaluacionId/exportar?formato=xlsx|csv`

- `formato` es opcional y por defecto `xlsx`. Cualquier otro valor responde `400`.
- `xlsx`: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` con dos hojas formateadas (`Resumen` y `Detalle por Ítem`).
- `csv`: `text/csv; charset=utf-8`, con BOM UTF-8 y escape seguro de comas, comillas y saltos de línea.
- Nombre de archivo: `reporte-<código-normalizado>-<YYYY-MM-DD>.<ext>` (por ejemplo, `reporte-ISO-IEC-29110-5-1-2-2026-12-08.xlsx`).
