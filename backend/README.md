# Backend Separado (API REST + Supabase Auth) - `ISO-05`

Servicio Backend independiente construido en **Node.js + Express + TypeScript** conectado a **Supabase (PostgreSQL + Supabase Auth + Storage)** para el sistema **ISO-Guía 29110**.

## Arquitectura por Capas y Principios SOLID

Siguiendo la sección `4.8` de la guía oficial, el backend separa estrictamente responsabilidades en capas desacopladas con inversión de dependencias (`DIP`):

- `src/domain/`:
  - **Value Objects**: `Email`, `IdentificadorUuid`.
  - **Servicios de Dominio**: `CalculadoraCumplimiento` (implementa la fórmula oficial `[(C + 0.5 * P) / (T - NA)] * 100` y la clasificación automática de estados de la `Tabla 4`) y `AccesoOrganizacion` (reglas puras de pertenencia y rol VSE).
  - **Puertos (`ports/repositories.ts`)**: contratos abstractos `IAuthGateway`, `INormaRepository`, `IEvaluacionRepository`.
- `src/application/use-cases/`:
  - Casos de uso con responsabilidad única (`SRP`): `LoginUseCase`, `ListarNormasUseCase`, `CrearEvaluacionUseCase`, `ObtenerTableroUseCase`, `CalcularCumplimientoUseCase`.
- `src/infrastructure/supabase/`:
  - Adaptadores concretos hacia Supabase (`SupabaseAuthGateway`, `SupabaseNormaRepository`, `SupabaseEvaluacionRepository`).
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
