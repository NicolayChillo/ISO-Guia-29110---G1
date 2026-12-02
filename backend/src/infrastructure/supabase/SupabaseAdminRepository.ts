import {
  ExternalServiceError,
  NotFoundError,
} from '../../domain/errors/DomainError';
import {
  ActualizarUsuarioAdminInput,
  ApartadoCatalogo,
  AsignacionOrganizacionRol,
  CrearUsuarioAdminInput,
  FamiliaCatalogo,
  GuardarApartadoInput,
  GuardarFamiliaInput,
  GuardarItemInput,
  GuardarNormaInput,
  ItemNormaCatalogo,
  NormaCatalogo,
  RolPlataforma,
  RolVse,
  TipoAccesoNorma,
  TipoDocumentoNorma,
  UsuarioAdminDetalle,
} from '../../domain/models/types';
import { IAdminRepository } from '../../domain/ports/repositories';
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

interface FilaApartadoDb {
  id: string;
  norma_id: string;
  codigo: string;
  proceso: string | null;
  nombre: string;
  descripcion: string | null;
  orden: number;
}

interface FilaItemDb {
  id: string;
  apartado_id: string;
  codigo: string;
  enunciado: string;
  producto_esperado: string | null;
  rol_responsable: string;
  roles_vse: RolVse[] | null;
  orden: number;
  apartado?:
    | { codigo: string; nombre: string; proceso: string | null }
    | Array<{ codigo: string; nombre: string; proceso: string | null }>
    | null;
}

interface FilaUsuarioDb {
  id: string;
  nombre: string;
  correo: string;
  rol: RolPlataforma;
  rol_vse_predeterminado: RolVse | null;
  activo: boolean;
  created_at: string;
}

interface FilaOrgUsuarioDb {
  usuario_id: string;
  organizacion_id: string;
  roles_vse: RolVse[] | null;
}

const SELECT_NORMA =
  'id, familia_id, codigo, titulo, edicion, tipo, proposito, audiencia, introduccion, contenido_principal, perfiles_relacionados, normas_vinculadas, fuentes_consultadas, enlace_oficial, tipo_acceso, orden, familia:familia_id ( nombre )';

export class SupabaseAdminRepository implements IAdminRepository {
  constructor(private readonly config: AppEnvConfig) {}

