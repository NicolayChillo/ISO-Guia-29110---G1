import {
  ForbiddenError,
  ValidationError,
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
  UsuarioPerfil,
} from '../../domain/models/types';
import { IAdminRepository } from '../../domain/ports/repositories';
import { esAdministradorPlataforma } from '../../domain/services/AccesoOrganizacion';
import { Email } from '../../domain/value-objects/Email';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

const TIPOS_NORMA: ReadonlySet<string> = new Set([
  'vision_general',
  'perfiles',
  'evaluacion_certificacion',
  'guias',
]);

const TIPOS_ACCESO: ReadonlySet<string> = new Set([
  'gratuito',
  'catalogo_iso',
  'de_pago',
  'institucional',
  'verificar',
]);

const ROLES_PLATAFORMA: ReadonlySet<string> = new Set([
  'administrador',
  'evaluador',
  'consultor',
]);

const ROLES_VSE: ReadonlySet<string> = new Set([
  'GP',
  'LT',
  'AN',
  'DIS',
  'PR',
  'ET',
  'CL',
]);

export class AdministrarPlataformaUseCase {
  constructor(private readonly adminRepository: IAdminRepository) {}

  private exigirAdmin(usuario: UsuarioPerfil): void {
    if (!esAdministradorPlataforma(usuario)) {
      throw new ForbiddenError(
        'Acceso restringido: solo el rol administrador puede gestionar el catálogo y los usuarios (M7 · RF-15).',
      );
    }
  }

  private exigirTexto(valor: unknown, campo: string, minLen = 2): string {
    if (typeof valor !== 'string' || valor.trim().length < minLen) {
      throw new ValidationError(
        `El campo "${campo}" es obligatorio y debe tener al menos ${minLen} caracteres.`,
      );
    }
    return valor.trim();
  }

  private textoOpcional(valor: unknown): string | null | undefined {
    if (valor === undefined) return undefined;
    if (valor === null) return null;
    if (typeof valor !== 'string') {
      throw new ValidationError('Se esperaba una cadena de texto.');
    }
    const limpio = valor.trim();
    return limpio.length > 0 ? limpio : null;
  }

  private numeroOrden(valor: unknown, porDefecto = 1): number {
    if (valor === undefined || valor === null || valor === '') return porDefecto;
    const num = Number(valor);
    if (!Number.isInteger(num) || num < 1) {
      throw new ValidationError('El campo "orden" debe ser un número entero positivo.');
    }
    return num;
  }

  private parseRolesVse(raw: unknown): RolVse[] {
    if (!Array.isArray(raw)) return [];
    const roles: RolVse[] = [];
    for (const r of raw) {
      if (typeof r !== 'string') continue;
      const upper = r.trim().toUpperCase();
      if (!ROLES_VSE.has(upper)) {
        throw new ValidationError(
          `Rol VSE inválido "${r}". Valores permitidos: GP, LT, AN, DIS, PR, ET, CL.`,
        );
      }
      if (!roles.includes(upper as RolVse)) {
        roles.push(upper as RolVse);
      }
    }
    return roles;
  }

  private parseUrlOficial(raw: unknown): string {
    const url = this.exigirTexto(raw, 'enlace_oficial', 8);
    if (!/^https?:\/\/\S+$/i.test(url)) {
      throw new ValidationError(
        'El campo "enlace_oficial" debe ser una URL válida que inicie con http:// o https://.',
      );
    }
    return url;
  }

  // ===========================================================================
  // 1. FAMILIAS (EXTENSIBILIDAD § 4.1)
  // ===========================================================================
  public async crearFamilia(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<FamiliaCatalogo> {
    this.exigirAdmin(usuario);
    const datos: GuardarFamiliaInput = {
      codigo: this.exigirTexto(body.codigo, 'codigo', 2),
      nombre: this.exigirTexto(body.nombre, 'nombre', 3),
      descripcion: this.textoOpcional(body.descripcion) ?? null,
    };
    return this.adminRepository.crearFamilia(datos);
  }

  public async actualizarFamilia(
    usuario: UsuarioPerfil,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<FamiliaCatalogo> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'familia_id').getValue();
    const cambios: Partial<GuardarFamiliaInput> = {};

    if (body.codigo !== undefined) {
      cambios.codigo = this.exigirTexto(body.codigo, 'codigo', 2);
    }
    if (body.nombre !== undefined) {
      cambios.nombre = this.exigirTexto(body.nombre, 'nombre', 3);
    }
    if (body.descripcion !== undefined) {
      cambios.descripcion = this.textoOpcional(body.descripcion) ?? null;
    }

    return this.adminRepository.actualizarFamilia(id, cambios);
  }

