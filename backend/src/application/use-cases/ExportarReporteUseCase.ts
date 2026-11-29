import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  EstadoTrabajo,
  EvaluacionConDetalles,
  ItemNormaCatalogo,
  RespuestaDetalle,
  UsuarioPerfil,
} from '../../domain/models/types';
import {
  IEvaluacionRepository,
  INormaRepository,
} from '../../domain/ports/repositories';
import {
  DatosReporteEvaluacion,
  FilaDetalleReporte,
  FormatoReporte,
  IGeneradorCsv,
  IGeneradorXlsx,
} from '../../domain/ports/reportes';
import {
  esAdministradorPlataforma,
  usuarioPerteneceOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { CalculadoraCumplimiento } from '../../domain/services/CalculadoraCumplimiento';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

const CONTENT_TYPE_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CONTENT_TYPE_CSV = 'text/csv; charset=utf-8';

const ETIQUETAS_ESTADO_TRABAJO: Record<EstadoTrabajo, string> = {
  pendiente: 'Pendiente',
  en_revision: 'En revisión',
  validacion_pendiente: 'Validación pendiente',
  observado: 'Observado',
  aprobado: 'Aprobado',
};

export interface ExportarReporteInput {
  evaluacionId: unknown;
  formato?: unknown;
  usuarioActual: UsuarioPerfil;
}

export interface ExportarReporteOutput {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

export class ExportarReporteUseCase {
  constructor(
    private readonly evaluacionRepository: IEvaluacionRepository,
    private readonly normaRepository: INormaRepository,
    private readonly calculadora: CalculadoraCumplimiento,
    private readonly generadorXlsx: IGeneradorXlsx,
    private readonly generadorCsv: IGeneradorCsv,
  ) {}

  public async execute(
    input: ExportarReporteInput,
  ): Promise<ExportarReporteOutput> {
    const formato = this.normalizarFormato(input.formato);

    const evaluacionId = IdentificadorUuid.create(
      input.evaluacionId,
      'evaluacion_id',
    ).getValue();

    const evaluacion =
      await this.evaluacionRepository.obtenerEvaluacionPorId(evaluacionId);

    if (!evaluacion) {
      throw new NotFoundError(
        `No existe la evaluación con id "${evaluacionId}".`,
      );
    }

    this.asegurarAccesoOrganizacion(
      input.usuarioActual,
      evaluacion.organizacionId,
    );

    const organizacion =
      await this.evaluacionRepository.obtenerOrganizacionPorId(
        evaluacion.organizacionId,
      );

    const items = await this.normaRepository.listarItemsPorNorma(
      evaluacion.normaId,
    );
    const totalItems =
      items.length > 0 ? items.length : evaluacion.respuestas.length;

    const metricas = this.calculadora.calcular({
      totalItems,
      respuestas: evaluacion.respuestas,
    });

    const datos: DatosReporteEvaluacion = {
      organizacion: organizacion?.nombre ?? evaluacion.organizacionId,
      normaCodigo: evaluacion.normaCodigo,
      normaTitulo: evaluacion.normaTitulo,
      edicion: evaluacion.normaEdicion,
      fecha: evaluacion.fecha,
      estadoCiclo: evaluacion.estadoCiclo,
      metricas,
      estado: metricas.estado,
      detalle: this.construirDetalle(items, evaluacion),
    };

    const filename = this.construirNombreArchivo(
      evaluacion.normaCodigo,
      formato,
      evaluacion.fecha,
    );

    if (formato === 'csv') {
      return {
        buffer: Buffer.from(this.generadorCsv.generarCsv(datos), 'utf8'),
        contentType: CONTENT_TYPE_CSV,
        filename,
      };
    }

    return {
      buffer: await this.generadorXlsx.generarXlsx(datos),
      contentType: CONTENT_TYPE_XLSX,
      filename,
    };
  }

  private normalizarFormato(valor: unknown): FormatoReporte {
    if (valor === undefined || valor === null || valor === '') {
      return 'xlsx';
    }

    if (typeof valor !== 'string') {
      throw new ValidationError(
        'El parámetro "formato" debe ser "xlsx" o "csv".',
      );
    }

    const normalizado = valor.trim().toLowerCase();
    if (normalizado === 'xlsx' || normalizado === 'csv') {
      return normalizado;
    }

    throw new ValidationError(
      `Formato de reporte no soportado: "${valor}". Use "xlsx" o "csv".`,
    );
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
        'No tiene acceso al reporte de la organización solicitada.',
      );
    }
  }

  private construirDetalle(
    items: ItemNormaCatalogo[],
    evaluacion: EvaluacionConDetalles,
  ): FilaDetalleReporte[] {
    const respuestasPorItem = new Map(
      evaluacion.respuestas.map((respuesta) => [
        respuesta.itemId,
        respuesta,
      ]),
    );

    if (items.length === 0) {
      return evaluacion.respuestas.map((respuesta) =>
        this.construirFilaDesdeRespuesta(respuesta),
      );
    }

    return items.map((item) =>
      this.construirFila(
        {
          proceso: item.proceso,
          apartadoCodigo: item.apartadoCodigo,
          apartadoNombre: item.apartadoNombre,
          codigo: item.codigo,
          enunciado: item.enunciado,
        },
        respuestasPorItem.get(item.id),
      ),
    );
  }

  private construirFilaDesdeRespuesta(
    respuesta: RespuestaDetalle,
  ): FilaDetalleReporte {
    return this.construirFila(
      {
        proceso: 'N/A',
        apartadoCodigo: 'N/A',
        apartadoNombre: 'N/A',
        codigo: respuesta.itemId,
        enunciado: 'Ítem no disponible en el catálogo de la norma.',
      },
      respuesta,
    );
  }

  private construirFila(
    item: Pick<
      ItemNormaCatalogo,
      'proceso' | 'apartadoCodigo' | 'apartadoNombre' | 'codigo' | 'enunciado'
    >,
    respuesta: RespuestaDetalle | undefined,
  ): FilaDetalleReporte {
    return {
      proceso: item.proceso,
      apartadoCodigo: item.apartadoCodigo,
      apartadoNombre: item.apartadoNombre,
      itemCodigo: item.codigo,
      enunciado: item.enunciado,
      respuesta: respuesta?.valor ?? 'Sin responder',
      estadoTrabajo: respuesta
        ? ETIQUETAS_ESTADO_TRABAJO[respuesta.estadoTrabajo] ??
          respuesta.estadoTrabajo
        : '',
      rolAportante: respuesta?.rolAportante ?? '',
      validacionCliente: respuesta?.validadoPorCliente ? 'Sí' : 'No',
      observacion: respuesta?.observacion ?? '',
      accionMejora: respuesta?.accionMejora ?? '',
      responsable: respuesta?.responsable ?? '',
    };
  }

  private construirNombreArchivo(
    normaCodigo: string,
    formato: FormatoReporte,
    fechaEvaluacion: string,
  ): string {
    const codigoLimpio =
      normaCodigo
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'ISO-IEC-29110';

    const fechaArchivo = /^\d{4}-\d{2}-\d{2}/.test(fechaEvaluacion)
      ? fechaEvaluacion.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    return `reporte-${codigoLimpio}-${fechaArchivo}.${formato}`;
  }
}
