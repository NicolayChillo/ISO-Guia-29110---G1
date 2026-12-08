import { ValidationError } from '../../domain/errors/DomainError';
import {
  FiltroNormas,
  NormaCatalogo,
  TipoDocumentoNorma,
} from '../../domain/models/types';
import { INormaRepository } from '../../domain/ports/repositories';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

const TIPOS_VALIDOS: ReadonlySet<string> = new Set([
  'vision_general',
  'perfiles',
  'evaluacion_certificacion',
  'guias',
]);

export interface ListarNormasInput {
  familiaId?: unknown;
  tipo?: unknown;
  busqueda?: unknown;
}

export class ListarNormasUseCase {
  constructor(private readonly normaRepository: INormaRepository) {}

  public async execute(input: ListarNormasInput = {}): Promise<NormaCatalogo[]> {
    const filtro: FiltroNormas = {};

    if (typeof input.familiaId === 'string' && input.familiaId.trim().length > 0) {
      filtro.familiaId = IdentificadorUuid.create(input.familiaId, 'familia_id').getValue();
    }

    if (typeof input.tipo === 'string' && input.tipo.trim().length > 0) {
      const tipoNormalizado = input.tipo.trim();
      if (!TIPOS_VALIDOS.has(tipoNormalizado)) {
        throw new ValidationError(
          'El parámetro "tipo" debe ser uno de: vision_general, perfiles, evaluacion_certificacion, guias.',
        );
      }
      filtro.tipo = tipoNormalizado as TipoDocumentoNorma;
    }

    if (typeof input.busqueda === 'string' && input.busqueda.trim().length > 0) {
      filtro.busqueda = input.busqueda.trim();
    }

    return this.normaRepository.listarNormas(filtro);
  }
}
