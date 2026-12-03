import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'node:path';
import {
  cargarCatalogoVerificadoJson,
  mapearTipoAccesoTexto,
} from '../src/infrastructure/catalog/normasCatalogoVerificado';
import { CalculadoraCumplimiento } from '../src/domain/services/CalculadoraCumplimiento';
import { RolPlataforma, RolVse } from '../src/domain/models/types';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

interface CuentaSeed {
  correo: string;
  password: string;
  nombre: string;
  rol: RolPlataforma;
  rolVsePredeterminado: RolVse;
  rolesFinca: RolVse[];
  rolesTurno: RolVse[];
}

const CLAVE_DEMO = process.env.DEMO_USERS_PASSWORD ?? 'Espe2026!';

const CUENTAS_DEMO: CuentaSeed[] = [
  {
    correo: 'docente@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Ing. Diego Gamboa Mgtr. (Docente · Evaluador VSE)',
    rol: 'evaluador',
    rolVsePredeterminado: 'GP',
    rolesFinca: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
    rolesTurno: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
  },
  {
    correo: 'admin@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Nicolay Chillo (Admin · GP/AN)',
    rol: 'administrador',
    rolVsePredeterminado: 'GP',
    rolesFinca: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
    rolesTurno: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
  },
  {
    correo: 'evaluador@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Ariel Morillo (Evaluador · PR/ET)',
    rol: 'evaluador',
    rolVsePredeterminado: 'PR',
    rolesFinca: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET'],
    rolesTurno: ['AN', 'PR', 'ET'],
  },
  {
    correo: 'gp@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Nicolay Chillo (GP / AN · Gestión y Análisis)',
    rol: 'evaluador',
    rolVsePredeterminado: 'GP',
    rolesFinca: ['GP', 'AN'],
    rolesTurno: ['GP', 'AN'],
  },
  {
    correo: 'lt@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Justin Villarroel (LT / DIS · Líder Técnico y Diseño)',
    rol: 'evaluador',
    rolVsePredeterminado: 'LT',
    rolesFinca: ['LT', 'DIS'],
    rolesTurno: ['LT', 'DIS'],
  },
  {
    correo: 'pr@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Ariel Morillo (PR / ET · Programación y Pruebas)',
    rol: 'evaluador',
    rolVsePredeterminado: 'PR',
    rolesFinca: ['PR', 'ET'],
    rolesTurno: ['PR', 'ET'],
  },
  {
    correo: 'et@espe.edu.ec',
    password: CLAVE_DEMO,
    nombre: 'Kenny Gavilanez (ET / PR · Pruebas y QA)',
    rol: 'evaluador',
    rolVsePredeterminado: 'ET',
    rolesFinca: ['ET', 'PR'],
    rolesTurno: ['ET', 'PR'],
  },
  {
    correo: 'cliente@fincajirah.ec',
    password: CLAVE_DEMO,
    nombre: 'Cliente Finca JIRAH (Consultor · CL)',
    rol: 'consultor',
    rolVsePredeterminado: 'CL',
    rolesFinca: ['CL'],
    rolesTurno: [],
  },
];

