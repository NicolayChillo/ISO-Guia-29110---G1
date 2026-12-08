-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-02 - Script SQL de tablas en Supabase + Auth + Bucket
-- ARCHIVO: 02_auth_y_rls.sql
-- DESCRIPCIÓN:
--   1. Sincroniza automáticamente auth.users (Supabase Auth) con public.usuario.
--   2. Configura Row Level Security (RLS) y políticas por rol (RNF-03, RF-15):
--      - administrador: control total sobre catálogo, usuarios y evaluaciones.
--      - evaluador: lectura de catálogo + creación/edición de evaluaciones,
--        respuestas y evidencias de sus organizaciones.
--      - consultor: acceso de solo lectura a catálogo, tablero y resultados.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. TRIGGER DE SINCRONIZACIÓN CON SUPABASE AUTH (auth.users -> public.usuario)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nombre TEXT;
  v_rol TEXT;
  v_rol_vse TEXT;
BEGIN
  v_nombre := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  v_rol := COALESCE(NEW.raw_user_meta_data->>'rol', 'evaluador');
  IF v_rol NOT IN ('administrador', 'evaluador', 'consultor') THEN
    v_rol := 'evaluador';
  END IF;

  v_rol_vse := NULLIF(TRIM(NEW.raw_user_meta_data->>'rol_vse_predeterminado'), '');
  IF v_rol_vse IS NOT NULL AND v_rol_vse NOT IN ('GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL') THEN
    v_rol_vse := NULL;
  END IF;

  INSERT INTO public.usuario (
    id,
    nombre,
    correo,
    rol,
    rol_vse_predeterminado,
    password_hash
  )
  VALUES (
    NEW.id,
    v_nombre,
    NEW.email,
    v_rol,
    v_rol_vse,
    'SUPABASE_AUTH_MANAGED'
  )
  ON CONFLICT (id) DO UPDATE
    SET nombre = EXCLUDED.nombre,
        correo = EXCLUDED.correo,
        updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 2. FUNCIONES AUXILIARES DE AUTORIZACIÓN (SECURITY DEFINER)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.obtener_rol_usuario_actual()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rol FROM public.usuario WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.es_administrador()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario
    WHERE id = auth.uid() AND rol = 'administrador' AND activo = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.puede_editar_evaluacion()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario
    WHERE id = auth.uid()
      AND rol IN ('administrador', 'evaluador')
      AND activo = TRUE
  );
$$;

-- -----------------------------------------------------------------------------
-- 3. ACTIVAR ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- -----------------------------------------------------------------------------
ALTER TABLE public.familia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.norma ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apartado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizacion_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respuesta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidencia ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 4. POLÍTICAS PARA EL CATÁLOGO (M1, M2, M3: lectura pública; M7: escritura admin)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "familia_lectura_publica" ON public.familia;
CREATE POLICY "familia_lectura_publica" ON public.familia
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "familia_escritura_admin" ON public.familia;
CREATE POLICY "familia_escritura_admin" ON public.familia
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "norma_lectura_publica" ON public.norma;
CREATE POLICY "norma_lectura_publica" ON public.norma
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "norma_escritura_admin" ON public.norma;
CREATE POLICY "norma_escritura_admin" ON public.norma
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "apartado_lectura_publica" ON public.apartado;
CREATE POLICY "apartado_lectura_publica" ON public.apartado
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "apartado_escritura_admin" ON public.apartado;
CREATE POLICY "apartado_escritura_admin" ON public.apartado
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "item_lectura_publica" ON public.item;
CREATE POLICY "item_lectura_publica" ON public.item
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "item_escritura_admin" ON public.item;
CREATE POLICY "item_escritura_admin" ON public.item
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

-- -----------------------------------------------------------------------------
-- 5. POLÍTICAS PARA USUARIOS Y ORGANIZACIONES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "usuario_lectura_propia_o_admin" ON public.usuario;
CREATE POLICY "usuario_lectura_propia_o_admin" ON public.usuario
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.es_administrador());

DROP POLICY IF EXISTS "usuario_gestion_admin" ON public.usuario;
CREATE POLICY "usuario_gestion_admin" ON public.usuario
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

DROP POLICY IF EXISTS "organizacion_lectura_autenticados" ON public.organizacion;
CREATE POLICY "organizacion_lectura_autenticados" ON public.organizacion
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "organizacion_escritura_evaluador_o_admin" ON public.organizacion;
CREATE POLICY "organizacion_escritura_evaluador_o_admin" ON public.organizacion
  FOR ALL TO authenticated
  USING (public.puede_editar_evaluacion())
  WITH CHECK (public.puede_editar_evaluacion());

DROP POLICY IF EXISTS "org_usuario_lectura_autenticados" ON public.organizacion_usuario;
CREATE POLICY "org_usuario_lectura_autenticados" ON public.organizacion_usuario
  FOR SELECT TO authenticated
  USING (usuario_id = auth.uid() OR public.es_administrador());

DROP POLICY IF EXISTS "org_usuario_gestion_admin" ON public.organizacion_usuario;
CREATE POLICY "org_usuario_gestion_admin" ON public.organizacion_usuario
  FOR ALL TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

-- -----------------------------------------------------------------------------
-- 6. POLÍTICAS PARA EVALUACIONES, RESPUESTAS Y EVIDENCIAS (M4, M5)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "evaluacion_lectura_autenticados" ON public.evaluacion;
CREATE POLICY "evaluacion_lectura_autenticados" ON public.evaluacion
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "evaluacion_escritura_evaluador_o_admin" ON public.evaluacion;
CREATE POLICY "evaluacion_escritura_evaluador_o_admin" ON public.evaluacion
  FOR ALL TO authenticated
  USING (public.puede_editar_evaluacion())
  WITH CHECK (public.puede_editar_evaluacion());

DROP POLICY IF EXISTS "respuesta_lectura_autenticados" ON public.respuesta;
CREATE POLICY "respuesta_lectura_autenticados" ON public.respuesta
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "respuesta_escritura_evaluador_o_admin" ON public.respuesta;
CREATE POLICY "respuesta_escritura_evaluador_o_admin" ON public.respuesta
  FOR ALL TO authenticated
  USING (public.puede_editar_evaluacion())
  WITH CHECK (public.puede_editar_evaluacion());

DROP POLICY IF EXISTS "evidencia_lectura_autenticados" ON public.evidencia;
CREATE POLICY "evidencia_lectura_autenticados" ON public.evidencia
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "evidencia_escritura_evaluador_o_admin" ON public.evidencia;
CREATE POLICY "evidencia_escritura_evaluador_o_admin" ON public.evidencia
  FOR ALL TO authenticated
  USING (public.puede_editar_evaluacion())
  WITH CHECK (public.puede_editar_evaluacion());
