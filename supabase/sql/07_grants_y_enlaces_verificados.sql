-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- ARCHIVO: 07_grants_y_enlaces_verificados.sql
-- DESCRIPCIÓN:
--   1. Concede permisos SQL (GRANT) al esquema public y sus tablas para los
--      roles anon, authenticated y service_role (resuelve error 42501 en API).
--   2. Sincroniza en public.norma las ediciones vigentes, enlaces oficiales
--      verificados y tipos de acceso definidos en supabase/seed/normas_29110.json
--      (revisados el 2026-12-08) y corrige tipo='perfiles' en ISO/IEC 29110-2-1.
-- =============================================================================

BEGIN;

-- 1. PERMISOS DE ESQUEMA Y TABLAS (necesarios junto a RLS en Supabase)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.familia, public.norma, public.apartado, public.item
  TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.organizacion, public.organizacion_usuario,
     public.evaluacion, public.respuesta, public.evidencia, public.usuario
  TO authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;

-- 2. ACTUALIZAR EDICIONES, ENLACES VERIFICADOS Y ACCESO (normas_29110.json)
UPDATE public.norma
SET titulo = 'Visión general (Overview)',
    edicion = '2024',
    tipo = 'vision_general',
    enlace_oficial = 'https://www.iso.org/standard/85337.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'ISO/IEC (2024a) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-1-1';

UPDATE public.norma
SET titulo = 'Vocabulario',
    edicion = '2024',
    tipo = 'vision_general',
    enlace_oficial = 'https://www.iso.org/standard/85338.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'ISO/IEC (2024b) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-1-2';

UPDATE public.norma
SET titulo = 'Marco y taxonomía de perfiles',
    edicion = '2015 + Amd 1:2022',
    tipo = 'perfiles',
    enlace_oficial = 'https://www.iso.org/standard/62712.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2015) + Amd 1:2022 (https://www.iso.org/standard/82492.html) — Catálogo ISO (159 CHF + 18 CHF).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-2-1';

UPDATE public.norma
SET titulo = 'Guía de evaluación de procesos',
    edicion = '2020',
    tipo = 'evaluacion_certificacion',
    enlace_oficial = 'https://www.iso.org/standard/71951.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2020) — Catálogo ISO (227 CHF, verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-3-1';

UPDATE public.norma
SET titulo = 'Esquema de certificación de conformidad',
    edicion = '2018 + Amd 1:2025',
    tipo = 'evaluacion_certificacion',
    proposito = 'Define los requisitos para certificar una VSE; la enmienda Amd 1:2025 elimina la recertificación trienal obligatoria.',
    enlace_oficial = 'https://www.iso.org/standard/62732.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2025a) + Amd 1:2025 (https://www.iso.org/standard/91116.html) — Catálogo ISO (135 CHF + 18 CHF).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-3-2';

UPDATE public.norma
SET titulo = 'Especificaciones de perfiles genéricos de software',
    edicion = '2018',
    tipo = 'perfiles',
    enlace_oficial = 'https://www.iso.org/standard/67223.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2018) — Catálogo ISO (100 CHF, verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-4-1';

UPDATE public.norma
SET titulo = 'Guía de gestión e ingeniería: Perfil de Entrada',
    edicion = '2025',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/85420.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'ISO/IEC (2025) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-1-1';

UPDATE public.norma
SET titulo = 'Guía de gestión e ingeniería: Perfil Básico',
    edicion = '2025',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/82669.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'ISO/IEC (2025) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-1-2';

UPDATE public.norma
SET titulo = 'Guía de gestión e ingeniería: Perfil Intermedio',
    edicion = '2017',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/69603.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2017) — Catálogo ISO (204 CHF, verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-1-3';

UPDATE public.norma
SET titulo = 'Guía de gestión e ingeniería: Perfil Avanzado',
    edicion = '2018',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/72898.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2018) — Catálogo ISO (227 CHF, verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-1-4';

UPDATE public.norma
SET titulo = 'Guía de prestación de servicios',
    edicion = '2018',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/69049.html',
    tipo_acceso = 'de_pago',
    fuentes_consultadas = 'ISO/IEC (2018) — Catálogo ISO (159 CHF, verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-3';

UPDATE public.norma
SET titulo = 'Guía de desarrollo ágil de software',
    edicion = '2025',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/82668.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'ISO/IEC (2025b) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-4';

UPDATE public.norma
SET titulo = 'Guías de ingeniería de sistemas: Perfil de Entrada',
    edicion = '2015',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/66342.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'Laporte (2016) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-6-1';

UPDATE public.norma
SET titulo = 'Guías de ingeniería de sistemas: Perfil Básico',
    edicion = '2014',
    tipo = 'guias',
    enlace_oficial = 'https://www.iso.org/standard/63371.html',
    tipo_acceso = 'gratuito',
    fuentes_consultadas = 'Laporte (2016) — ISO Publicly Available Standards (verificado 2026-12-08).',
    updated_at = NOW()
WHERE codigo = 'ISO/IEC 29110-5-6-2';

COMMIT;