async function main(): Promise<void> {
  const supabaseUrl = process.env.SUPABASE_URL ?? '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY ?? '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en backend/.env para aprovisionar cuentas.',
    );
  }

  console.log(`[ISO-13] Conectando a Supabase: ${supabaseUrl}`);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // =========================================================================
  // PASO 1: APROVISIONAR LAS 4 CUENTAS OFICIALES EN SUPABASE AUTH (auth.users)
  //         El trigger SECURITY DEFINER on_auth_user_created crea sus filas
  //         en public.usuario automáticamente.
  // =========================================================================
  const { data: listUsersData, error: listUsersErr } =
    await adminClient.auth.admin.listUsers({ page: 1, perPage: 200 });

  if (listUsersErr) {
    throw new Error(`Error al listar usuarios de Supabase Auth: ${listUsersErr.message}`);
  }

  const existentesPorCorreo = new Map(
    (listUsersData.users ?? [])
      .filter((u) => Boolean(u.email))
      .map((u) => [u.email!.toLowerCase(), u]),
  );

  const userIds = new Map<string, string>();

  for (const cuenta of CUENTAS_DEMO) {
    const existente = existentesPorCorreo.get(cuenta.correo.toLowerCase());
    let userId: string;

    if (existente) {
      const { error: updAuthErr } = await adminClient.auth.admin.updateUserById(
        existente.id,
        {
          password: cuenta.password,
          email_confirm: true,
          user_metadata: {
            nombre: cuenta.nombre,
            rol: cuenta.rol,
            rol_vse_predeterminado: cuenta.rolVsePredeterminado,
          },
        },
      );
      if (updAuthErr) {
        throw new Error(
          `No se pudo actualizar ${cuenta.correo} en Auth: ${updAuthErr.message}`,
        );
      }
      userId = existente.id;
      console.log(`[ISO-13] Usuario Auth actualizado: ${cuenta.correo} -> ${userId}`);
    } else {
      const { data: created, error: createAuthErr } =
        await adminClient.auth.admin.createUser({
          email: cuenta.correo,
          password: cuenta.password,
          email_confirm: true,
          user_metadata: {
            nombre: cuenta.nombre,
            rol: cuenta.rol,
            rol_vse_predeterminado: cuenta.rolVsePredeterminado,
          },
        });
      if (createAuthErr || !created.user) {
        throw new Error(
          `No se pudo crear ${cuenta.correo} en Auth: ${createAuthErr?.message}`,
        );
      }
      userId = created.user.id;
      console.log(`[ISO-13] Usuario Auth creado: ${cuenta.correo} -> ${userId}`);
    }

    userIds.set(cuenta.correo, userId);
  }

  // Verificar login real con SUPABASE_ANON_KEY para la cuenta del docente
  if (supabaseAnonKey) {
    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: loginDocente, error: loginErr } =
      await anonClient.auth.signInWithPassword({
        email: 'docente@espe.edu.ec',
        password: CLAVE_DEMO,
      });
    if (loginErr || !loginDocente.session) {
      throw new Error(
        `Fallo verificación de login para docente@espe.edu.ec: ${loginErr?.message}`,
      );
    }
    console.log(
      `[ISO-13] Login Auth verificado en vivo para docente@espe.edu.ec (JWT emitido correctamente).`,
    );
  }

  // =========================================================================
  // PASO 2: SINCRONIZAR ORGANIZACIONES, ROLES VSE Y EVALUACIÓN EN public.*
  // =========================================================================
  const { data: familias, error: famErr } = await adminClient
    .from('familia')
    .select('id, codigo, nombre');

  if (famErr) {
    if (famErr.code === '42501') {
      console.warn(
        '\n[AVISO IMPORTANTE] Las 4 cuentas (incluyendo docente@espe.edu.ec) YA fueron creadas y verificadas en Supabase Auth.',
      );
      console.warn(
        'Falta ejecutar en el SQL Editor de Supabase el archivo: supabase/sql/09_activar_permisos_y_demo_docente.sql',
      );
      console.warn(
        'Ese script habilita los GRANT del esquema public (resuelve 42501) y vincula las organizaciones y evaluación demo.\n',
      );
      return;
    }
    throw new Error(`Error en BD (${famErr.code}): ${famErr.message}`);
  }

  console.log(`[ISO-13] Familias detectadas en Supabase: ${familias?.length ?? 0}`);

  const catalogoJson = cargarCatalogoVerificadoJson();
  if (catalogoJson?.normas?.length) {
    let actualizadas = 0;
    for (const n of catalogoJson.normas) {
      const { error: normUpdErr } = await adminClient
        .from('norma')
        .update({
          edicion: n.edicion,
          enlace_oficial: n.enlace_oficial,
          tipo_acceso: mapearTipoAccesoTexto(n.tipo_acceso),
          fuentes_consultadas: `${n.fuente_citada} — Catálogo oficial ISO (verificado ${catalogoJson.fecha_verificacion_enlaces}).`,
        })
        .eq('codigo', n.codigo);
      if (!normUpdErr) actualizadas += 1;
    }
    console.log(`[ISO-13] Normas sincronizadas con enlaces verificados: ${actualizadas}`);
  }

  const orgFincaId = await asegurarOrganizacion(adminClient, {
    nombre: 'Finca JIRAH — Sistema Agrícola',
    numero_personas: 4,
    perfil_objetivo: 'Perfil Básico (ISO/IEC 29110-5-1-2)',
    descripcion:
      'Organización VSE de ejemplo evaluada con el Perfil Básico de ingeniería de software.',
  });

  const orgTurnoId = await asegurarOrganizacion(adminClient, {
    nombre: 'TurnoSalud — Clínica Sangolquí',
    numero_personas: 6,
    perfil_objetivo: 'Perfil Básico (ISO/IEC 29110-5-1-2)',
    descripcion:
      'VSE ecuatoriana de 6 integrantes para plataforma web de agendamiento clínico.',
  });

  for (const cuenta of CUENTAS_DEMO) {
    const userId = userIds.get(cuenta.correo);
    if (!userId) continue;

    await adminClient.from('usuario').upsert({
      id: userId,
      nombre: cuenta.nombre,
      correo: cuenta.correo,
      rol: cuenta.rol,
      rol_vse_predeterminado: cuenta.rolVsePredeterminado,
      password_hash: 'SUPABASE_AUTH_MANAGED',
      activo: true,
    });

    await adminClient.from('organizacion_usuario').delete().eq('usuario_id', userId);
    const filasAsig: Array<{
      organizacion_id: string;
      usuario_id: string;
      roles_vse: RolVse[];
    }> = [];

    if (cuenta.rolesFinca.length > 0) {
      filasAsig.push({
        organizacion_id: orgFincaId,
        usuario_id: userId,
        roles_vse: cuenta.rolesFinca,
      });
    }
    if (cuenta.rolesTurno.length > 0) {
      filasAsig.push({
        organizacion_id: orgTurnoId,
        usuario_id: userId,
        roles_vse: cuenta.rolesTurno,
      });
    }

    if (filasAsig.length > 0) {
      await adminClient.from('organizacion_usuario').insert(filasAsig);
    }
  }

  await asegurarEvaluacionDemoFinca(
    adminClient,
    orgFincaId,
    userIds.get('evaluador@espe.edu.ec') ?? userIds.get('docente@espe.edu.ec') ?? null,
  );

  console.log('[ISO-13] Aprovisionamiento completo (Auth + Tablas + Organizaciones + Demo).');
}

