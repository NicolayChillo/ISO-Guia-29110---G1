import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  EstadoCicloEvaluacion,
  EstadoTrabajo,
  EvaluacionConDetalles,
  EvidenciaRegistroEntrada,
  ItemNormaCatalogo,
  RespuestaRegistroEntrada,
  ResultadoCumplimiento,
  RolVse,
  UsuarioPerfil,
  ValorRespuesta,
} from '../../domain/models/types';
import {
  IEvaluacionRepository,
  INormaRepository,
} from '../../domain/ports/repositories';
import {
  esAdministradorPlataforma,
  puedeCerrarYPublicarEvaluacion,
  usuarioPerteneceOrganizacion,
  usuarioTieneRolVseEnOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { CalculadoraCumplimiento } from '../../domain/services/CalculadoraCumplimiento';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

const VALORES_VALIDOS: ReadonlySet<string> = new Set(['C', 'P', 'NC', 'NA']);
const ROLES_VSE_VALIDOS: ReadonlySet<string> = new Set([
  'GP',
  'LT',
  'AN',
  'DIS',
  'PR',
  'ET',
  'CL',
]);
const ESTADOS_TRABAJO_VALIDOS: ReadonlySet<string> = new Set([
  'pendiente',
  'en_revision',
  'validacion_pendiente',
  'observado',
  'aprobado',
]);

export interface CrearEvaluacionInput {
  usuarioActual: UsuarioPerfil;
  body: Record<string, unknown>;
}

export interface CrearEvaluacionOutput {
  evaluacion: EvaluacionConDetalles;
  metricas: ResultadoCumplimiento;
}

export class CrearEvaluacionUseCase {
  constructor(
    private readonly evaluacionRepository: IEvaluacionRepository,
    private readonly normaRepository: INormaRepository,
    private readonly calculadora: CalculadoraCumplimiento,
  ) {}

  public async execute(input: CrearEvaluacionInput): Promise<CrearEvaluacionOutput> {
    this.asegurarPermisoEscritura(input.usuarioActual);

    const organizacionId = IdentificadorUuid.create(
      input.body.organizacion_id ?? input.body.organizacionId,
      'organizacion_id',
    ).getValue();

    const normaId = IdentificadorUuid.create(
      input.body.norma_id ?? input.body.normaId,
      'norma_id',
    ).getValue();

    const organizacion = await this.evaluacionRepository.obtenerOrganizacionPorId(organizacionId);
    if (!organizacion) {
      throw new NotFoundError(`No existe la organización con id "${organizacionId}".`);
    }

    this.asegurarAccesoOrganizacion(input.usuarioActual, organizacionId);

    const norma = await this.normaRepository.obtenerNormaPorId(normaId);
    if (!norma) {
      throw new NotFoundError(`No existe la norma con id "${normaId}".`);
    }

    const itemsNorma = await this.normaRepository.listarItemsPorNorma(normaId);
    const idsItemsValidos = new Set(itemsNorma.map((item) => item.id));
    const itemsPorId = new Map(itemsNorma.map((item) => [item.id, item]));

    const respuestasNormalizadas = this.normalizarRespuestas(
      input.body.respuestas,
      idsItemsValidos,
    );

    this.validarRolesAportantes(
      respuestasNormalizadas,
      itemsPorId,
      organizacionId,
      input.usuarioActual,
    );

    const totalItemsCalculo =
      itemsNorma.length > 0 ? itemsNorma.length : respuestasNormalizadas.length;

    const metricas = this.calculadora.calcular({
      totalItems: totalItemsCalculo,
      respuestas: respuestasNormalizadas,
    });

    const estadoCicloRaw = input.body.estado_ciclo ?? input.body.estadoCiclo;
    const estadoCiclo: EstadoCicloEvaluacion =
      estadoCicloRaw === 'cerrada' ? 'cerrada' : 'borrador';

    if (
      estadoCiclo === 'cerrada' &&
      !puedeCerrarYPublicarEvaluacion(input.usuarioActual, organizacionId)
    ) {
      throw new ForbiddenError(
        'Solo GP, LT o el administrador pueden cerrar y publicar un corte al Cliente (CL).',
      );
    }

    const observacionRaw =
      input.body.observacion_general ?? input.body.observacionGeneral;
    const observacionGeneral =
      typeof observacionRaw === 'string' ? observacionRaw.trim() : undefined;

    const evaluacion = await this.evaluacionRepository.crearEvaluacion({
      organizacionId,
      normaId,
      evaluadorId: input.usuarioActual.id,
      porcentaje: metricas.porcentaje,
      estado: metricas.estado,
      estadoCiclo,
      observacionGeneral,
      respuestas: respuestasNormalizadas,
    });

    return { evaluacion, metricas };
  }

  private asegurarPermisoEscritura(usuario: UsuarioPerfil): void {
    if (usuario.rol !== 'administrador' && usuario.rol !== 'evaluador') {
      throw new ForbiddenError(
        'Solo los usuarios con rol administrador o evaluador pueden registrar evaluaciones.',
      );
    }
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
        'No tiene acceso a la organización solicitada para registrar la evaluación.',
      );
    }
  }

  private validarRolesAportantes(
    respuestas: RespuestaRegistroEntrada[],
    itemsPorId: ReadonlyMap<string, ItemNormaCatalogo>,
    organizacionId: string,
    usuario: UsuarioPerfil,
  ): void {
    const esAdministrador = esAdministradorPlataforma(usuario);

    for (const respuesta of respuestas) {
      if (!respuesta.rolAportante) {
        continue;
      }

      const item = itemsPorId.get(respuesta.itemId);
      if (item && !item.rolesVse.includes(respuesta.rolAportante)) {
        throw new ForbiddenError(
          `El ítem "${item.codigo}" no permite el rol VSE "${respuesta.rolAportante}".`,
        );
      }

      if (
        !esAdministrador &&
        !usuarioTieneRolVseEnOrganizacion(
          usuario,
          organizacionId,
          respuesta.rolAportante,
        )
      ) {
        throw new ForbiddenError(
          `El usuario no tiene asignado el rol VSE "${respuesta.rolAportante}" en la organización indicada.`,
        );
      }
    }
  }

  private normalizarRespuestas(
    rawRespuestas: unknown,
    idsItemsValidos: ReadonlySet<string>,
  ): RespuestaRegistroEntrada[] {
    if (rawRespuestas === undefined || rawRespuestas === null) {
      return [];
    }

    if (!Array.isArray(rawRespuestas)) {
      throw new ValidationError('El campo "respuestas" debe ser un arreglo.');
    }

    const porItem = new Map<string, RespuestaRegistroEntrada>();

    for (const elemento of rawRespuestas) {
      if (typeof elemento !== 'object' || elemento === null) {
        throw new ValidationError('Cada respuesta debe ser un objeto válido.');
      }

      const registro = elemento as Record<string, unknown>;
      const itemId = IdentificadorUuid.create(
        registro.item_id ?? registro.itemId,
        'item_id',
      ).getValue();

      if (idsItemsValidos.size > 0 && !idsItemsValidos.has(itemId)) {
        throw new ValidationError(
          `El ítem "${itemId}" no pertenece a la norma seleccionada.`,
        );
      }

      const valor = this.validarValorRespuesta(registro.valor);
      const rolAportante = this.validarRolVse(
        registro.rol_aportante ?? registro.rolAportante,
      );
      const estadoTrabajo = this.validarEstadoTrabajo(
        registro.estado_trabajo ?? registro.estadoTrabajo,
      );

      const evidenciasRaw = Array.isArray(registro.evidencias)
        ? registro.evidencias
        : [];
      const evidencias: EvidenciaRegistroEntrada[] = [];
      for (const ev of evidenciasRaw) {
        if (typeof ev !== 'object' || ev === null) continue;
        const evObj = ev as Record<string, unknown>;
        const rutaEv = typeof evObj.ruta === 'string' ? evObj.ruta.trim() : '';
        if (!rutaEv) continue;
        const tipoEv = evObj.tipo === 'archivo' ? 'archivo' : 'enlace';
        if (tipoEv === 'enlace' && !/^https?:\/\//i.test(rutaEv)) continue;
        if (
          tipoEv === 'archivo' &&
          !/^(https?:\/\/|\/api\/evidencias\/archivos\/)/i.test(rutaEv)
        ) {
          continue;
        }
        const rolEvRaw = evObj.rol_autor ?? evObj.rolAutor;
        const rolEv =
          typeof rolEvRaw === 'string' && ROLES_VSE_VALIDOS.has(rolEvRaw.toUpperCase())
            ? (rolEvRaw.toUpperCase() as RolVse)
            : undefined;
        evidencias.push({
          tipo: tipoEv,
          ruta: rutaEv,
          descripcion: this.textoOpcional(evObj.descripcion),
          version: this.textoOpcional(evObj.version) ?? 'v1.0',
          nombreArchivo: this.textoOpcional(
            evObj.nombre_archivo ?? evObj.nombreArchivo,
          ),
          rolAutor: rolEv,
        });
      }

      porItem.set(itemId, {
        itemId,
        valor,
        estadoTrabajo,
        observacion: this.textoOpcional(registro.observacion),
        accionMejora: this.textoOpcional(
          registro.accion_mejora ?? registro.accionMejora,
        ),
        responsable: this.textoOpcional(registro.responsable),
        rolAportante,
        evidencias: evidencias.length > 0 ? evidencias : undefined,
      });
    }

    return Array.from(porItem.values());
  }

  private validarValorRespuesta(rawValor: unknown): ValorRespuesta | null {
    if (rawValor === null || rawValor === undefined || rawValor === '') {
      return null;
    }

    if (typeof rawValor !== 'string' || !VALORES_VALIDOS.has(rawValor.toUpperCase())) {
      throw new ValidationError(
        'El valor de respuesta debe ser uno de: C, P, NC, NA (o null si está pendiente).',
      );
    }

    return rawValor.toUpperCase() as ValorRespuesta;
  }

  private validarRolVse(rawRol: unknown): RolVse | undefined {
    if (rawRol === undefined || rawRol === null || rawRol === '') {
      return undefined;
    }

    if (typeof rawRol !== 'string' || !ROLES_VSE_VALIDOS.has(rawRol.toUpperCase())) {
      throw new ValidationError(
        'El rol VSE aportante debe ser uno de: GP, LT, AN, DIS, PR, ET, CL.',
      );
    }

    return rawRol.toUpperCase() as RolVse;
  }

  private validarEstadoTrabajo(rawEstado: unknown): EstadoTrabajo | undefined {
    if (rawEstado === undefined || rawEstado === null || rawEstado === '') {
      return undefined;
    }

    if (typeof rawEstado !== 'string' || !ESTADOS_TRABAJO_VALIDOS.has(rawEstado)) {
      throw new ValidationError(
        'El estado_trabajo debe ser uno de: pendiente, en_revision, validacion_pendiente, observado, aprobado.',
      );
    }

    return rawEstado as EstadoTrabajo;
  }

  private textoOpcional(valor: unknown): string | undefined {
    if (typeof valor !== 'string') return undefined;
    const limpio = valor.trim();
    return limpio.length > 0 ? limpio : undefined;
  }
}
