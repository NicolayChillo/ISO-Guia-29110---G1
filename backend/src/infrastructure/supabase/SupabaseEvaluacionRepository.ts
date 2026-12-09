import { ExternalServiceError } from '../../domain/errors/DomainError';
import {
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  EstadoTrabajo,
  EvaluacionConDetalles,
  OrganizacionResumen,
  RolVse,
  ValorRespuesta,
} from '../../domain/models/types';
import {
  CrearEvaluacionPersistencia,
  IEvaluacionRepository,
} from '../../domain/ports/repositories';
import { AppEnvConfig } from './env';
import { createSupabaseDataClient } from './supabaseClient';

interface FilaOrganizacionDb {
  id: string;
  nombre: string;
  numero_personas: number;
  perfil_objetivo: string;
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
    fecha
  )
`;

export class SupabaseEvaluacionRepository implements IEvaluacionRepository {
  constructor(private readonly config: AppEnvConfig) {}

  public async obtenerOrganizacionPorId(
    organizacionId: string,
  ): Promise<OrganizacionResumen | null> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('organizacion')
      .select('id, nombre, numero_personas, perfil_objetivo')
      .eq('id', organizacionId)
      .maybeSingle<FilaOrganizacionDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al consultar la organización en Supabase: ${error.message}`,
      );
    }

    if (!data) return null;

    return {
      id: data.id,
      nombre: data.nombre,
      numeroPersonas: data.numero_personas,
      perfilObjetivo: data.perfil_objetivo,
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

      const { error: respError } = await db.from('respuesta').insert(filasRespuestas);
      if (respError) {
        throw new ExternalServiceError(
          `Error al guardar las respuestas de la evaluación: ${respError.message}`,
        );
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
      })),
    };
  }
}
