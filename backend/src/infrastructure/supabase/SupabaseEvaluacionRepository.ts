import { ExternalServiceError } from '../../domain/errors/DomainError';
import {
  EnunciadoTrabajoCliente,
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  EstadoTrabajo,
  EvaluacionConDetalles,
  EvidenciaDetalle,
  EvidenciaRegistroEntrada,
  OrganizacionResumen,
  RolVse,
  UsuarioPerfil,
  ValorRespuesta,
} from '../../domain/models/types';
import {
  ActualizarEvaluacionPersistencia,
  CrearEvaluacionPersistencia,
  CrearOrganizacionPersistencia,
  IEvaluacionRepository,
} from '../../domain/ports/repositories';
import { esAdministradorPlataforma } from '../../domain/services/AccesoOrganizacion';
import { AppEnvConfig } from './env';
import { createSupabaseDataClient } from './supabaseClient';

interface FilaOrganizacionDb {
  id: string;
  nombre: string;
  numero_personas: number;
  perfil_objetivo: string;
  descripcion: string | null;
}

interface FilaEvidenciaDb {
  id: string;
  respuesta_id: string;
  tipo: 'archivo' | 'enlace';
  ruta: string;
  descripcion: string | null;
  version: string;
  nombre_archivo: string | null;
  rol_autor: RolVse | null;
  created_at: string;
}

interface FilaEvaluacionDb {
  id: string;
  organizacion_id: string;
  norma_id: string;
  evaluador_id: string | null;
  fecha: string;
  porcentaje: number | string;
  estado: EstadoAplicacion;
  estado_ciclo: EstadoCicloEvaluacion;
  observacion_general: string | null;
  norma:
    | { codigo: string; titulo: string; edicion: string }
    | Array<{ codigo: string; titulo: string; edicion: string }>
    | null;
  respuesta: Array<{
    id: string;
    item_id: string;
    valor: ValorRespuesta | null;
    estado_trabajo: EstadoTrabajo;
    observacion: string | null;
    accion_mejora: string | null;
    responsable: string | null;
    rol_aportante: RolVse | null;
    validado_por_cliente: boolean;
    fecha: string;
    evidencia?: FilaEvidenciaDb[] | null;
  }> | null;
}

const SELECT_EVALUACION_COMPLETA = `
  id,
  organizacion_id,
  norma_id,
  evaluador_id,
  fecha,
  porcentaje,
  estado,
  estado_ciclo,
  observacion_general,
  norma:norma_id ( codigo, titulo, edicion ),
  respuesta (
    id,
    item_id,
    valor,
    estado_trabajo,
    observacion,
    accion_mejora,
    responsable,
    rol_aportante,
    validado_por_cliente,
    fecha,
    evidencia (
      id,
      respuesta_id,
      tipo,
      ruta,
      descripcion,
      version,
      nombre_archivo,
      rol_autor,
      created_at
    )
  )
`;

const SOW_TAG_START = '\n<!--ISO_SOW_JSON-->';
const SOW_TAG_END = '<!--/ISO_SOW_JSON-->';

function deserializarDescripcionYEnunciado(raw: string | null): {
  descripcion: string | null;
  enunciadoTrabajo: EnunciadoTrabajoCliente | null;
} {
  if (!raw) return { descripcion: null, enunciadoTrabajo: null };
  const idx = raw.indexOf(SOW_TAG_START);
  if (idx < 0) return { descripcion: raw, enunciadoTrabajo: null };

  const baseDesc = raw.slice(0, idx).trim();
  const afterStart = raw.slice(idx + SOW_TAG_START.length);
  const endIdx = afterStart.indexOf(SOW_TAG_END);
  const jsonPart = (endIdx >= 0 ? afterStart.slice(0, endIdx) : afterStart).trim();

  try {
    const parsed = JSON.parse(jsonPart) as EnunciadoTrabajoCliente;
    return {
      descripcion: baseDesc || null,
      enunciadoTrabajo: parsed,
    };
  } catch {
    return { descripcion: baseDesc || null, enunciadoTrabajo: null };
  }
}

function serializarDescripcionConEnunciado(
  descripcionBase: string | null | undefined,
  enunciado: EnunciadoTrabajoCliente,
): string {
  const limpia = (descripcionBase ?? '').trim();
  return `${limpia}${SOW_TAG_START}${JSON.stringify(enunciado)}${SOW_TAG_END}`;
}

export class SupabaseEvaluacionRepository implements IEvaluacionRepository {
  constructor(private readonly config: AppEnvConfig) {}