  // ===========================================================================
  // 1. FAMILIAS
  // ===========================================================================
  public async crearFamilia(datos: GuardarFamiliaInput): Promise<FamiliaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('familia')
      .insert({
        codigo: datos.codigo,
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? null,
        activo: true,
      })
      .select('id, codigo, nombre, descripcion')
      .single<FilaFamiliaDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `No se pudo registrar la familia en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    return data;
  }

  public async actualizarFamilia(
    id: string,
    datos: Partial<GuardarFamiliaInput>,
  ): Promise<FamiliaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const payload: Record<string, unknown> = {};
    if (datos.codigo !== undefined) payload.codigo = datos.codigo;
    if (datos.nombre !== undefined) payload.nombre = datos.nombre;
    if (datos.descripcion !== undefined) payload.descripcion = datos.descripcion;

    const { data, error } = await db
      .from('familia')
      .update(payload)
      .eq('id', id)
      .select('id, codigo, nombre, descripcion')
      .maybeSingle<FilaFamiliaDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al actualizar la familia en Supabase: ${error.message}`,
      );
    }
    if (!data) {
      throw new NotFoundError(`No se encontró la familia con id "${id}".`);
    }

    return data;
  }

  public async eliminarFamilia(id: string): Promise<void> {
    const db = createSupabaseDataClient(this.config);
    const { error } = await db.from('familia').delete().eq('id', id);

    if (error) {
      // Si alguna norma tiene evaluaciones históricas asociadas (ON DELETE RESTRICT), desactivar
      if (error.code === '23503') {
        const { error: softErr } = await db
          .from('familia')
          .update({ activo: false })
          .eq('id', id);
        if (!softErr) return;
      }
      throw new ExternalServiceError(
        `No se pudo eliminar la familia en Supabase: ${error.message}`,
      );
    }
  }

  // ===========================================================================
  // 2. NORMAS
  // ===========================================================================
  public async crearNorma(datos: GuardarNormaInput): Promise<NormaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('norma')
      .insert({
        familia_id: datos.familiaId,
        codigo: datos.codigo,
        titulo: datos.titulo,
        edicion: datos.edicion,
        tipo: datos.tipo,
        proposito: datos.proposito ?? null,
        audiencia: datos.audiencia,
        introduccion: datos.introduccion,
        contenido_principal: datos.contenidoPrincipal ?? null,
        perfiles_relacionados: datos.perfilesRelacionados ?? null,
        normas_vinculadas: datos.normasVinculadas ?? null,
        fuentes_consultadas: datos.fuentesConsultadas ?? null,
        enlace_oficial: datos.enlaceOficial,
        tipo_acceso: datos.tipoAcceso,
        orden: datos.orden ?? 1,
        activo: true,
      })
      .select(SELECT_NORMA)
      .single<FilaNormaDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `No se pudo registrar la norma en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    return this.mapearNorma(data);
  }

  public async actualizarNorma(
    id: string,
    datos: Partial<GuardarNormaInput>,
  ): Promise<NormaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const payload: Record<string, unknown> = {};
    if (datos.familiaId !== undefined) payload.familia_id = datos.familiaId;
    if (datos.codigo !== undefined) payload.codigo = datos.codigo;
    if (datos.titulo !== undefined) payload.titulo = datos.titulo;
    if (datos.edicion !== undefined) payload.edicion = datos.edicion;
    if (datos.tipo !== undefined) payload.tipo = datos.tipo;
    if (datos.proposito !== undefined) payload.proposito = datos.proposito;
    if (datos.audiencia !== undefined) payload.audiencia = datos.audiencia;
    if (datos.introduccion !== undefined) payload.introduccion = datos.introduccion;
    if (datos.contenidoPrincipal !== undefined) {
      payload.contenido_principal = datos.contenidoPrincipal;
    }
    if (datos.perfilesRelacionados !== undefined) {
      payload.perfiles_relacionados = datos.perfilesRelacionados;
    }
    if (datos.normasVinculadas !== undefined) {
      payload.normas_vinculadas = datos.normasVinculadas;
    }
    if (datos.fuentesConsultadas !== undefined) {
      payload.fuentes_consultadas = datos.fuentesConsultadas;
    }
    if (datos.enlaceOficial !== undefined) payload.enlace_oficial = datos.enlaceOficial;
    if (datos.tipoAcceso !== undefined) payload.tipo_acceso = datos.tipoAcceso;
    if (datos.orden !== undefined) payload.orden = datos.orden;

    const { data, error } = await db
      .from('norma')
      .update(payload)
      .eq('id', id)
      .select(SELECT_NORMA)
      .maybeSingle<FilaNormaDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al actualizar la norma en Supabase: ${error.message}`,
      );
    }
    if (!data) {
      throw new NotFoundError(`No se encontró la norma con id "${id}".`);
    }

    return this.mapearNorma(data);
  }

  public async eliminarNorma(id: string): Promise<void> {
    const db = createSupabaseDataClient(this.config);
    const { error } = await db.from('norma').delete().eq('id', id);

    if (error) {
      if (error.code === '23503') {
        const { error: softErr } = await db
          .from('norma')
          .update({ activo: false })
          .eq('id', id);
        if (!softErr) return;
      }
      throw new ExternalServiceError(
        `No se pudo eliminar la norma en Supabase: ${error.message}`,
      );
    }
  }

  // ===========================================================================
  // 3. APARTADOS E ÍTEMS
  // ===========================================================================
  public async listarApartadosPorNorma(normaId: string): Promise<ApartadoCatalogo[]> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('apartado')
      .select('id, norma_id, codigo, proceso, nombre, descripcion, orden')
      .eq('norma_id', normaId)
      .order('orden', { ascending: true })
      .returns<FilaApartadoDb[]>();

    if (error) {
      throw new ExternalServiceError(
        `Error al listar apartados en Supabase: ${error.message}`,
      );
    }

    return (data ?? []).map((a) => ({
      id: a.id,
      normaId: a.norma_id,
      codigo: a.codigo,
      proceso: a.proceso ?? a.codigo.split('.')[0] ?? 'VER',
      nombre: a.nombre,
      descripcion: a.descripcion,
      orden: a.orden,
    }));
  }

  public async crearApartado(datos: GuardarApartadoInput): Promise<ApartadoCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('apartado')
      .insert({
        norma_id: datos.normaId,
        codigo: datos.codigo,
        proceso: datos.proceso ?? datos.codigo.split('.')[0] ?? 'VER',
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? null,
        orden: datos.orden ?? 1,
      })
      .select('id, norma_id, codigo, proceso, nombre, descripcion, orden')
      .single<FilaApartadoDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `No se pudo crear el apartado en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    return {
      id: data.id,
      normaId: data.norma_id,
      codigo: data.codigo,
      proceso: data.proceso ?? data.codigo.split('.')[0] ?? 'VER',
      nombre: data.nombre,
      descripcion: data.descripcion,
      orden: data.orden,
    };
  }

  public async actualizarApartado(
    id: string,
    datos: Partial<GuardarApartadoInput>,
  ): Promise<ApartadoCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const payload: Record<string, unknown> = {};
    if (datos.codigo !== undefined) payload.codigo = datos.codigo;
    if (datos.proceso !== undefined) payload.proceso = datos.proceso;
    if (datos.nombre !== undefined) payload.nombre = datos.nombre;
    if (datos.descripcion !== undefined) payload.descripcion = datos.descripcion;
    if (datos.orden !== undefined) payload.orden = datos.orden;

    const { data, error } = await db
      .from('apartado')
      .update(payload)
      .eq('id', id)
      .select('id, norma_id, codigo, proceso, nombre, descripcion, orden')
      .maybeSingle<FilaApartadoDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al actualizar el apartado en Supabase: ${error.message}`,
      );
    }
    if (!data) {
      throw new NotFoundError(`No se encontró el apartado con id "${id}".`);
    }

    return {
      id: data.id,
      normaId: data.norma_id,
      codigo: data.codigo,
      proceso: data.proceso ?? data.codigo.split('.')[0] ?? 'VER',
      nombre: data.nombre,
      descripcion: data.descripcion,
      orden: data.orden,
    };
  }

  public async eliminarApartado(id: string): Promise<void> {
    const db = createSupabaseDataClient(this.config);
    const { error } = await db.from('apartado').delete().eq('id', id);
    if (error) {
      throw new ExternalServiceError(
        `No se pudo eliminar el apartado en Supabase: ${error.message}`,
      );
    }
  }

  public async crearItem(datos: GuardarItemInput): Promise<ItemNormaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const { data, error } = await db
      .from('item')
      .insert({
        apartado_id: datos.apartadoId,
        codigo: datos.codigo,
        enunciado: datos.enunciado,
        producto_esperado: datos.productoEsperado ?? null,
        rol_responsable: datos.rolResponsable,
        roles_vse: datos.rolesVse,
        orden: datos.orden ?? 1,
      })
      .select(
        'id, apartado_id, codigo, enunciado, producto_esperado, rol_responsable, roles_vse, orden, apartado:apartado_id ( codigo, nombre, proceso )',
      )
      .single<FilaItemDb>();

    if (error || !data) {
      throw new ExternalServiceError(
        `No se pudo registrar el ítem en Supabase: ${error?.message ?? 'sin respuesta'}`,
      );
    }

    return this.mapearItem(data);
  }

  public async actualizarItem(
    id: string,
    datos: Partial<GuardarItemInput>,
  ): Promise<ItemNormaCatalogo> {
    const db = createSupabaseDataClient(this.config);
    const payload: Record<string, unknown> = {};
    if (datos.apartadoId !== undefined) payload.apartado_id = datos.apartadoId;
    if (datos.codigo !== undefined) payload.codigo = datos.codigo;
    if (datos.enunciado !== undefined) payload.enunciado = datos.enunciado;
    if (datos.productoEsperado !== undefined) {
      payload.producto_esperado = datos.productoEsperado;
    }
    if (datos.rolResponsable !== undefined) {
      payload.rol_responsable = datos.rolResponsable;
    }
    if (datos.rolesVse !== undefined) payload.roles_vse = datos.rolesVse;
    if (datos.orden !== undefined) payload.orden = datos.orden;

    const { data, error } = await db
      .from('item')
      .update(payload)
      .eq('id', id)
      .select(
        'id, apartado_id, codigo, enunciado, producto_esperado, rol_responsable, roles_vse, orden, apartado:apartado_id ( codigo, nombre, proceso )',
      )
      .maybeSingle<FilaItemDb>();

    if (error) {
      throw new ExternalServiceError(
        `Error al actualizar el ítem en Supabase: ${error.message}`,
      );
    }
    if (!data) {
      throw new NotFoundError(`No se encontró el ítem con id "${id}".`);
    }

    return this.mapearItem(data);
  }

  public async eliminarItem(id: string): Promise<void> {
    const db = createSupabaseDataClient(this.config);
    const { error } = await db.from('item').delete().eq('id', id);
    if (error) {
      throw new ExternalServiceError(
        `No se pudo eliminar el ítem en Supabase: ${error.message}`,
      );
    }
  }

  // ===========================================================================
  // 4. USUARIOS Y ROLES (SUPABASE AUTH + public.usuario + organizacion_usuario)
  // ===========================================================================
  public async listarUsuarios(): Promise<UsuarioAdminDetalle[]> {
    const db = createSupabaseDataClient(this.config);

    const { data: usuarios, error: userErr } = await db
      .from('usuario')
      .select('id, nombre, correo, rol, rol_vse_predeterminado, activo, created_at')
      .order('created_at', { ascending: true })
      .returns<FilaUsuarioDb[]>();

    if (userErr) {
      throw new ExternalServiceError(
        `Error al listar usuarios desde Supabase: ${userErr.message}`,
      );
    }

    const { data: asignaciones, error: asigErr } = await db
      .from('organizacion_usuario')
      .select('usuario_id, organizacion_id, roles_vse')
      .returns<FilaOrgUsuarioDb[]>();

    if (asigErr) {
      throw new ExternalServiceError(
        `Error al listar asignaciones de usuarios: ${asigErr.message}`,
      );
    }

    const orgsPorUsuario = new Map<string, AsignacionOrganizacionRol[]>();
    for (const fila of asignaciones ?? []) {
      const lista = orgsPorUsuario.get(fila.usuario_id) ?? [];
      lista.push({
        organizacionId: fila.organizacion_id,
        rolesVse: fila.roles_vse ?? [],
      });
      orgsPorUsuario.set(fila.usuario_id, lista);
    }

    return (usuarios ?? []).map((u) => ({
      id: u.id,
      nombre: u.nombre,
      correo: u.correo,
      rol: u.rol,
      rolVsePredeterminado: u.rol_vse_predeterminado,
      activo: u.activo,
      createdAt: u.created_at,
      organizaciones: orgsPorUsuario.get(u.id) ?? [],
    }));
  }

  public async crearUsuario(
    datos: CrearUsuarioAdminInput,
  ): Promise<UsuarioAdminDetalle> {
    const db = createSupabaseDataClient(this.config);

    const { data: authData, error: authErr } = await db.auth.admin.createUser({
      email: datos.correo,
      password: datos.password,
      email_confirm: true,
      user_metadata: {
        nombre: datos.nombre,
        rol: datos.rol,
        rol_vse_predeterminado: datos.rolVsePredeterminado ?? '',
      },
    });

    if (authErr || !authData.user) {
      throw new ExternalServiceError(
        `No se pudo crear la cuenta en Supabase Auth: ${authErr?.message ?? 'sin respuesta'}`,
      );
    }

    const userId = authData.user.id;

    const { error: upsertErr } = await db.from('usuario').upsert({
      id: userId,
      nombre: datos.nombre,
      correo: datos.correo,
      rol: datos.rol,
      rol_vse_predeterminado: datos.rolVsePredeterminado ?? null,
      password_hash: 'SUPABASE_AUTH_MANAGED',
      activo: true,
    });

    if (upsertErr) {
      throw new ExternalServiceError(
        `Error al sincronizar el perfil en public.usuario: ${upsertErr.message}`,
      );
    }

    if (datos.organizaciones && datos.organizaciones.length > 0) {
      await this.sincronizarAsignaciones(userId, datos.organizaciones);
    }

    const creados = await this.listarUsuarios();
    const encontrado = creados.find((u) => u.id === userId);
    if (!encontrado) {
      throw new ExternalServiceError('No se pudo recuperar el usuario recién creado.');
    }
    return encontrado;
  }

  public async actualizarUsuario(
    id: string,
    datos: ActualizarUsuarioAdminInput,
  ): Promise<UsuarioAdminDetalle> {
    const db = createSupabaseDataClient(this.config);

    if (datos.password) {
      const { error: pwdErr } = await db.auth.admin.updateUserById(id, {
        password: datos.password,
      });
      if (pwdErr) {
        throw new ExternalServiceError(
          `No se pudo actualizar la contraseña en Supabase Auth: ${pwdErr.message}`,
        );
      }
    }

    const payload: Record<string, unknown> = {};
    if (datos.nombre !== undefined) payload.nombre = datos.nombre;
    if (datos.rol !== undefined) payload.rol = datos.rol;
    if (datos.rolVsePredeterminado !== undefined) {
      payload.rol_vse_predeterminado = datos.rolVsePredeterminado;
    }
    if (datos.activo !== undefined) payload.activo = datos.activo;

    if (Object.keys(payload).length > 0) {
      const { data: updatedRow, error: updErr } = await db
        .from('usuario')
        .update(payload)
        .eq('id', id)
        .select('id')
        .maybeSingle<{ id: string }>();

      if (updErr) {
        throw new ExternalServiceError(
          `Error al actualizar usuario en Supabase: ${updErr.message}`,
        );
      }
      if (!updatedRow) {
        throw new NotFoundError(`No se encontró el usuario con id "${id}".`);
      }
    }

    if (datos.organizaciones !== undefined) {
      await this.sincronizarAsignaciones(id, datos.organizaciones);
    }

    const todos = await this.listarUsuarios();
    const encontrado = todos.find((u) => u.id === id);
    if (!encontrado) {
      throw new NotFoundError(`No se encontró el usuario con id "${id}".`);
    }
    return encontrado;
  }

  public async eliminarUsuario(id: string): Promise<void> {
    const db = createSupabaseDataClient(this.config);
    const { error: authDelErr } = await db.auth.admin.deleteUser(id);
    if (authDelErr) {
      // Si el usuario solo estaba en public.usuario, intentar eliminar fila directa
      const { error: dbDelErr } = await db.from('usuario').delete().eq('id', id);
      if (dbDelErr) {
        throw new ExternalServiceError(
          `No se pudo eliminar el usuario en Supabase: ${authDelErr.message}`,
        );
      }
    }
  }

  private async sincronizarAsignaciones(
    usuarioId: string,
    organizaciones: AsignacionOrganizacionRol[],
  ): Promise<void> {
    const db = createSupabaseDataClient(this.config);

    const { error: delErr } = await db
      .from('organizacion_usuario')
      .delete()
      .eq('usuario_id', usuarioId);

    if (delErr) {
      throw new ExternalServiceError(
        `Error al limpiar asignaciones previas del usuario: ${delErr.message}`,
      );
    }

    if (organizaciones.length === 0) return;

    const filas = organizaciones.map((o) => ({
      organizacion_id: o.organizacionId,
      usuario_id: usuarioId,
      roles_vse: o.rolesVse,
    }));

    const { error: insErr } = await db.from('organizacion_usuario').insert(filas);
    if (insErr) {
      throw new ExternalServiceError(
        `Error al registrar asignaciones por organización: ${insErr.message}`,
      );
    }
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

  private mapearItem(fila: FilaItemDb): ItemNormaCatalogo {
    const ap = Array.isArray(fila.apartado) ? fila.apartado[0] : fila.apartado;
    const apCodigo = ap?.codigo ?? 'VER';
    return {
      id: fila.id,
      apartadoId: fila.apartado_id,
      codigo: fila.codigo,
      enunciado: fila.enunciado,
      productoEsperado: fila.producto_esperado,
      rolResponsable: fila.rol_responsable,
      rolesVse: fila.roles_vse ?? [],
      apartadoCodigo: apCodigo,
      apartadoNombre: ap?.nombre ?? apCodigo,
      proceso: ap?.proceso ?? apCodigo.split('.')[0] ?? 'VER',
      orden: fila.orden,
    };
  }
}
