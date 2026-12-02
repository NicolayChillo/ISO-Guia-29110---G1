-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-11 - Módulo M7: Administración básica (Backend/Front)
-- ARCHIVO: 08_m7_permisos_admin.sql
-- DESCRIPCIÓN:
--   Concede permisos DML sobre las tablas del catálogo (familia, norma,
--   apartado, item) al rol 'authenticated' para que los usuarios con rol
--   'administrador' puedan gestionar el catálogo vía RLS (public.es_administrador())
--   tanto con JWT de usuario como con service_role.
-- =============================================================================

BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.familia, public.norma, public.apartado, public.item
  TO authenticated;

GRANT ALL PRIVILEGES
  ON public.familia, public.norma, public.apartado, public.item
  TO service_role;

COMMIT;
