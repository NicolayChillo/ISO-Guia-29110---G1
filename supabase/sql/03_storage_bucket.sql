-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-02 - Script SQL de tablas en Supabase + Auth + Bucket
-- ARCHIVO: 03_storage_bucket.sql
-- DESCRIPCIÓN:
--   Activa y configura el bucket 'evidencias' en Supabase Storage para adjuntar
--   archivos de respaldo a los ítems de verificación (RF-08 / Tabla 5 Evidencia),
--   junto con sus políticas de control de acceso por rol.
-- =============================================================================

-- 1. Crear o actualizar el bucket privado 'evidencias' (límite 10 MB por archivo)
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'evidencias',
  'evidencias',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'text/plain',
    'text/markdown',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Políticas de acceso sobre storage.objects para el bucket 'evidencias'

-- Lectura: cualquier usuario autenticado (administrador, evaluador, consultor)
-- puede consultar o descargar evidencias mediante URL firmada.
DROP POLICY IF EXISTS "evidencias_storage_lectura_autenticados" ON storage.objects;
CREATE POLICY "evidencias_storage_lectura_autenticados" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'evidencias');

-- Subida: solo administradores y evaluadores pueden cargar archivos de evidencia.
DROP POLICY IF EXISTS "evidencias_storage_subida_evaluador_admin" ON storage.objects;
CREATE POLICY "evidencias_storage_subida_evaluador_admin" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'evidencias'
    AND public.puede_editar_evaluacion()
  );

-- Actualización: propietario del archivo o administrador.
DROP POLICY IF EXISTS "evidencias_storage_actualizacion" ON storage.objects;
CREATE POLICY "evidencias_storage_actualizacion" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'evidencias'
    AND (owner = auth.uid() OR public.es_administrador())
  )
  WITH CHECK (
    bucket_id = 'evidencias'
    AND (owner = auth.uid() OR public.es_administrador())
  );

-- Eliminación: propietario del archivo o administrador.
DROP POLICY IF EXISTS "evidencias_storage_eliminacion" ON storage.objects;
CREATE POLICY "evidencias_storage_eliminacion" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'evidencias'
    AND (owner = auth.uid() OR public.es_administrador())
  );
