import { NotFoundError } from '../../domain/errors/DomainError';
import {
  FamiliaCatalogo,
  ItemNormaCatalogo,
  NormaCatalogo,
} from '../../domain/models/types';
import { INormaRepository } from '../../domain/ports/repositories';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

export interface ApartadoConItemsSalida {
  codigo: string;
  nombre: string;
  proceso: string;
  items: ItemNormaCatalogo[];
}

export interface NormaDetalleSalida {
  norma: NormaCatalogo;
  totalItems: number;
  apartados: ApartadoConItemsSalida[];
}

export class GestionarCatalogoUseCase {
  constructor(private readonly normaRepository: INormaRepository) {}

  public async listarFamilias(): Promise<FamiliaCatalogo[]> {
    if (this.normaRepository.listarFamilias) {
      return this.normaRepository.listarFamilias();
    }

    const normas = await this.normaRepository.listarNormas();
    const mapa = new Map<string, FamiliaCatalogo>();
    for (const norma of normas) {
      if (!mapa.has(norma.familiaId)) {
        mapa.set(norma.familiaId, {
          id: norma.familiaId,
          codigo: norma.familiaNombre,
          nombre: norma.familiaNombre,
          descripcion: null,
        });
      }
    }
    return Array.from(mapa.values());
  }

  public async obtenerNormaDetalle(rawNormaId: unknown): Promise<NormaDetalleSalida> {
    const normaId = IdentificadorUuid.create(rawNormaId, 'id').getValue();
    const norma = await this.normaRepository.obtenerNormaPorId(normaId);
    if (!norma) {
      throw new NotFoundError(`No existe la norma con id "${normaId}".`);
    }

    const items = await this.normaRepository.listarItemsPorNorma(normaId);
    const apartados = this.agruparPorApartado(items);

    return {
      norma,
      totalItems: items.length,
      apartados,
    };
  }

  public async listarItemsDeNorma(rawNormaId: unknown): Promise<{
    norma: NormaCatalogo;
    totalItems: number;
    apartados: ApartadoConItemsSalida[];
    items: ItemNormaCatalogo[];
  }> {
    const normaId = IdentificadorUuid.create(rawNormaId, 'id').getValue();
    const norma = await this.normaRepository.obtenerNormaPorId(normaId);
    if (!norma) {
      throw new NotFoundError(`No existe la norma con id "${normaId}".`);
    }

    const items = await this.normaRepository.listarItemsPorNorma(normaId);
    return {
      norma,
      totalItems: items.length,
      apartados: this.agruparPorApartado(items),
      items,
    };
  }

  private agruparPorApartado(items: ItemNormaCatalogo[]): ApartadoConItemsSalida[] {
    const mapa = new Map<string, ApartadoConItemsSalida>();
    for (const item of items) {
      let grupo = mapa.get(item.apartadoCodigo);
      if (!grupo) {
        grupo = {
          codigo: item.apartadoCodigo,
          nombre: item.apartadoNombre,
          proceso: item.proceso,
          items: [],
        };
        mapa.set(item.apartadoCodigo, grupo);
      }
      grupo.items.push(item);
    }
    return Array.from(mapa.values());
  }
}