async function asegurarOrganizacion(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  datos: {
    nombre: string;
    numero_personas: number;
    perfil_objetivo: string;
    descripcion: string;
  },
): Promise<string> {
  const { data: existente, error: selErr } = await db
    .from('organizacion')
    .select('id')
    .eq('nombre', datos.nombre)
    .maybeSingle();

  if (selErr) {
    throw new Error(`Error consultando organización "${datos.nombre}": ${selErr.message}`);
  }
  if (existente?.id) {
    return existente.id as string;
  }

  const { data: creada, error: insErr } = await db
    .from('organizacion')
    .insert(datos)
    .select('id')
    .single();

  if (insErr || !creada?.id) {
    throw new Error(`Error creando organización "${datos.nombre}": ${insErr?.message}`);
  }
  return creada.id as string;
}

async function asegurarEvaluacionDemoFinca(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  orgFincaId: string,
  evaluadorId: string | null,
): Promise<void> {
  const { data: evalsExistentes } = await db
    .from('evaluacion')
    .select('id')
    .eq('organizacion_id', orgFincaId)
    .limit(1);

  if (Array.isArray(evalsExistentes) && evalsExistentes.length > 0) {
    console.log('[ISO-13] Finca JIRAH ya cuenta con evaluaciones registradas en Supabase.');
    return;
  }

  const { data: normaBasica } = await db
    .from('norma')
    .select('id, codigo')
    .ilike('codigo', '%29110-5-1-2%')
    .maybeSingle();

  if (!normaBasica?.id) return;

  const { data: apartados } = await db
    .from('apartado')
    .select('id, codigo, orden, item ( id, codigo, producto_esperado, rol_responsable, roles_vse, orden )')
    .eq('norma_id', normaBasica.id)
    .order('orden', { ascending: true });

  const items: Array<{
    id: string;
    codigo: string;
    producto_esperado: string | null;
    rol_responsable: string;
    roles_vse: RolVse[] | null;
  }> = [];

  for (const ap of apartados ?? []) {
    const ordenados = [...(ap.item ?? [])].sort((a, b) => a.orden - b.orden);
    items.push(...ordenados);
  }

  if (items.length === 0) return;

  const calc = new CalculadoraCumplimiento();
  const respuestasSeed = items.map((item, idx) => {
    let valor: 'C' | 'P' | 'NC' | 'NA' = 'C';
    if (idx === 6 || idx === 22) valor = 'NC';
    else if (idx === 10 || idx === 18 || idx === 31 || idx === 37) valor = 'P';
    else if (idx === items.length - 1) valor = 'NA';

    const rol = item.roles_vse?.[0] ?? 'GP';
    return {
      item_id: item.id,
      valor,
      estado_trabajo:
        valor === 'C' || valor === 'NA'
          ? 'aprobado'
          : valor === 'P'
            ? 'validacion_pendiente'
            : 'observado',
      observacion:
        valor === 'C'
          ? `Evidencia verificada conforme a ${item.producto_esperado ?? item.codigo}.`
          : valor === 'P'
            ? `Producto ${item.producto_esperado ?? item.codigo} elaborado; pendiente validación formal.`
            : valor === 'NC'
              ? `Brecha abierta: falta consolidar ${item.producto_esperado ?? item.codigo}.`
              : 'No aplica en el alcance actual del proyecto.',
      accion_mejora:
        valor === 'NC' || valor === 'P'
          ? `Completar y validar ${item.producto_esperado ?? item.codigo} con ${item.rol_responsable}.`
          : null,
      responsable:
        rol === 'GP' || rol === 'AN'
          ? 'Nicolay Chillo'
          : rol === 'LT' || rol === 'DIS'
            ? 'Justin Villarroel'
            : rol === 'PR'
              ? 'Ariel Morillo'
              : 'Kenny Gavilanez',
      rol_aportante: rol,
      validado_por_cliente: valor === 'C',
    };
  });

  const metricas = calc.calcular({
    totalItems: items.length,
    respuestas: respuestasSeed,
  });

  const { data: evalInsertada, error: evalErr } = await db
    .from('evaluacion')
    .insert({
      organizacion_id: orgFincaId,
      norma_id: normaBasica.id,
      evaluador_id: evaluadorId,
      porcentaje: metricas.porcentaje,
      estado: metricas.estado,
      estado_ciclo: 'cerrada',
      observacion_general:
        'Evaluación de demostración del Perfil Básico ISO/IEC 29110-5-1-2 para Finca JIRAH.',
    })
    .select('id')
    .single();

  if (evalErr || !evalInsertada?.id) return;

  const filasResp = respuestasSeed.map((r) => ({
    ...r,
    evaluacion_id: evalInsertada.id,
  }));

  await db.from('respuesta').insert(filasResp);
}

main().catch((err) => {
  console.error('[ISO-13] Falló el aprovisionamiento:', err instanceof Error ? err.message : err);
  process.exit(1);
});
