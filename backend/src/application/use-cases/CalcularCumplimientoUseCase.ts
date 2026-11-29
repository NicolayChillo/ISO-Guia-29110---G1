import {
  ForbiddenError,
  NotFoundError,
} from '../../domain/errors/DomainError';
import {
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  ResultadoCumplimiento,
  UsuarioPerfil,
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

export interface CalcularCumplimientoInput {
  evaluacionId: unknown;
  usuarioActual: UsuarioPerfil;
}

export interface CalcularCumplimientoOutput {
  evaluacionId: string;
  organizacionId: string;
  normaId: string;
  fecha: string;
  estadoCiclo: EstadoCicloEvaluacion;
  metricas: ResultadoCumplimiento;
  estado: EstadoAplicacion;
}

export class CalcularCumplimientoUseCase {
  constructor(
    private readonly evaluacionRepository: IEvaluacionRepository,
    private readonly normaRepository: INormaRepository,
    private readonly calculadora: CalculadoraCumplimiento,
  ) {}

  public async execute(
    input: CalcularCumplimientoInput,
  ): Promise<CalcularCumplimientoOutput> {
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

    const items = await this.normaRepository.listarItemsPorNorma(
      evaluacion.normaId,
    );
    const totalItems =
      items.length > 0 ? items.length : evaluacion.respuestas.length;

    const metricas = this.calculadora.calcular({
      totalItems,
      respuestas: evaluacion.respuestas,
    });

    return {
      evaluacionId: evaluacion.id,
      organizacionId: evaluacion.organizacionId,
      normaId: evaluacion.normaId,
      fecha: evaluacion.fecha,
      estadoCiclo: evaluacion.estadoCiclo,
      metricas,
      estado: metricas.estado,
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
        'No tiene acceso a la evaluación de la organización solicitada.',
      );
    }
  }
}
