# Base de Datos, Autenticación y Storage en Supabase (`ISO-02`)

Esta carpeta contiene los scripts SQL listos para ejecutar en el **SQL Editor** de Supabase para dejar operativa la capa de persistencia, seguridad (`Supabase Auth` + `RLS`) y almacenamiento de archivos (`Supabase Storage`) del sistema **ISO-Guía 29110**.

## Orden de ejecución en Supabase

Ingresa a tu proyecto en Supabase -> **SQL Editor** -> **New query**, y ejecuta los archivos en este orden:

1. `sql/01_tablas_modelo_datos.sql`
   - Crea las **9 entidades mínimas obligatorias de la Tabla 5**:
     - `familia`: permite extensibilidad a futuras familias de normas (p. ej., ISO 9001 o ISO/IEC 25010) sin modificar el código fuente.
     - `norma`: partes de la serie con código, título, edición, tipo (`vision_general`, `perfiles`, `evaluacion_certificacion`, `guias`), propósito, audiencia, introducción, enlace oficial y tipo de acceso.
     - `apartado`: procesos/actividades de cada norma (`GP.1`, `IS.2`, etc.) con identificador de `proceso` (`GP`, `IS`) para el desglose del tablero.
     - `item`: ítems de verificación con código, enunciado, producto esperado, `rol_responsable` y arreglo tipado `roles_vse`.
     - `organizacion`: organizaciones o proyectos evaluados con número de personas y perfil objetivo.
     - `usuario`: perfil vinculado `1:1` con `auth.users`, rol de plataforma (`administrador`, `evaluador`, `consultor`) y rol VSE opcional.
     - `evaluacion`: vincula organización con norma, porcentaje calculado, estado de aplicación (`Tabla 4`) y ciclo (`borrador` / `cerrada` para historial `RF-14`).
     - `respuesta`: valor (`C`, `P`, `NC`, `NA`), observación, `accion_mejora` (para brechas `RF-12`), responsable, `estado_trabajo` y validación del cliente.
     - `evidencia`: respaldos tipo `archivo` o `enlace` con soporte de versionado (`v1.0`, `v1.1`, etc.) y autoría por rol.
   - Incluye además la tabla relacional `organizacion_usuario` para asignar múltiples roles del Perfil Básico ISO/IEC 29110 (`GP`, `LT`, `AN`, `DIS`, `PR`, `ET`, `CL`) a los integrantes de cada proyecto.

2. `sql/02_auth_y_rls.sql`
   - Configura el trigger `on_auth_user_created` sobre `auth.users` para crear automáticamente el registro en `public.usuario` cada vez que un usuario se registra o es dado de alta desde **Supabase Auth**.
   - Activa **Row Level Security (RLS)** en todas las tablas con control de acceso basado en roles (`RNF-03`, `RF-15`).

3. `sql/03_storage_bucket.sql`
   - Crea y configura el bucket privado **`evidencias`** en **Supabase Storage** (límite de 10 MB por archivo, formatos PDF, Office, ZIP, imágenes y texto).
   - Define las políticas RLS sobre `storage.objects` para que evaluadores y administradores puedan adjuntar evidencias y los consultores puedan visualizarlas mediante URLs firmadas.

4. `sql/04_seed_familia_normas.sql` (**ISO-04**)
   - Inserta de forma idempotente la familia `ISO/IEC 29110` y sus **14 partes oficiales** con ficha técnica, propósito, audiencia, introducción, enlace oficial y tipo de acceso.
   - Usa `BEGIN; ... COMMIT;` y `ON CONFLICT ... DO UPDATE`.

5. `sql/05_seed_perfil_basico_5_1_2.sql` (**ISO-04**)
   - Inserta los **10 apartados** del Perfil Básico `ISO/IEC 29110-5-1-2` (`GP.1` a `GP.4` e `IS.1` a `IS.6`).
   - Inserta el checklist de **40 ítems verificables** con `enunciado`, `producto_esperado`, `rol_responsable` y `roles_vse`.

6. `sql/06_seed_items_otras_partes.sql` (**ISO-04**)
   - Inserta un apartado principal y **5 ítems de verificación** por cada una de las otras **13 partes**.
   - Total: **65 ítems**.

> El manifiesto `seed/manifest.json` resume los conteos esperados del seed para su validación automatizada: **1 familia, 14 normas, 23 apartados y 105 ítems** (40 del Perfil Básico + 65 de las otras 13 partes).

## Verificación del seed

Después de ejecutar `01` a `06`, se puede comprobar la carga con:

```sql
SELECT COUNT(*) FROM public.familia WHERE codigo = 'ISO/IEC 29110';
SELECT COUNT(*) FROM public.norma;
SELECT COUNT(*) FROM public.apartado;
SELECT COUNT(*) FROM public.item;
```

Resultados esperados: **1** familia, **14** normas, **23** apartados y **105** ítems.

## Configuración recomendada de Supabase Auth

En el panel de Supabase -> **Authentication** -> **Providers** -> **Email**:
- Mantener **Enable Email provider** activado.
- Para pruebas rápidas del equipo sin servidor SMTP externo, se recomienda desactivar temporalmente **Confirm email** en entorno de desarrollo.
