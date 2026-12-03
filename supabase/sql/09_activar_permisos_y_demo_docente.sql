-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-13 - Despliegue, Permisos de Esquema y Credenciales de Prueba
-- ARCHIVO: 09_activar_permisos_y_demo_docente.sql
-- DESCRIPCIÓN:
--   Script consolidado de un solo paso para ejecutar en el SQL Editor de Supabase:
--   1. Concede permisos GRANT sobre public.* a anon, authenticated y service_role
--      (resuelve definitivamente el error 42501 permission denied en la API y M7).
--   2. Sincroniza ediciones vigentes y enlaces verificados (2026-12-08) en norma.
--   3. Crea las organizaciones de demostración (Finca JIRAH y TurnoSalud) y
--      asigna los roles VSE a las 4 cuentas creadas en Supabase Auth
--      (docente@espe.edu.ec, admin@espe.edu.ec, evaluador@espe.edu.ec y
--       cliente@fincajirah.ec).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PERMISOS DE ESQUEMA Y TABLAS (anon, authenticated y service_role)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.familia, public.norma, public.apartado, public.item
  TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.familia, public.norma, public.apartado, public.item,
     public.organizacion, public.organizacion_usuario,
     public.evaluacion, public.respuesta, public.evidencia, public.usuario
  TO authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;

-- -----------------------------------------------------------------------------
-- 2. SINCRONIZAR ENLACES OFICIALES VERIFICADOS Y EDICIONES VIGENTES (TABLA 6)
-- -----------------------------------------------------------------------------
UPDATE public.norma SET titulo = 'Visión general (Overview)', edicion = '2024', tipo = 'vision_general', enlace_oficial = 'https://www.iso.org/standard/85337.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-1-1';
UPDATE public.norma SET titulo = 'Vocabulario', edicion = '2024', tipo = 'vision_general', enlace_oficial = 'https://www.iso.org/standard/85338.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-1-2';
UPDATE public.norma SET titulo = 'Marco y taxonomía de perfiles', edicion = '2015 + Amd 1:2022', tipo = 'perfiles', enlace_oficial = 'https://www.iso.org/standard/62712.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-2-1';
UPDATE public.norma SET titulo = 'Guía de evaluación de procesos', edicion = '2020', tipo = 'evaluacion_certificacion', enlace_oficial = 'https://www.iso.org/standard/71951.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-3-1';
UPDATE public.norma SET titulo = 'Esquema de certificación de conformidad', edicion = '2018 + Amd 1:2025', tipo = 'evaluacion_certificacion', enlace_oficial = 'https://www.iso.org/standard/62732.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-3-2';
UPDATE public.norma SET titulo = 'Especificaciones de perfiles genéricos de software', edicion = '2018', tipo = 'perfiles', enlace_oficial = 'https://www.iso.org/standard/67223.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-4-1';
UPDATE public.norma SET titulo = 'Guía de gestión e ingeniería: Perfil de Entrada', edicion = '2025', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/85420.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-1-1';
UPDATE public.norma SET titulo = 'Guía de gestión e ingeniería: Perfil Básico', edicion = '2025', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/82669.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-1-2';
UPDATE public.norma SET titulo = 'Guía de gestión e ingeniería: Perfil Intermedio', edicion = '2017', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/69603.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-1-3';
UPDATE public.norma SET titulo = 'Guía de gestión e ingeniería: Perfil Avanzado', edicion = '2018', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/72898.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-1-4';
UPDATE public.norma SET titulo = 'Guía de prestación de servicios', edicion = '2018', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/69049.html', tipo_acceso = 'de_pago', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-3';
UPDATE public.norma SET titulo = 'Guía de desarrollo ágil de software', edicion = '2025', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/82668.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-4';
UPDATE public.norma SET titulo = 'Guías de ingeniería de sistemas: Perfil de Entrada', edicion = '2015', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/66342.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-6-1';
UPDATE public.norma SET titulo = 'Guías de ingeniería de sistemas: Perfil Básico', edicion = '2014', tipo = 'guias', enlace_oficial = 'https://www.iso.org/standard/63371.html', tipo_acceso = 'gratuito', updated_at = NOW() WHERE codigo = 'ISO/IEC 29110-5-6-2';