  public async eliminarFamilia(
    usuario: UsuarioPerfil,
    rawId: unknown,
  ): Promise<void> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'familia_id').getValue();
    await this.adminRepository.eliminarFamilia(id);
  }

  // ===========================================================================
  // 2. NORMAS (M2 / M3 / M7)
  // ===========================================================================
  public async crearNorma(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<NormaCatalogo> {
    this.exigirAdmin(usuario);
    const familiaId = IdentificadorUuid.create(
      body.familia_id ?? body.familiaId,
      'familia_id',
    ).getValue();

    const tipoRaw = this.exigirTexto(body.tipo, 'tipo', 3);
    if (!TIPOS_NORMA.has(tipoRaw)) {
      throw new ValidationError(
        'El campo "tipo" debe ser uno de: vision_general, perfiles, evaluacion_certificacion, guias.',
      );
    }

    const tipoAccesoRaw = this.exigirTexto(
      body.tipo_acceso ?? body.tipoAcceso ?? 'catalogo_iso',
      'tipo_acceso',
      3,
    );
    if (!TIPOS_ACCESO.has(tipoAccesoRaw)) {
      throw new ValidationError(
        'El campo "tipo_acceso" debe ser uno de: gratuito, catalogo_iso, de_pago, institucional, verificar.',
      );
    }

    const datos: GuardarNormaInput = {
      familiaId,
      codigo: this.exigirTexto(body.codigo, 'codigo', 2),
      titulo: this.exigirTexto(body.titulo, 'titulo', 3),
      edicion: this.exigirTexto(body.edicion, 'edicion', 2),
      tipo: tipoRaw as TipoDocumentoNorma,
      proposito: this.textoOpcional(body.proposito) ?? null,
      audiencia: this.exigirTexto(body.audiencia, 'audiencia', 3),
      introduccion: this.exigirTexto(body.introduccion, 'introduccion', 5),
      contenidoPrincipal:
        this.textoOpcional(body.contenido_principal ?? body.contenidoPrincipal) ?? null,
      perfilesRelacionados:
        this.textoOpcional(body.perfiles_relacionados ?? body.perfilesRelacionados) ?? null,
      normasVinculadas:
        this.textoOpcional(body.normas_vinculadas ?? body.normasVinculadas) ?? null,
      fuentesConsultadas:
        this.textoOpcional(body.fuentes_consultadas ?? body.fuentesConsultadas) ?? null,
      enlaceOficial: this.parseUrlOficial(body.enlace_oficial ?? body.enlaceOficial),
      tipoAcceso: tipoAccesoRaw as TipoAccesoNorma,
      orden: this.numeroOrden(body.orden, 1),
    };

    return this.adminRepository.crearNorma(datos);
  }

  public async actualizarNorma(
    usuario: UsuarioPerfil,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<NormaCatalogo> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'norma_id').getValue();
    const cambios: Partial<GuardarNormaInput> = {};

    if (body.familia_id !== undefined || body.familiaId !== undefined) {
      cambios.familiaId = IdentificadorUuid.create(
        body.familia_id ?? body.familiaId,
        'familia_id',
      ).getValue();
    }
    if (body.codigo !== undefined) {
      cambios.codigo = this.exigirTexto(body.codigo, 'codigo', 2);
    }
    if (body.titulo !== undefined) {
      cambios.titulo = this.exigirTexto(body.titulo, 'titulo', 3);
    }
    if (body.edicion !== undefined) {
      cambios.edicion = this.exigirTexto(body.edicion, 'edicion', 2);
    }
    if (body.tipo !== undefined) {
      const tipoRaw = this.exigirTexto(body.tipo, 'tipo', 3);
      if (!TIPOS_NORMA.has(tipoRaw)) {
        throw new ValidationError(
          'El campo "tipo" debe ser uno de: vision_general, perfiles, evaluacion_certificacion, guias.',
        );
      }
      cambios.tipo = tipoRaw as TipoDocumentoNorma;
    }
    if (body.proposito !== undefined) {
      cambios.proposito = this.textoOpcional(body.proposito) ?? null;
    }
    if (body.audiencia !== undefined) {
      cambios.audiencia = this.exigirTexto(body.audiencia, 'audiencia', 3);
    }
    if (body.introduccion !== undefined) {
      cambios.introduccion = this.exigirTexto(body.introduccion, 'introduccion', 5);
    }
    if (body.contenido_principal !== undefined || body.contenidoPrincipal !== undefined) {
      cambios.contenidoPrincipal =
        this.textoOpcional(body.contenido_principal ?? body.contenidoPrincipal) ?? null;
    }
    if (body.perfiles_relacionados !== undefined || body.perfilesRelacionados !== undefined) {
      cambios.perfilesRelacionados =
        this.textoOpcional(body.perfiles_relacionados ?? body.perfilesRelacionados) ?? null;
    }
    if (body.normas_vinculadas !== undefined || body.normasVinculadas !== undefined) {
      cambios.normasVinculadas =
        this.textoOpcional(body.normas_vinculadas ?? body.normasVinculadas) ?? null;
    }
    if (body.fuentes_consultadas !== undefined || body.fuentesConsultadas !== undefined) {
      cambios.fuentesConsultadas =
        this.textoOpcional(body.fuentes_consultadas ?? body.fuentesConsultadas) ?? null;
    }
    if (body.enlace_oficial !== undefined || body.enlaceOficial !== undefined) {
      cambios.enlaceOficial = this.parseUrlOficial(
        body.enlace_oficial ?? body.enlaceOficial,
      );
    }
    if (body.tipo_acceso !== undefined || body.tipoAcceso !== undefined) {
      const acc = this.exigirTexto(
        body.tipo_acceso ?? body.tipoAcceso,
        'tipo_acceso',
        3,
      );
      if (!TIPOS_ACCESO.has(acc)) {
        throw new ValidationError(
          'El campo "tipo_acceso" debe ser uno de: gratuito, catalogo_iso, de_pago, institucional, verificar.',
        );
      }
      cambios.tipoAcceso = acc as TipoAccesoNorma;
    }
    if (body.orden !== undefined) {
      cambios.orden = this.numeroOrden(body.orden, 1);
    }

    return this.adminRepository.actualizarNorma(id, cambios);
  }

  public async eliminarNorma(
    usuario: UsuarioPerfil,
    rawId: unknown,
  ): Promise<void> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'norma_id').getValue();
    await this.adminRepository.eliminarNorma(id);
  }

  // ===========================================================================
  // 3. APARTADOS E ÍTEMS (M4 / M7)
  // ===========================================================================
  public async listarApartadosPorNorma(
    usuario: UsuarioPerfil,
    rawNormaId: unknown,
  ): Promise<ApartadoCatalogo[]> {
    this.exigirAdmin(usuario);
    const normaId = IdentificadorUuid.create(rawNormaId, 'norma_id').getValue();
    return this.adminRepository.listarApartadosPorNorma(normaId);
  }

  public async crearApartado(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<ApartadoCatalogo> {
    this.exigirAdmin(usuario);
    const normaId = IdentificadorUuid.create(
      body.norma_id ?? body.normaId,
      'norma_id',
    ).getValue();
    const codigo = this.exigirTexto(body.codigo, 'codigo', 1);
    const procesoRaw = this.textoOpcional(body.proceso);

    const datos: GuardarApartadoInput = {
      normaId,
      codigo,
      proceso: procesoRaw ?? codigo.split('.')[0] ?? 'VER',
      nombre: this.exigirTexto(body.nombre, 'nombre', 2),
      descripcion: this.textoOpcional(body.descripcion) ?? null,
      orden: this.numeroOrden(body.orden, 1),
    };
    return this.adminRepository.crearApartado(datos);
  }

  public async actualizarApartado(
    usuario: UsuarioPerfil,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<ApartadoCatalogo> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'apartado_id').getValue();
    const cambios: Partial<GuardarApartadoInput> = {};

    if (body.codigo !== undefined) {
      cambios.codigo = this.exigirTexto(body.codigo, 'codigo', 1);
    }
    if (body.proceso !== undefined) {
      cambios.proceso = this.textoOpcional(body.proceso) ?? null;
    }
    if (body.nombre !== undefined) {
      cambios.nombre = this.exigirTexto(body.nombre, 'nombre', 2);
    }
    if (body.descripcion !== undefined) {
      cambios.descripcion = this.textoOpcional(body.descripcion) ?? null;
    }
    if (body.orden !== undefined) {
      cambios.orden = this.numeroOrden(body.orden, 1);
    }

    return this.adminRepository.actualizarApartado(id, cambios);
  }

  public async eliminarApartado(
    usuario: UsuarioPerfil,
    rawId: unknown,
  ): Promise<void> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'apartado_id').getValue();
    await this.adminRepository.eliminarApartado(id);
  }

  public async crearItem(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<ItemNormaCatalogo> {
    this.exigirAdmin(usuario);
    const apartadoId = IdentificadorUuid.create(
      body.apartado_id ?? body.apartadoId,
      'apartado_id',
    ).getValue();

    let rolesVse = this.parseRolesVse(body.roles_vse ?? body.rolesVse);
    const rolRespInput = this.textoOpcional(
      body.rol_responsable ?? body.rolResponsable,
    );

    if (rolesVse.length === 0 && rolRespInput) {
      const inferidos = rolRespInput
        .split(/[,;/\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter((s) => ROLES_VSE.has(s)) as RolVse[];
      rolesVse = Array.from(new Set(inferidos));
    }

    if (rolesVse.length === 0) {
      rolesVse = ['GP'];
    }

    const rolResponsable = rolRespInput ?? rolesVse.join(', ');

    const datos: GuardarItemInput = {
      apartadoId,
      codigo: this.exigirTexto(body.codigo, 'codigo', 2),
      enunciado: this.exigirTexto(body.enunciado, 'enunciado', 5),
      productoEsperado:
        this.textoOpcional(body.producto_esperado ?? body.productoEsperado) ?? null,
      rolResponsable,
      rolesVse,
      orden: this.numeroOrden(body.orden, 1),
    };

    return this.adminRepository.crearItem(datos);
  }

  public async actualizarItem(
    usuario: UsuarioPerfil,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<ItemNormaCatalogo> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'item_id').getValue();
    const cambios: Partial<GuardarItemInput> = {};

    if (body.apartado_id !== undefined || body.apartadoId !== undefined) {
      cambios.apartadoId = IdentificadorUuid.create(
        body.apartado_id ?? body.apartadoId,
        'apartado_id',
      ).getValue();
    }
    if (body.codigo !== undefined) {
      cambios.codigo = this.exigirTexto(body.codigo, 'codigo', 2);
    }
    if (body.enunciado !== undefined) {
      cambios.enunciado = this.exigirTexto(body.enunciado, 'enunciado', 5);
    }
    if (body.producto_esperado !== undefined || body.productoEsperado !== undefined) {
      cambios.productoEsperado =
        this.textoOpcional(body.producto_esperado ?? body.productoEsperado) ?? null;
    }
    if (body.roles_vse !== undefined || body.rolesVse !== undefined) {
      const roles = this.parseRolesVse(body.roles_vse ?? body.rolesVse);
      if (roles.length === 0) {
        throw new ValidationError('El ítem debe tener al menos un rol VSE asignado.');
      }
      cambios.rolesVse = roles;
      if (body.rol_responsable === undefined && body.rolResponsable === undefined) {
        cambios.rolResponsable = roles.join(', ');
      }
    }
    if (body.rol_responsable !== undefined || body.rolResponsable !== undefined) {
      cambios.rolResponsable = this.exigirTexto(
        body.rol_responsable ?? body.rolResponsable,
        'rol_responsable',
        2,
      );
    }
    if (body.orden !== undefined) {
      cambios.orden = this.numeroOrden(body.orden, 1);
    }

    return this.adminRepository.actualizarItem(id, cambios);
  }

  public async eliminarItem(
    usuario: UsuarioPerfil,
    rawId: unknown,
  ): Promise<void> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'item_id').getValue();
    await this.adminRepository.eliminarItem(id);
  }

  // ===========================================================================
  // 4. USUARIOS Y CONTROL DE ACCESO POR ROL (RNF-03 / RF-15)
  // ===========================================================================
  public async listarUsuarios(usuario: UsuarioPerfil): Promise<UsuarioAdminDetalle[]> {
    this.exigirAdmin(usuario);
    return this.adminRepository.listarUsuarios();
  }

  public async crearUsuario(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<UsuarioAdminDetalle> {
    this.exigirAdmin(usuario);
    const correo = Email.create(body.correo ?? body.email).getValue();
    const nombre = this.exigirTexto(body.nombre, 'nombre', 2);
    const password = this.exigirTexto(body.password, 'password', 6);

    const rolRaw = this.exigirTexto(body.rol ?? 'evaluador', 'rol', 3).toLowerCase();
    if (!ROLES_PLATAFORMA.has(rolRaw)) {
      throw new ValidationError(
        'El rol debe ser uno de: administrador, evaluador, consultor.',
      );
    }

    const rolVseRaw = this.textoOpcional(
      body.rol_vse_predeterminado ?? body.rolVsePredeterminado,
    );
    let rolVsePredeterminado: RolVse | null = null;
    if (rolVseRaw) {
      const upper = rolVseRaw.toUpperCase();
      if (!ROLES_VSE.has(upper)) {
        throw new ValidationError(
          'El rol_vse_predeterminado debe ser uno de: GP, LT, AN, DIS, PR, ET, CL.',
        );
      }
      rolVsePredeterminado = upper as RolVse;
    }

    const organizaciones = this.parseAsignacionesOrganizacion(body.organizaciones);

    const datos: CrearUsuarioAdminInput = {
      nombre,
      correo,
      password,
      rol: rolRaw as RolPlataforma,
      rolVsePredeterminado,
      organizaciones,
    };

    return this.adminRepository.crearUsuario(datos);
  }

  public async actualizarUsuario(
    usuario: UsuarioPerfil,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<UsuarioAdminDetalle> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'usuario_id').getValue();
    const cambios: ActualizarUsuarioAdminInput = {};

    if (body.nombre !== undefined) {
      cambios.nombre = this.exigirTexto(body.nombre, 'nombre', 2);
    }
    if (body.password !== undefined && body.password !== '') {
      cambios.password = this.exigirTexto(body.password, 'password', 6);
    }
    if (body.rol !== undefined) {
      const rolRaw = this.exigirTexto(body.rol, 'rol', 3).toLowerCase();
      if (!ROLES_PLATAFORMA.has(rolRaw)) {
        throw new ValidationError(
          'El rol debe ser uno de: administrador, evaluador, consultor.',
        );
      }
      if (id === usuario.id && rolRaw !== 'administrador') {
        throw new ValidationError(
          'No puedes quitarte a ti mismo el rol de administrador en la sesión activa.',
        );
      }
      cambios.rol = rolRaw as RolPlataforma;
    }
    if (
      body.rol_vse_predeterminado !== undefined ||
      body.rolVsePredeterminado !== undefined
    ) {
      const rawVse = this.textoOpcional(
        body.rol_vse_predeterminado ?? body.rolVsePredeterminado,
      );
      if (!rawVse) {
        cambios.rolVsePredeterminado = null;
      } else {
        const upper = rawVse.toUpperCase();
        if (!ROLES_VSE.has(upper)) {
          throw new ValidationError(
            'El rol_vse_predeterminado debe ser uno de: GP, LT, AN, DIS, PR, ET, CL.',
          );
        }
        cambios.rolVsePredeterminado = upper as RolVse;
      }
    }
    if (body.activo !== undefined) {
      const activo = Boolean(body.activo);
      if (id === usuario.id && !activo) {
        throw new ValidationError(
          'No puedes desactivar tu propia cuenta de administrador.',
        );
      }
      cambios.activo = activo;
    }
    if (body.organizaciones !== undefined) {
      cambios.organizaciones = this.parseAsignacionesOrganizacion(body.organizaciones);
    }

    return this.adminRepository.actualizarUsuario(id, cambios);
  }

  public async eliminarUsuario(
    usuario: UsuarioPerfil,
    rawId: unknown,
  ): Promise<void> {
    this.exigirAdmin(usuario);
    const id = IdentificadorUuid.create(rawId, 'usuario_id').getValue();
    if (id === usuario.id) {
      throw new ValidationError(
        'No puedes eliminar tu propia cuenta de administrador activa.',
      );
    }
    await this.adminRepository.eliminarUsuario(id);
  }

  private parseAsignacionesOrganizacion(raw: unknown): AsignacionOrganizacionRol[] {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) {
      throw new ValidationError('El campo "organizaciones" debe ser un arreglo.');
    }

    const resultado: AsignacionOrganizacionRol[] = [];
    for (const item of raw) {
      if (typeof item !== 'object' || item === null) continue;
      const obj = item as Record<string, unknown>;
      const organizacionId = IdentificadorUuid.create(
        obj.organizacion_id ?? obj.organizacionId,
        'organizacion_id',
      ).getValue();
      const rolesVse = this.parseRolesVse(obj.roles_vse ?? obj.rolesVse);
      resultado.push({ organizacionId, rolesVse });
    }
    return resultado;
  }
}