  public async listarOrganizaciones(
    usuario: UsuarioPerfil,
  ): Promise<OrganizacionResumen[]> {
    const db = createSupabaseDataClient(this.config);
    let query = db
      .from('organizacion')
      .select('id, nombre, numero_personas, perfil_objetivo, descripcion')
      .order('created_at', { ascending: false });

    if (!esAdministradorPlataforma(usuario)) {
      const ids = usuario.organizaciones.map((o) => o.organizacionId);
      if (ids.length === 0) return [];
      query = query.in('id', ids);
    }

    const { data, error } = await query.returns<FilaOrganizacionDb[]>();
    if (error) {
      throw new ExternalServiceError(
        `Error al listar organizaciones en Supabase: ${error.message}`,
      );
    }

    return (data ?? []).map((o) => {
      const { descripcion, enunciadoTrabajo } = deserializarDescripcionYEnunciado(
        o.descripcion,
      );
      return {
        id: o.id,
        nombre: o.nombre,
        numeroPersonas: o.numero_personas,
        perfilObjetivo: o.perfil_objetivo,
        descripcion,
        enunciadoTrabajo,
      };
    });
  }

  public async crearOrganizacion(
    datos: CrearOrganizacionPersistencia,
  ): Promise<OrganizacionResumen> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('organizacion')
      .insert({
        nombre: datos.nombre,
        numero_personas: datos.numeroPersonas,
        perfil_objetivo: datos.perfilObjetivo,
        descripcion: datos.descripcion ?? null,
      })
      .select('id, nombre, numero_personas, perfil_objetivo, descripcion')
      .single<FilaOrganizacionDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `Error al registrar la organización en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    const roles = datos.rolesCreador?.length
      ? datos.rolesCreador
      : (['GP', 'LT', 'AN', 'DIS', 'PR', 'ET'] as RolVse[]);

    await db.from('organizacion_usuario').upsert(
      {
        organizacion_id: data.id,
        usuario_id: datos.creadorUsuarioId,
        roles_vse: roles,
      },
      { onConflict: 'organizacion_id,usuario_id' },
    );

    const { descripcion, enunciadoTrabajo } = deserializarDescripcionYEnunciado(
      data.descripcion,
    );

    return {
      id: data.id,
      nombre: data.nombre,
      numeroPersonas: data.numero_personas,
      perfilObjetivo: data.perfil_objetivo,
      descripcion,
      enunciadoTrabajo,
    };
  }

  public async obtenerOrganizacionPorId(
    organizacionId: string,
  ): Promise<OrganizacionResumen | null> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('organizacion')
      .select('id, nombre, numero_personas, perfil_objetivo, descripcion')
      .eq('id', organizacionId)
      .maybeSingle<FilaOrganizacionDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al consultar la organización en Supabase: ${error.message}`,
      );
    }

    if (!data) return null;

    const { descripcion, enunciadoTrabajo } = deserializarDescripcionYEnunciado(
      data.descripcion,
    );

    return {
      id: data.id,
      nombre: data.nombre,
      numeroPersonas: data.numero_personas,
      perfilObjetivo: data.perfil_objetivo,
      descripcion,
      enunciadoTrabajo,
    };
  }

  public async guardarEnunciadoTrabajo(
    organizacionId: string,
    enunciado: EnunciadoTrabajoCliente,
  ): Promise<OrganizacionResumen> {
    const actual = await this.obtenerOrganizacionPorId(organizacionId);
    if (!actual) {
      throw new ExternalServiceError(
        `No existe la organización con id "${organizacionId}".`,
      );
    }

    const db = createSupabaseDataClient(this.config);
    const nuevaDescripcion = serializarDescripcionConEnunciado(
      actual.descripcion,
      enunciado,
    );

    const { data, error } = await db
      .from('organizacion')
      .update({ descripcion: nuevaDescripcion })
      .eq('id', organizacionId)
      .select('id, nombre, numero_personas, perfil_objetivo, descripcion')
      .single<FilaOrganizacionDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `No se pudo guardar el Enunciado del Trabajo en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    const parsed = deserializarDescripcionYEnunciado(data.descripcion);
    return {
      id: data.id,
      nombre: data.nombre,
      numeroPersonas: data.numero_personas,
      perfilObjetivo: data.perfil_objetivo,
      descripcion: parsed.descripcion,
      enunciadoTrabajo: parsed.enunciadoTrabajo,
    };
  }

  public async crearEvaluacion(
    datos: CrearEvaluacionPersistencia,
  ): Promise<EvaluacionConDetalles> {
    const db = createSupabaseDataClient(this.config);

    const { data: evaluacionInsertada, error: evalError } = await db
      .from('evaluacion')
      .insert({
        organizacion_id: datos.organizacionId,
        norma_id: datos.normaId,
        evaluador_id: datos.evaluadorId,
        porcentaje: datos.porcentaje,
        estado: datos.estado,
        estado_ciclo: datos.estadoCiclo,
        observacion_general: datos.observacionGeneral ?? null,
      })
      .select('id')
      .single<{ id: string }>();

    if (evalError || !evaluacionInsertada) {
      throw new ExternalServiceError(
        `Error al registrar la evaluación en Supabase: ${evalError?.message ?? 'sin respuesta'}`,
      );
    }

    if (datos.respuestas.length > 0) {
      const filasRespuestas = datos.respuestas.map((r) => ({
        evaluacion_id: evaluacionInsertada.id,
        item_id: r.itemId,
        valor: r.valor,
        estado_trabajo:
          r.estadoTrabajo ?? (r.valor === 'C' ? 'aprobado' : 'en_revision'),
        observacion: r.observacion ?? null,
        accion_mejora: r.accionMejora ?? null,
        responsable: r.responsable ?? null,
        rol_aportante: r.rolAportante ?? null,
      }));

      const { data: respInsertadas, error: respError } = await db
        .from('respuesta')
        .insert(filasRespuestas)
        .select('id, item_id')
        .returns<Array<{ id: string; item_id: string }>>();
      if (respError) {
        throw new ExternalServiceError(
          `Error al guardar las respuestas de la evaluación: ${respError.message}`,
        );
      }

      const mapaRespuestas = new Map(
        (respInsertadas ?? []).map((r) => [r.item_id, r.id]),
      );
      const filasEvidencias = [];
      for (const r of datos.respuestas) {
        const respId = mapaRespuestas.get(r.itemId);
        if (!respId || !r.evidencias?.length) continue;
        for (const ev of r.evidencias) {
          filasEvidencias.push({
            respuesta_id: respId,
            tipo: ev.tipo,
            ruta: ev.ruta,
            descripcion: ev.descripcion ?? null,
            version: ev.version ?? 'v1.0',
            nombre_archivo: ev.nombreArchivo ?? null,
            subido_por_id: datos.evaluadorId,
            rol_autor: ev.rolAutor ?? r.rolAportante ?? null,
          });
        }
      }
      if (filasEvidencias.length > 0) {
        await db.from('evidencia').insert(filasEvidencias);
      }
    }

    const creada = await this.obtenerEvaluacionPorId(evaluacionInsertada.id);
    if (!creada) {
      throw new ExternalServiceError(
        'No fue posible recuperar la evaluación recién creada en Supabase.',
      );
    }

    return creada;
  }

  public async actualizarEvaluacion(
    datos: ActualizarEvaluacionPersistencia,
  ): Promise<EvaluacionConDetalles> {
    const db = createSupabaseDataClient(this.config);

    const { error: evalError } = await db
      .from('evaluacion')
      .update({
        porcentaje: datos.porcentaje,
        estado: datos.estado,
        estado_ciclo: datos.estadoCiclo,
        observacion_general: datos.observacionGeneral ?? null,
      })
      .eq('id', datos.evaluacionId);

    if (evalError) {
      throw new ExternalServiceError(
        `Error al actualizar la evaluación en Supabase: ${evalError.message}`,
      );
    }

    if (datos.respuestas.length > 0) {
      const filasRespuestas = datos.respuestas.map((r) => ({
        evaluacion_id: datos.evaluacionId,
        item_id: r.itemId,
        valor: r.valor,
        estado_trabajo:
          r.estadoTrabajo ?? (r.valor === 'C' ? 'aprobado' : 'en_revision'),
        observacion: r.observacion ?? null,
        accion_mejora: r.accionMejora ?? null,
        responsable: r.responsable ?? null,
        rol_aportante: r.rolAportante ?? null,
      }));

      const { data: respuestasUpsertadas, error: respError } = await db
        .from('respuesta')
        .upsert(filasRespuestas, { onConflict: 'evaluacion_id,item_id' })
        .select('id, item_id')
        .returns<Array<{ id: string; item_id: string }>>();

      if (respError) {
        throw new ExternalServiceError(
          `Error al actualizar las respuestas: ${respError.message}`,
        );
      }

      const idPorItem = new Map(
        (respuestasUpsertadas ?? []).map((row) => [row.item_id, row.id]),
      );
      const filasEvidencias: Array<Record<string, unknown>> = [];
      for (const r of datos.respuestas) {
        if (!r.evidencias?.length) continue;
        const respuestaId = idPorItem.get(r.itemId);
        if (!respuestaId) continue;
        for (const ev of r.evidencias) {
          filasEvidencias.push({
            respuesta_id: respuestaId,
            tipo: ev.tipo,
            ruta: ev.ruta,
            descripcion: ev.descripcion ?? null,
            version: ev.version ?? 'v1.0',
            nombre_archivo: ev.nombreArchivo ?? null,
            rol_autor: ev.rolAutor ?? r.rolAportante ?? null,
          });
        }
      }
      if (filasEvidencias.length > 0) {
        const { error: evErr } = await db.from('evidencia').insert(filasEvidencias);
        if (evErr) {
          throw new ExternalServiceError(
            `Error al guardar evidencias en Supabase: ${evErr.message}`,
          );
        }
      }
    }

    const actualizada = await this.obtenerEvaluacionPorId(datos.evaluacionId);
    if (!actualizada) {
      throw new ExternalServiceError(
        'No fue posible recuperar la evaluación actualizada en Supabase.',
      );
    }

    return actualizada;
  }

  public async registrarEvidencia(
    respuestaId: string,
    evidencia: EvidenciaRegistroEntrada,
    usuarioId: string,
  ): Promise<EvidenciaDetalle> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('evidencia')
      .insert({
        respuesta_id: respuestaId,
        tipo: evidencia.tipo,
        ruta: evidencia.ruta,
        descripcion: evidencia.descripcion ?? null,
        version: evidencia.version ?? 'v1.0',
        nombre_archivo: evidencia.nombreArchivo ?? null,
        subido_por_id: usuarioId,
        rol_autor: evidencia.rolAutor ?? null,
      })
      .select(
        'id, respuesta_id, tipo, ruta, descripcion, version, nombre_archivo, rol_autor, created_at',
      )
      .single<FilaEvidenciaDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `Error al registrar la evidencia en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    return {
      id: data.id,
      respuestaId: data.respuesta_id,
      tipo: data.tipo,
      ruta: data.ruta,
      descripcion: data.descripcion,
      version: data.version,
      nombreArchivo: data.nombre_archivo,
      rolAutor: data.rol_autor,
      createdAt: data.created_at,
    };
  }

  public async listarEvaluacionesPorOrganizacion(
    organizacionId: string,
  ): Promise<EvaluacionConDetalles[]> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('evaluacion')
      .select(SELECT_EVALUACION_COMPLETA)
      .eq('organizacion_id', organizacionId)
      .order('fecha', { ascending: false })
      .returns<FilaEvaluacionDb[]>();

    if (error) {
      throw new ExternalServiceError(
        `Error al listar evaluaciones de la organización: ${error.message}`,
      );
    }

    return (data ?? []).map((fila) => this.mapearEvaluacion(fila));
  }

  public async obtenerEvaluacionPorId(
    evaluacionId: string,
  ): Promise<EvaluacionConDetalles | null> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('evaluacion')
      .select(SELECT_EVALUACION_COMPLETA)
      .eq('id', evaluacionId)
      .maybeSingle<FilaEvaluacionDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al consultar la evaluación en Supabase: ${error.message}`,
      );
    }

    return data ? this.mapearEvaluacion(data) : null;
  }

  private mapearEvaluacion(fila: FilaEvaluacionDb): EvaluacionConDetalles {
    const normaInfo = Array.isArray(fila.norma) ? fila.norma[0] : fila.norma;

    return {
      id: fila.id,
      organizacionId: fila.organizacion_id,
      normaId: fila.norma_id,
      normaCodigo: normaInfo?.codigo ?? 'ISO/IEC 29110',
      normaTitulo: normaInfo?.titulo ?? 'Norma ISO/IEC 29110',
      normaEdicion: normaInfo?.edicion ?? '',
      evaluadorId: fila.evaluador_id ?? '',
      fecha: fila.fecha,
      porcentaje: Number(fila.porcentaje),
      estado: fila.estado,
      estadoCiclo: fila.estado_ciclo,
      observacionGeneral: fila.observacion_general,
      respuestas: (fila.respuesta ?? []).map((r) => ({
        id: r.id,
        itemId: r.item_id,
        valor: r.valor,
        estadoTrabajo: r.estado_trabajo,
        observacion: r.observacion,
        accionMejora: r.accion_mejora,
        responsable: r.responsable,
        rolAportante: r.rol_aportante,
        validadoPorCliente: r.validado_por_cliente,
        fecha: r.fecha,
        evidencias: (r.evidencia ?? []).map((ev) => ({
          id: ev.id,
          respuestaId: ev.respuesta_id,
          tipo: ev.tipo,
          ruta: ev.ruta,
          descripcion: ev.descripcion,
          version: ev.version,
          nombreArchivo: ev.nombre_archivo,
          rolAutor: ev.rol_autor,
          createdAt: ev.created_at,
        })),
      })),
    };
  }
}