-- -----------------------------------------------------------------------------
-- 3. ORGANIZACIONES DEMO Y VINCULACIÓN DE CUENTAS DE PRUEBA + DOCENTE
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_finca_id UUID;
  v_turno_id UUID;
  u RECORD;
BEGIN
  SELECT id INTO v_finca_id FROM public.organizacion WHERE nombre = 'Finca JIRAH — Sistema Agrícola' LIMIT 1;
  IF v_finca_id IS NULL THEN
    INSERT INTO public.organizacion (nombre, numero_personas, perfil_objetivo, descripcion)
    VALUES (
      'Finca JIRAH — Sistema Agrícola',
      4,
      'Perfil Básico (ISO/IEC 29110-5-1-2)',
      'Organización VSE de ejemplo evaluada con el Perfil Básico de ingeniería de software.'
    )
    RETURNING id INTO v_finca_id;
  END IF;

  SELECT id INTO v_turno_id FROM public.organizacion WHERE nombre = 'TurnoSalud — Clínica Sangolquí' LIMIT 1;
  IF v_turno_id IS NULL THEN
    INSERT INTO public.organizacion (nombre, numero_personas, perfil_objetivo, descripcion)
    VALUES (
      'TurnoSalud — Clínica Sangolquí',
      6,
      'Perfil Básico (ISO/IEC 29110-5-1-2)',
      'VSE ecuatoriana de 6 integrantes para plataforma web de agendamiento clínico.'
    )
    RETURNING id INTO v_turno_id;
  END IF;

  -- Sincronizar usuarios existentes en auth.users hacia public.usuario y asignar roles VSE
  FOR u IN
    SELECT id, email, raw_user_meta_data
    FROM auth.users
    WHERE LOWER(email) IN (
      'docente@espe.edu.ec',
      'admin@espe.edu.ec',
      'evaluador@espe.edu.ec',
      'gp@espe.edu.ec',
      'lt@espe.edu.ec',
      'pr@espe.edu.ec',
      'et@espe.edu.ec',
      'cliente@fincajirah.ec'
    )
  LOOP
    INSERT INTO public.usuario (id, nombre, correo, rol, rol_vse_predeterminado, password_hash, activo)
    VALUES (
      u.id,
      COALESCE(NULLIF(u.raw_user_meta_data->>'nombre', ''), SPLIT_PART(u.email, '@', 1)),
      LOWER(u.email),
      CASE
        WHEN LOWER(u.email) = 'admin@espe.edu.ec' THEN 'administrador'
        WHEN LOWER(u.email) = 'cliente@fincajirah.ec' THEN 'consultor'
        ELSE 'evaluador'
      END,
      CASE
        WHEN LOWER(u.email) IN ('evaluador@espe.edu.ec', 'pr@espe.edu.ec') THEN 'PR'
        WHEN LOWER(u.email) = 'lt@espe.edu.ec' THEN 'LT'
        WHEN LOWER(u.email) = 'et@espe.edu.ec' THEN 'ET'
        WHEN LOWER(u.email) = 'cliente@fincajirah.ec' THEN 'CL'
        ELSE 'GP'
      END,
      'SUPABASE_AUTH_MANAGED',
      TRUE
    )
    ON CONFLICT (id) DO UPDATE
      SET rol = EXCLUDED.rol,
          nombre = EXCLUDED.nombre,
          rol_vse_predeterminado = EXCLUDED.rol_vse_predeterminado,
          activo = TRUE,
          updated_at = NOW();

    IF LOWER(u.email) IN ('docente@espe.edu.ec', 'admin@espe.edu.ec') THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['GP','LT','AN','DIS','PR','ET','CL']),
        (v_turno_id, u.id, ARRAY['GP','LT','AN','DIS','PR','ET','CL'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'evaluador@espe.edu.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['GP','LT','AN','DIS','PR','ET']),
        (v_turno_id, u.id, ARRAY['AN','PR','ET'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'gp@espe.edu.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['GP','AN']),
        (v_turno_id, u.id, ARRAY['GP','AN'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'lt@espe.edu.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['LT','DIS']),
        (v_turno_id, u.id, ARRAY['LT','DIS'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'pr@espe.edu.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['PR','ET']),
        (v_turno_id, u.id, ARRAY['PR','ET'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'et@espe.edu.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES
        (v_finca_id, u.id, ARRAY['ET','PR']),
        (v_turno_id, u.id, ARRAY['ET','PR'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    ELSIF LOWER(u.email) = 'cliente@fincajirah.ec' THEN
      INSERT INTO public.organizacion_usuario (organizacion_id, usuario_id, roles_vse)
      VALUES (v_finca_id, u.id, ARRAY['CL'])
      ON CONFLICT (organizacion_id, usuario_id) DO UPDATE SET roles_vse = EXCLUDED.roles_vse;
    END IF;
  END LOOP;

  -- Crear evaluación demostrativa inicial para Finca JIRAH en 29110-5-1-2 si aún no existe
  IF NOT EXISTS (SELECT 1 FROM public.evaluacion WHERE organizacion_id = v_finca_id) THEN
    DECLARE
      v_norma_basica_id UUID;
      v_eval_id UUID;
      v_evaluador_id UUID;
      v_total INT;
      v_cumple INT;
      v_parcial INT;
      v_na INT;
      v_pct NUMERIC(5,2);
    BEGIN
      SELECT id INTO v_norma_basica_id FROM public.norma WHERE codigo = 'ISO/IEC 29110-5-1-2' LIMIT 1;
      SELECT id INTO v_evaluador_id FROM public.usuario WHERE correo IN ('docente@espe.edu.ec', 'evaluador@espe.edu.ec') LIMIT 1;

      IF v_norma_basica_id IS NOT NULL THEN
        INSERT INTO public.evaluacion (organizacion_id, norma_id, evaluador_id, porcentaje, estado, estado_ciclo, observacion_general)
        VALUES (
          v_finca_id,
          v_norma_basica_id,
          v_evaluador_id,
          84.62,
          'Casi conforme',
          'cerrada',
          'Evaluación demostrativa del Perfil Básico ISO/IEC 29110-5-1-2 para Finca JIRAH.'
        )
        RETURNING id INTO v_eval_id;

        INSERT INTO public.respuesta (
          evaluacion_id, item_id, valor, estado_trabajo, observacion, accion_mejora, responsable, rol_aportante, validado_por_cliente
        )
        SELECT
          v_eval_id,
          it.id,
          CASE
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) IN (7, 23) THEN 'NC'
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) IN (11, 19, 32, 38) THEN 'P'
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) = 40 THEN 'NA'
            ELSE 'C'
          END,
          CASE
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) IN (7, 23) THEN 'observado'
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) IN (11, 19, 32, 38) THEN 'validacion_pendiente'
            ELSE 'aprobado'
          END,
          'Registro de verificación del Perfil Básico en Finca JIRAH.',
          CASE
            WHEN ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) IN (7, 23, 11, 19, 32, 38)
              THEN 'Consolidar y aprobar formalmente ' || COALESCE(it.producto_esperado, it.codigo) || ' con ' || it.rol_responsable || '.'
            ELSE NULL
          END,
          'Equipo Finca JIRAH',
          COALESCE(it.roles_vse[1], 'GP'),
          (ROW_NUMBER() OVER (ORDER BY ap.orden, it.orden) NOT IN (7, 23, 11, 19, 32, 38))
        FROM public.item it
        JOIN public.apartado ap ON ap.id = it.apartado_id
        WHERE ap.norma_id = v_norma_basica_id;

        SELECT
          COUNT(*),
          COUNT(*) FILTER (WHERE valor = 'C'),
          COUNT(*) FILTER (WHERE valor = 'P'),
          COUNT(*) FILTER (WHERE valor = 'NA')
        INTO v_total, v_cumple, v_parcial, v_na
        FROM public.respuesta
        WHERE evaluacion_id = v_eval_id;

        IF (v_total - v_na) > 0 THEN
          v_pct := ROUND(((v_cumple + 0.5 * v_parcial)::NUMERIC / (v_total - v_na)::NUMERIC) * 100, 2);
          UPDATE public.evaluacion
          SET porcentaje = v_pct,
              estado = CASE
                WHEN v_cumple = (v_total - v_na) THEN 'Conforme'
                WHEN v_pct >= 80 THEN 'Casi conforme'
                WHEN v_pct >= 40 THEN 'En progreso'
                ELSE 'En inicio'
              END
          WHERE id = v_eval_id;
        END IF;
      END IF;
    END;
  END IF;
END;
$$;

COMMIT;
