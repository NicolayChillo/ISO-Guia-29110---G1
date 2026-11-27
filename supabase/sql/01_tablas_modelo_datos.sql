-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-02 - Script SQL de tablas en Supabase + Auth + Bucket
-- ARCHIVO: 01_tablas_modelo_datos.sql
-- DESCRIPCIÓN:
--   Implementa las 9 entidades obligatorias de la Tabla 5 de la guía oficial:
--   (Familia, Norma, Apartado, Item, Organizacion, Evaluacion, Respuesta,
--    Evidencia, Usuario) + soporte extensible para los roles de trabajo del
--   Perfil Básico VSE (GP, LT, AN, DIS, PR, ET, CL) según explicación docente.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Función utilitaria para mantener actualizado el campo updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. TABLA: familia
-- Tabla 5: id, nombre (ISO/IEC 29110), descripción
-- Relación: Una familia tiene muchas normas (permite extensibilidad a ISO 9001,
--           ISO/IEC 25010, etc. sin modificar el código fuente - Sección 4.1).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.familia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(150) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 2. TABLA: norma (parte de la familia)
-- Tabla 5: id, código, título, edición, tipo, audiencia, introducción,
--          enlace oficial, tipo de acceso (+ campos de ficha M2 / RF-01..04).
-- Relación: Pertenece a una familia; tiene muchos apartados.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.norma (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  familia_id UUID NOT NULL REFERENCES public.familia(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  titulo VARCHAR(255) NOT NULL,
  edicion VARCHAR(50) NOT NULL,
  tipo VARCHAR(40) NOT NULL CHECK (
    tipo IN ('vision_general', 'perfiles', 'evaluacion_certificacion', 'guias')
  ),
  proposito TEXT,
  audiencia TEXT NOT NULL,
  introduccion TEXT NOT NULL,
  contenido_principal TEXT,
  perfiles_relacionados TEXT,
  normas_vinculadas TEXT,
  fuentes_consultadas TEXT,
  enlace_oficial TEXT NOT NULL,
  tipo_acceso VARCHAR(30) NOT NULL CHECK (
    tipo_acceso IN ('gratuito', 'catalogo_iso', 'de_pago', 'institucional', 'verificar')
  ),
  orden INT NOT NULL DEFAULT 1,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_norma_familia_codigo_edicion UNIQUE (familia_id, codigo, edicion)
);

-- =============================================================================
-- 3. TABLA: apartado
-- Tabla 5: id, código (p. ej., GP.1), nombre, orden (+ proceso GP/IS para RF-09)
-- Relación: Pertenece a una norma; tiene muchos ítems.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.apartado (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  norma_id UUID NOT NULL REFERENCES public.norma(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  proceso VARCHAR(50),
  nombre VARCHAR(255) NOT NULL,
  descripcion TEXT,
  orden INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_apartado_norma_codigo UNIQUE (norma_id, codigo)
);

-- =============================================================================
-- 4. TABLA: item (Ítem de verificación)
-- Tabla 5: id, código (p. ej., GP.1.1), enunciado, producto esperado,
--          rol responsable (+ arreglo roles_vse para filtrado por panel de rol).
-- Relación: Pertenece a un apartado.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apartado_id UUID NOT NULL REFERENCES public.apartado(id) ON DELETE CASCADE,
  codigo VARCHAR(50) NOT NULL,
  enunciado TEXT NOT NULL,
  producto_esperado TEXT,
  rol_responsable VARCHAR(100) NOT NULL,
  roles_vse TEXT[] NOT NULL DEFAULT '{}',
  orden INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_item_apartado_codigo UNIQUE (apartado_id, codigo),
  CONSTRAINT chk_item_roles_vse CHECK (
    roles_vse <@ ARRAY['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL']::TEXT[]
  )
);

-- =============================================================================
-- 5. TABLA: organizacion (Organización o proyecto a evaluar)
-- Tabla 5: id, nombre, número de personas, perfil objetivo
-- Relación: Tiene muchas evaluaciones.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.organizacion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(200) NOT NULL,
  numero_personas INT NOT NULL CHECK (numero_personas > 0),
  perfil_objetivo VARCHAR(100) NOT NULL,
  descripcion TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 6. TABLA: usuario
-- Tabla 5: id, nombre, correo, rol, contraseña cifrada
-- Integración: Vinculado 1:1 con auth.users de Supabase Auth (donde reside el
--              hash bcrypt en auth.users.encrypted_password; password_hash se
--              conserva por trazabilidad explícita con la Tabla 5).
-- Roles plataforma (M7 / RF-15): administrador, evaluador, consultor.
-- Roles de trabajo VSE (Tabla 7): GP, LT, AN, DIS, PR, ET, CL.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.usuario (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre VARCHAR(150) NOT NULL,
  correo VARCHAR(255) NOT NULL UNIQUE,
  rol VARCHAR(30) NOT NULL DEFAULT 'evaluador' CHECK (
    rol IN ('administrador', 'evaluador', 'consultor')
  ),
  rol_vse_predeterminado VARCHAR(10) CHECK (
    rol_vse_predeterminado IS NULL
    OR rol_vse_predeterminado IN ('GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL')
  ),
  password_hash TEXT NOT NULL DEFAULT 'SUPABASE_AUTH_MANAGED',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 7. TABLA DE APOYO: organizacion_usuario
-- Permite asignar usuarios a una organización/proyecto con uno o varios roles
-- del Perfil Básico ISO/IEC 29110 (GP, LT, AN, DIS, PR, ET, CL).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.organizacion_usuario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizacion_id UUID NOT NULL REFERENCES public.organizacion(id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  roles_vse TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_organizacion_usuario UNIQUE (organizacion_id, usuario_id),
  CONSTRAINT chk_org_usuario_roles_vse CHECK (
    roles_vse <@ ARRAY['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL']::TEXT[]
  )
);

-- =============================================================================
-- 8. TABLA: evaluacion
-- Tabla 5: id, fecha, evaluador, norma, porcentaje, estado (+ organizacion_id
--          y estado_ciclo borrador/cerrada para historial RF-14).
-- Relación: Une una organización con una norma.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.evaluacion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizacion_id UUID NOT NULL REFERENCES public.organizacion(id) ON DELETE CASCADE,
  norma_id UUID NOT NULL REFERENCES public.norma(id) ON DELETE RESTRICT,
  evaluador_id UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  porcentaje NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (porcentaje >= 0 AND porcentaje <= 100),
  estado VARCHAR(30) NOT NULL DEFAULT 'No iniciado' CHECK (
    estado IN (
      'No iniciado',
      'En inicio',
      'En progreso',
      'Casi conforme',
      'Conforme',
      'No evaluable'
    )
  ),
  estado_ciclo VARCHAR(20) NOT NULL DEFAULT 'borrador' CHECK (
    estado_ciclo IN ('borrador', 'cerrada')
  ),
  observacion_general TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 9. TABLA: respuesta
-- Tabla 5: id, ítem, valor (C, P, NC, NA), observación, responsable, fecha
--          (+ accion_mejora para brechas RF-12 y estado_trabajo/validación por
--           roles VSE según flujo colaborativo docente).
-- Relación: Pertenece a una evaluación; puede tener evidencias.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.respuesta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluacion_id UUID NOT NULL REFERENCES public.evaluacion(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.item(id) ON DELETE RESTRICT,
  valor VARCHAR(5) CHECK (
    valor IS NULL OR valor IN ('C', 'P', 'NC', 'NA')
  ),
  estado_trabajo VARCHAR(30) NOT NULL DEFAULT 'pendiente' CHECK (
    estado_trabajo IN (
      'pendiente',
      'en_revision',
      'validacion_pendiente',
      'observado',
      'aprobado'
    )
  ),
  observacion TEXT,
  accion_mejora TEXT,
  responsable VARCHAR(150),
  rol_aportante VARCHAR(10) CHECK (
    rol_aportante IS NULL
    OR rol_aportante IN ('GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL')
  ),
  validado_por_cliente BOOLEAN NOT NULL DEFAULT FALSE,
  validado_por_id UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  fecha_validacion TIMESTAMPTZ,
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_respuesta_evaluacion_item UNIQUE (evaluacion_id, item_id)
);

-- =============================================================================
-- 10. TABLA: evidencia
-- Tabla 5: id, tipo (archivo o enlace), ruta, descripción
--          (+ metadatos de versionado y autoría por rol VSE para Storage).
-- Relación: Pertenece a una respuesta.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.evidencia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  respuesta_id UUID NOT NULL REFERENCES public.respuesta(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('archivo', 'enlace')),
  ruta TEXT NOT NULL,
  descripcion TEXT,
  version VARCHAR(30) NOT NULL DEFAULT 'v1.0',
  nombre_archivo VARCHAR(255),
  mime_type VARCHAR(100),
  tamano_bytes BIGINT CHECK (tamano_bytes IS NULL OR tamano_bytes >= 0),
  subido_por_id UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  rol_autor VARCHAR(10) CHECK (
    rol_autor IS NULL
    OR rol_autor IN ('GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ÍNDICES DE RENDIMIENTO (RNF-04: carga < 2 segundos)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_norma_familia_id ON public.norma(familia_id);
CREATE INDEX IF NOT EXISTS idx_norma_tipo ON public.norma(tipo);
CREATE INDEX IF NOT EXISTS idx_apartado_norma_id ON public.apartado(norma_id);
CREATE INDEX IF NOT EXISTS idx_item_apartado_id ON public.item(apartado_id);
CREATE INDEX IF NOT EXISTS idx_org_usuario_org_id ON public.organizacion_usuario(organizacion_id);
CREATE INDEX IF NOT EXISTS idx_org_usuario_user_id ON public.organizacion_usuario(usuario_id);
CREATE INDEX IF NOT EXISTS idx_evaluacion_org_id ON public.evaluacion(organizacion_id);
CREATE INDEX IF NOT EXISTS idx_evaluacion_norma_id ON public.evaluacion(norma_id);
CREATE INDEX IF NOT EXISTS idx_respuesta_evaluacion_id ON public.respuesta(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_respuesta_item_id ON public.respuesta(item_id);
CREATE INDEX IF NOT EXISTS idx_evidencia_respuesta_id ON public.evidencia(respuesta_id);

-- =============================================================================
-- TRIGGERS DE ACTUALIZACIÓN AUTOMÁTICA DE updated_at
-- =============================================================================
DROP TRIGGER IF EXISTS trg_familia_updated_at ON public.familia;
CREATE TRIGGER trg_familia_updated_at
  BEFORE UPDATE ON public.familia
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_norma_updated_at ON public.norma;
CREATE TRIGGER trg_norma_updated_at
  BEFORE UPDATE ON public.norma
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_apartado_updated_at ON public.apartado;
CREATE TRIGGER trg_apartado_updated_at
  BEFORE UPDATE ON public.apartado
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_item_updated_at ON public.item;
CREATE TRIGGER trg_item_updated_at
  BEFORE UPDATE ON public.item
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_organizacion_updated_at ON public.organizacion;
CREATE TRIGGER trg_organizacion_updated_at
  BEFORE UPDATE ON public.organizacion
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_usuario_updated_at ON public.usuario;
CREATE TRIGGER trg_usuario_updated_at
  BEFORE UPDATE ON public.usuario
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evaluacion_updated_at ON public.evaluacion;
CREATE TRIGGER trg_evaluacion_updated_at
  BEFORE UPDATE ON public.evaluacion
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_respuesta_updated_at ON public.respuesta;
CREATE TRIGGER trg_respuesta_updated_at
  BEFORE UPDATE ON public.respuesta
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
