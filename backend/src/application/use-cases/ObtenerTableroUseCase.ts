import {
  ForbiddenError,
  NotFoundError,
} from '../../domain/errors/DomainError';
import {
  BrechaTablero,
  EvaluacionConDetalles,
  ItemNormaCatalogo,
  OrganizacionResumen,
  ResumenNormaTablero,
  ResumenProcesoTablero,
  TableroOrganizacion,
  UsuarioPerfil,
  ValorRespuesta,
} from '../../domain/models/types';
import {
  IEvaluacionRepository,
  INormaRepository,
} from '../../domain/ports/repositories';
import {
  esAdministradorPlataforma,
  usuarioPerteneceOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { CalculadoraCumplimiento } from '../../domain/services/CalculadoraCumplimiento';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

export class ObtenerTableroUseCase {
  constructor(
    private readonly evaluacionRepository: IEvaluacionRepository,
    private readonly normaRepository: INormaRepository,
    private readonly calculadora: CalculadoraCumplimiento,
  ) {}

  public async execute(
    rawTargetId: unknown,
    usuarioActual: UsuarioPerfil,
  ): Promise<TableroOrganizacion> {
    const targetId = IdentificadorUuid.create(rawTargetId, 'id').getValue();

    const { organizacion, evaluaciones } = await this.resolverContextoTablero(targetId);
    this.asegurarAccesoOrganizacion(usuarioActual, organizacion.id);
    const ultimasPorNorma = this.seleccionarUltimaEvaluacionPorNorma(evaluaciones);

    const porNorma: ResumenNormaTablero[] = [];
    const brechas: BrechaTablero[] = [];
    let acumuladoTotalItems = 0;
    const respuestasGlobales: Array<{ valor: ValorRespuesta | null }> = [];

    for (const evaluacion of ultimasPorNorma) {
      const items = await this.normaRepository.listarItemsPorNorma(evaluacion.normaId);
      const totalItemsNorma =
        items.length > 0 ? items.length : evaluacion.respuestas.length;

      const metricasNorma = this.calculadora.calcular({
        totalItems: totalItemsNorma,
        respuestas: evaluacion.respuestas,
      });

      acumuladoTotalItems += totalItemsNorma;
      respuestasGlobales.push(...evaluacion.respuestas);

      const porProceso = this.calcularDesglosePorProceso(items, evaluacion);
      porNorma.push({
        evaluacionId: evaluacion.id,
        normaId: evaluacion.normaId,
        normaCodigo: evaluacion.normaCodigo,
        normaTitulo: evaluacion.normaTitulo,
        edicion: evaluacion.normaEdicion,
        fecha: evaluacion.fecha,
        estadoCiclo: evaluacion.estadoCiclo,
        metricas: metricasNorma,
        porProceso,
      });

      brechas.push(...this.extraerBrechasDeEvaluacion(items, evaluacion));
    }

    const resumenGlobal = this.calculadora.calcular({
      totalItems: acumuladoTotalItems,
      respuestas: respuestasGlobales,
    });

    return {
      organizacion,
      resumenGlobal,
      porNorma,
      brechas,
    };
  }

  private asegurarAccesoOrganizacion(
    usuario: UsuarioPerfil,
    organizacionId: string,
  ): void {
    if (esAdministradorPlataforma(usuario)) {
      return;
    }

    if (!usuarioPerteneceOrganizacion(usuario, organizacionId)) {
      throw new ForbiddenError(
        'No tiene acceso al tablero de la organización solicitada.',
      );
    }
  }

  private async resolverContextoTablero(targetId: string): Promise<{
    organizacion: OrganizacionResumen;
    evaluaciones: EvaluacionConDetalles[];
  }> {
    const orgDirecta = await this.evaluacionRepository.obtenerOrganizacionPorId(targetId);
    if (orgDirecta) {
      const evaluaciones = await this.evaluacionRepository.listarEvaluacionesPorOrganizacion(
        orgDirecta.id,
      );
      return { organizacion: orgDirecta, evaluaciones };
    }

    const evaluacionDirecta = await this.evaluacionRepository.obtenerEvaluacionPorId(targetId);
    if (evaluacionDirecta) {
      const orgAsociada = await this.evaluacionRepository.obtenerOrganizacionPorId(
        evaluacionDirecta.organizacionId,
      );
      if (orgAsociada) {
        return {
          organizacion: orgAsociada,
          evaluaciones: [evaluacionDirecta],
        };
      }
    }

    throw new NotFoundError(
      `No se encontró una organización ni evaluación con el id "${targetId}".`,
    );
  }

  private seleccionarUltimaEvaluacionPorNorma(
    evaluaciones: EvaluacionConDetalles[],
  ): EvaluacionConDetalles[] {
    const ordenadas = [...evaluaciones].sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
    );

    const vistas = new Map<string, EvaluacionConDetalles>();
    for (const ev of ordenadas) {
      if (!vistas.has(ev.normaId)) {
        vistas.set(ev.normaId, ev);
      }
    }

    return Array.from(vistas.values());
  }

  private calcularDesglosePorProceso(
    items: ItemNormaCatalogo[],
    evaluacion: EvaluacionConDetalles,
  ): ResumenProcesoTablero[] {
    if (items.length === 0) {
      return [];
    }

    const respuestasPorItem = new Map(
      evaluacion.respuestas.map((r) => [r.itemId, r]),
    );

    const gruposProceso = new Map<string, ItemNormaCatalogo[]>();
    for (const item of items) {
      const claveProceso =
        item.proceso?.trim() || item.apartadoCodigo.split('.')[0] || 'General';
      const lista = gruposProceso.get(claveProceso) ?? [];
      lista.push(item);
      gruposProceso.set(claveProceso, lista);
    }

    const resultado: ResumenProcesoTablero[] = [];
    for (const [proceso, itemsProceso] of gruposProceso.entries()) {
      const respuestasProceso = itemsProceso
        .map((item) => respuestasPorItem.get(item.id))
        .filter((r): r is NonNullable<typeof r> => r !== undefined);

      const metricas = this.calculadora.calcular({
        totalItems: itemsProceso.length,
        respuestas: respuestasProceso,
      });

      resultado.push({
        proceso,
        porcentaje: metricas.porcentaje,
        estado: metricas.estado,
        totalItems: metricas.totalItems,
        aplicables: metricas.aplicables,
        evaluados: metricas.evaluados,
      });
    }

    return resultado;
  }

  private extraerBrechasDeEvaluacion(
    items: ItemNormaCatalogo[],
    evaluacion: EvaluacionConDetalles,
  ): BrechaTablero[] {
    const itemsMap = new Map(items.map((item) => [item.id, item]));
    const brechas: BrechaTablero[] = [];

    for (const respuesta of evaluacion.respuestas) {
      if (respuesta.valor !== 'NC' && respuesta.valor !== 'P') {
        continue;
      }

      const itemInfo = itemsMap.get(respuesta.itemId);
      brechas.push({
        evaluacionId: evaluacion.id,
        normaCodigo: evaluacion.normaCodigo,
        apartadoCodigo: itemInfo?.apartadoCodigo ?? 'N/A',
        proceso: itemInfo?.proceso ?? 'General',
        itemId: respuesta.itemId,
        itemCodigo: itemInfo?.codigo ?? 'N/A',
        enunciado: itemInfo?.enunciado ?? 'Ítem de verificación',
        valor: respuesta.valor,
        estadoTrabajo: respuesta.estadoTrabajo,
        observacion: respuesta.observacion,
        accionMejora: respuesta.accionMejora,
        responsable: respuesta.responsable,
        rolAportante: respuesta.rolAportante,
        fecha: respuesta.fecha,
      });
    }

    return brechas;
  }
}
