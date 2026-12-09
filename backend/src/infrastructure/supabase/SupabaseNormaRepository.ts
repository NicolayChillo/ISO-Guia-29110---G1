import { ExternalServiceError } from '../../domain/errors/DomainError';
import {
  FamiliaCatalogo,
  FiltroNormas,
  ItemNormaCatalogo,
  NormaCatalogo,
  RolVse,
  TipoAccesoNorma,
  TipoDocumentoNorma,
} from '../../domain/models/types';
import { INormaRepository } from '../../domain/ports/repositories';
import { enriquecerNormaConVerificado } from '../catalog/normasCatalogoVerificado';
import { AppEnvConfig } from './env';
import { createSupabaseDataClient } from './supabaseClient';

interface FilaFamiliaDb {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

interface FilaNormaDb {
  id: string;
  familia_id: string;
  codigo: string;
  titulo: string;
  edicion: string;
  tipo: TipoDocumentoNorma;
  proposito: string | null;
  audiencia: string;
  introduccion: string;
  contenido_principal: string | null;
  perfiles_relacionados: string | null;
  normas_vinculadas: string | null;
  fuentes_consultadas: string | null;
  enlace_oficial: string;
  tipo_acceso: TipoAccesoNorma;
  orden: number;
  familia: { nombre: string } | Array<{ nombre: string }> | null;
}

interface FilaApartadoConItemsDb {
  id: string;
  codigo: string;
  proceso: string | null;
  nombre: string;
  orden: number;
  item: Array<{
    id: string;
    codigo: string;
    enunciado: string;
    producto_esperado: string | null;
    rol_responsable: string;
    roles_vse: RolVse[] | null;
    orden: number;
  }> | null;
}

export class SupabaseNormaRepository implements INormaRepository {
  constructor(private readonly config: AppEnvConfig) {}

  public async listarFamilias(): Promise<FamiliaCatalogo[]> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('familia')
      .select('id, codigo, nombre, descripcion')
      .eq('activo', true)
      .order('codigo', { ascending: true })
      .returns<FilaFamiliaDb[]>();

    if (error) {
      throw new ExternalServiceError(
        `Error al listar familias desde Supabase: ${error.message}`,
      );
    }

    return (data ?? []).map((f) => ({
      id: f.id,
      codigo: f.codigo,
      nombre: f.nombre,
      descripcion: f.descripcion,
    }));
  }

  public async listarNormas(filtro?: FiltroNormas): Promise<NormaCatalogo[]> {
    const db = createSupabaseDataClient(this.config);

    let query = db
      .from('norma')
      .select(
        'id, familia_id, codigo, titulo, edicion, tipo, proposito, audiencia, introduccion, contenido_principal, perfiles_relacionados, normas_vinculadas, fuentes_consultadas, enlace_oficial, tipo_acceso, orden, familia:familia_id ( nombre )',
      )
      .eq('activo', true)
      .order('orden', { ascending: true });

    if (filtro?.familiaId) {
      query = query.eq('familia_id', filtro.familiaId);
    }

    if (filtro?.tipo) {
      query = query.eq('tipo', filtro.tipo);
    }

    if (filtro?.busqueda) {
      const patron = `%${filtro.busqueda}%`;
      query = query.or(
        `codigo.ilike.${patron},titulo.ilike.${patron},introduccion.ilike.${patron}`,
      );
    }

    const { data, error } = await query.returns<FilaNormaDb[]>();

    if (error) {
      throw new ExternalServiceError(
        `Error al listar normas desde Supabase: ${error.message}`,
      );
    }

    return (data ?? []).map((fila) => this.mapearNorma(fila));
  }

  public async obtenerNormaPorId(normaId: string): Promise<NormaCatalogo | null> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('norma')
      .select(
        'id, familia_id, codigo, titulo, edicion, tipo, proposito, audiencia, introduccion, contenido_principal, perfiles_relacionados, normas_vinculadas, fuentes_consultadas, enlace_oficial, tipo_acceso, orden, familia:familia_id ( nombre )',
      )
      .eq('id', normaId)
      .eq('activo', true)
      .maybeSingle<FilaNormaDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al obtener la norma desde Supabase: ${error.message}`,
      );
    }

    return data ? this.mapearNorma(data) : null;
  }

  public async listarItemsPorNorma(normaId: string): Promise<ItemNormaCatalogo[]> {
    const db = createSupabaseDataClient(this.config);

    const { data, error } = await db
      .from('apartado')
      .select(
        'id, codigo, proceso, nombre, orden, item ( id, codigo, enunciado, producto_esperado, rol_responsable, roles_vse, orden )',
      )
      .eq('norma_id', normaId)
      .order('orden', { ascending: true })
      .returns<FilaApartadoConItemsDb[]>();

    if (error) {
      throw new ExternalServiceError(
        `Error al listar los ítems de verificación de la norma: ${error.message}`,
      );
    }

    const resultado: ItemNormaCatalogo[] = [];
    for (const apartado of data ?? []) {
      const proceso = apartado.proceso ?? apartado.codigo.split('.')[0] ?? 'General';
      const itemsOrdenados = [...(apartado.item ?? [])].sort(
        (a, b) => a.orden - b.orden,
      );

      for (const item of itemsOrdenados) {
        resultado.push({
          id: item.id,
          apartadoId: apartado.id,
          codigo: item.codigo,
          enunciado: item.enunciado,
          productoEsperado: item.producto_esperado,
          rolResponsable: item.rol_responsable,
          rolesVse: item.roles_vse ?? [],
          apartadoCodigo: apartado.codigo,
          apartadoNombre: apartado.nombre,
          proceso,
          orden: item.orden,
        });
      }
    }

    return resultado;
  }

  private mapearNorma(fila: FilaNormaDb): NormaCatalogo {
    const familiaInfo = Array.isArray(fila.familia) ? fila.familia[0] : fila.familia;

    return enriquecerNormaConVerificado({
      id: fila.id,
      familiaId: fila.familia_id,
      familiaNombre: familiaInfo?.nombre ?? 'ISO/IEC 29110',
      codigo: fila.codigo,
      titulo: fila.titulo,
      edicion: fila.edicion,
      tipo: fila.tipo,
      proposito: fila.proposito,
      audiencia: fila.audiencia,
      introduccion: fila.introduccion,
      contenidoPrincipal: fila.contenido_principal,
      perfilesRelacionados: fila.perfiles_relacionados,
      normasVinculadas: fila.normas_vinculadas,
      fuentesConsultadas: fila.fuentes_consultadas,
      enlaceOficial: fila.enlace_oficial,
      tipoAcceso: fila.tipo_acceso,
      orden: fila.orden,
    });
  }
}
