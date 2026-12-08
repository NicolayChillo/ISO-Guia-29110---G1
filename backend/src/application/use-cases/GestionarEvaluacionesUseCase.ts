import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  EstadoCicloEvaluacion,
  EstadoTrabajo,
  EvaluacionConDetalles,
  EvidenciaDetalle,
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
  esConsultorCliente,
  puedeCerrarYPublicarEvaluacion,
  usuarioPerteneceOrganizacion,
  usuarioTieneRolVseEnOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { CalculadoraCumplimiento } from '../../domain/services/CalculadoraCumplimiento';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

const VALORES_VALIDOS = new Set(['C', 'P', 'NC', 'NA']);
const ROLES_VSE_VALIDOS = new Set(['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL']);
const ESTADOS_TRABAJO_VALIDOS = new Set([
  'pendiente',
  'en_revision',
  'validacion_pendiente',
  'observado',
  'aprobado',
]);

export class GestionarEvaluacionesUseCase {
  constructor(
    private readonly evaluacionRepository: IEvaluacionRepository,
    private readonly normaRepository: INormaRepository,
    private readonly calculadora: CalculadoraCumplimiento,
  ) {}

  public async listarPorOrganizacion(
    rawOrganizacionId: unknown,
    rawNormaId: unknown,
    usuario: UsuarioPerfil,
  ): Promise<EvaluacionConDetalles[]> {
    const organizacionId = IdentificadorUuid.create(
      rawOrganizacionId,
      'organizacion_id',
    ).getValue();

    if (
      !esAdministradorPlataforma(usuario) &&
      !usuarioPerteneceOrganizacion(usuario, organizacionId)
    ) {
      throw new ForbiddenError('No tiene acceso a la organización solicitada.');
    }

    const evaluaciones =
      await this.evaluacionRepository.listarEvaluacionesPorOrganizacion(organizacionId);

    const visibles = esConsultorCliente(usuario)
      ? evaluaciones.filter((ev) => ev.estadoCiclo === 'cerrada')
      : evaluaciones;

    if (rawNormaId !== undefined && rawNormaId !== null && rawNormaId !== '') {
      const normaId = IdentificadorUuid.create(rawNormaId, 'norma_id').getValue();
      return visibles.filter((ev) => ev.normaId === normaId);
    }

    return visibles;
  }

  public async obtenerPorId(
    rawEvaluacionId: unknown,
    usuario: UsuarioPerfil,
  ): Promise<{
    evaluacion: EvaluacionConDetalles;
    metricas: ResultadoCumplimiento;
  }> {
    const evaluacionId = IdentificadorUuid.create(rawEvaluacionId, 'id').getValue();
    const evaluacion = await this.evaluacionRepository.obtenerEvaluacionPorId(evaluacionId);
    if (!evaluacion) {
      throw new NotFoundError(`No existe la evaluación con id "${evaluacionId}".`);
    }

    if (
      !esAdministradorPlataforma(usuario) &&
      !usuarioPerteneceOrganizacion(usuario, evaluacion.organizacionId)
    ) {
      throw new ForbiddenError('No tiene acceso a la evaluación solicitada.');
    }

    if (esConsultorCliente(usuario) && evaluacion.estadoCiclo !== 'cerrada') {
      throw new ForbiddenError(
        'El cliente (CL) solo puede consultar entregas publicadas (estado cerrada).',
      );
    }

    const items = await this.normaRepository.listarItemsPorNorma(evaluacion.normaId);
    const totalItems = items.length > 0 ? items.length : evaluacion.respuestas.length;
    const metricas = this.calculadora.calcular({
      totalItems,
      respuestas: evaluacion.respuestas,
    });

    return { evaluacion, metricas };
  }

  public async actualizar(
    rawEvaluacionId: unknown,
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<{
    evaluacion: EvaluacionConDetalles;
    metricas: ResultadoCumplimiento;
  }> {
    if (usuario.rol !== 'administrador' && usuario.rol !== 'evaluador') {
      throw new ForbiddenError(
        'Solo administradores o evaluadores pueden actualizar evaluaciones.',
      );
    }

    if (!this.evaluacionRepository.actualizarEvaluacion) {
      throw new ValidationError(
        'El repositorio actual no soporta actualización de evaluaciones.',
      );
    }

    const evaluacionId = IdentificadorUuid.create(rawEvaluacionId, 'id').getValue();
    const existente = await this.evaluacionRepository.obtenerEvaluacionPorId(evaluacionId);
    if (!existente) {
      throw new NotFoundError(`No existe la evaluación con id "${evaluacionId}".`);
    }

    if (
      !esAdministradorPlataforma(usuario) &&
      !usuarioPerteneceOrganizacion(usuario, existente.organizacionId)
    ) {
      throw new ForbiddenError('No tiene acceso a la organización de esta evaluación.');
    }

    const itemsNorma = await this.normaRepository.listarItemsPorNorma(existente.normaId);
    const itemsPorId = new Map<string, ItemNormaCatalogo>(
      itemsNorma.map((i) => [i.id, i]),
    );

    const respuestasNuevas = this.normalizarRespuestas(body.respuestas, itemsPorId);
    const existentesPorItem = new Map(existente.respuestas.map((r) => [r.itemId, r]));
    const respuestasModificadas = respuestasNuevas.filter((nueva) => {
      const prev = existentesPorItem.get(nueva.itemId);
      if (!prev) return true;
      const tieneEvidenciasNuevas = Array.isArray(nueva.evidencias) && nueva.evidencias.length > 0;
      if (tieneEvidenciasNuevas) return true;
      const cambioValor = prev.valor !== nueva.valor;
      const cambioEstado =
        nueva.estadoTrabajo !== undefined && nueva.estadoTrabajo !== prev.estadoTrabajo;
      const cambioObs = (prev.observacion ?? '') !== (nueva.observacion ?? '');
      const cambioAccion = (prev.accionMejora ?? '') !== (nueva.accionMejora ?? '');
      const cambioResp =
        nueva.responsable !== undefined && nueva.responsable !== (prev.responsable ?? '');
      const cambioRol =
        nueva.rolAportante !== undefined && nueva.rolAportante !== (prev.rolAportante ?? undefined);
      return (
        cambioValor || cambioEstado || cambioObs || cambioAccion || cambioResp || cambioRol
      );
    });

    this.validarRoles(respuestasModificadas, itemsPorId, existente.organizacionId, usuario);

    const combinadas = new Map<string, RespuestaRegistroEntrada>();
    for (const r of existente.respuestas) {
      combinadas.set(r.itemId, {
        itemId: r.itemId,
        valor: r.valor,
        estadoTrabajo: r.estadoTrabajo,
        observacion: r.observacion ?? undefined,
        accionMejora: r.accionMejora ?? undefined,
        responsable: r.responsable ?? undefined,
        rolAportante: r.rolAportante ?? undefined,
      });
    }
    for (const r of respuestasModificadas) {
      combinadas.set(r.itemId, r);
    }

    const listaFinal = Array.from(combinadas.values());
    const totalItems = itemsNorma.length > 0 ? itemsNorma.length : listaFinal.length;
    const metricas = this.calculadora.calcular({
      totalItems,
      respuestas: listaFinal,
    });

    const estadoCicloRaw = body.estado_ciclo ?? body.estadoCiclo;
    const estadoCiclo: EstadoCicloEvaluacion =
      estadoCicloRaw === 'cerrada'
        ? 'cerrada'
        : estadoCicloRaw === 'borrador'
          ? 'borrador'
          : existente.estadoCiclo;

    if (
      estadoCicloRaw === 'cerrada' &&
      !puedeCerrarYPublicarEvaluacion(usuario, existente.organizacionId)
    ) {
      throw new ForbiddenError(
        'Solo GP, LT o el administrador pueden cerrar y publicar un corte al Cliente (CL).',
      );
    }

    const obsRaw = body.observacion_general ?? body.observacionGeneral;
    const observacionGeneral =
      typeof obsRaw === 'string'
        ? obsRaw.trim()
        : (existente.observacionGeneral ?? undefined);

    const evaluacion = await this.evaluacionRepository.actualizarEvaluacion({
      evaluacionId,
      porcentaje: metricas.porcentaje,
      estado: metricas.estado,
      estadoCiclo,
      observacionGeneral,
      respuestas: respuestasModificadas,
    });

    return { evaluacion, metricas };
  }

  public async adjuntarEvidencia(
    rawEvaluacionId: unknown,
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<EvidenciaDetalle> {
    if (usuario.rol !== 'administrador' && usuario.rol !== 'evaluador') {
      throw new ForbiddenError(
        'Solo administradores o evaluadores pueden adjuntar evidencias.',
      );
    }
    if (!this.evaluacionRepository.registrarEvidencia) {
      throw new ValidationError(
        'El repositorio actual no soporta registro de evidencias.',
      );
    }

    const evaluacionId = IdentificadorUuid.create(rawEvaluacionId, 'id').getValue();
    const evaluacion = await this.evaluacionRepository.obtenerEvaluacionPorId(evaluacionId);
    if (!evaluacion) {
      throw new NotFoundError(`No existe la evaluación con id "${evaluacionId}".`);
    }
    if (
      !esAdministradorPlataforma(usuario) &&
      !usuarioPerteneceOrganizacion(usuario, evaluacion.organizacionId)
    ) {
      throw new ForbiddenError('No tiene acceso a esta evaluación.');
    }

    const respuestaId = IdentificadorUuid.create(
      body.respuesta_id ?? body.respuestaId,
      'respuesta_id',
    ).getValue();

    const existeRespuesta = evaluacion.respuestas.some((r) => r.id === respuestaId);
    if (!existeRespuesta) {
      throw new NotFoundError(
        'La respuesta indicada no pertenece a la evaluación seleccionada.',
      );
    }

    const tipo = body.tipo === 'archivo' ? 'archivo' : 'enlace';
    const ruta = typeof body.ruta === 'string' ? body.ruta.trim() : '';
    if (!ruta) {
      throw new ValidationError('Debe indicar la ruta o URL de la evidencia.');
    }
    if (tipo === 'enlace' && !/^https?:\/\//i.test(ruta)) {
      throw new ValidationError(
        'El enlace de evidencia debe comenzar con http:// o https://.',
      );
    }
    if (
      tipo === 'archivo' &&
      !/^(https?:\/\/|\/api\/evidencias\/archivos\/)/i.test(ruta)
    ) {
      throw new ValidationError(
        'La ruta del archivo de evidencia debe ser una URL válida o un archivo cargado en el servidor.',
      );
    }

    const rolRaw = body.rol_autor ?? body.rolAutor;
    const rolAutor =
      typeof rolRaw === 'string' && ROLES_VSE_VALIDOS.has(rolRaw.toUpperCase())
        ? (rolRaw.toUpperCase() as RolVse)
        : undefined;

    const entrada: EvidenciaRegistroEntrada = {
      tipo,
      ruta,
      descripcion:
        typeof body.descripcion === 'string' ? body.descripcion.trim() : undefined,
      version:
        typeof body.version === 'string' && body.version.trim()
          ? body.version.trim()
          : 'v1.0',
      nombreArchivo:
        typeof (body.nombre_archivo ?? body.nombreArchivo) === 'string'
          ? String(body.nombre_archivo ?? body.nombreArchivo).trim()
          : undefined,
      rolAutor,
    };

    return this.evaluacionRepository.registrarEvidencia(
      respuestaId,
      entrada,
      usuario.id,
    );
  }

  private normalizarRespuestas(
    rawRespuestas: unknown,
    itemsPorId: ReadonlyMap<string, ItemNormaCatalogo>,
  ): RespuestaRegistroEntrada[] {
    if (rawRespuestas === undefined || rawRespuestas === null) return [];
    if (!Array.isArray(rawRespuestas)) {
      throw new ValidationError('El campo "respuestas" debe ser un arreglo.');
    }

    const resultado: RespuestaRegistroEntrada[] = [];
    for (const elem of rawRespuestas) {
      if (typeof elem !== 'object' || elem === null) {
        throw new ValidationError('Cada respuesta debe ser un objeto válido.');
      }
      const reg = elem as Record<string, unknown>;
      const itemId = IdentificadorUuid.create(
        reg.item_id ?? reg.itemId,
        'item_id',
      ).getValue();

      if (itemsPorId.size > 0 && !itemsPorId.has(itemId)) {
        throw new ValidationError(`El ítem "${itemId}" no pertenece a la norma.`);
      }

      const rawValor = reg.valor;
      let valor: ValorRespuesta | null = null;
      if (rawValor !== null && rawValor !== undefined && rawValor !== '') {
        if (typeof rawValor !== 'string' || !VALORES_VALIDOS.has(rawValor.toUpperCase())) {
          throw new ValidationError('Valor de respuesta inválido (use C, P, NC, NA).');
        }
        valor = rawValor.toUpperCase() as ValorRespuesta;
      }

      const rawRol = reg.rol_aportante ?? reg.rolAportante;
      let rolAportante: RolVse | undefined;
      if (typeof rawRol === 'string' && rawRol.trim()) {
        if (!ROLES_VSE_VALIDOS.has(rawRol.toUpperCase())) {
          throw new ValidationError('Rol VSE aportante inválido.');
        }
        rolAportante = rawRol.toUpperCase() as RolVse;
      }

      const rawEstado = reg.estado_trabajo ?? reg.estadoTrabajo;
      let estadoTrabajo: EstadoTrabajo | undefined;
      if (typeof rawEstado === 'string' && rawEstado.trim()) {
        if (!ESTADOS_TRABAJO_VALIDOS.has(rawEstado)) {
          throw new ValidationError('Estado de trabajo inválido.');
        }
        estadoTrabajo = rawEstado as EstadoTrabajo;
      }

      const evidenciasRaw = Array.isArray(reg.evidencias) ? reg.evidencias : [];
      const evidencias: EvidenciaRegistroEntrada[] = [];
      for (const ev of evidenciasRaw) {
        if (typeof ev !== 'object' || ev === null) continue;
        const evObj = ev as Record<string, unknown>;
        const rutaEv = typeof evObj.ruta === 'string' ? evObj.ruta.trim() : '';
        if (!rutaEv) continue;
        const tipoEv = evObj.tipo === 'archivo' ? 'archivo' : 'enlace';
        if (
          tipoEv === 'enlace' &&
          !/^https?:\/\//i.test(rutaEv)
        ) {
          continue;
        }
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
          descripcion:
            typeof evObj.descripcion === 'string' && evObj.descripcion.trim()
              ? evObj.descripcion.trim()
              : undefined,
          version:
            typeof evObj.version === 'string' && evObj.version.trim()
              ? evObj.version.trim()
              : 'v1.0',
          nombreArchivo:
            typeof (evObj.nombre_archivo ?? evObj.nombreArchivo) === 'string' &&
            String(evObj.nombre_archivo ?? evObj.nombreArchivo).trim()
              ? String(evObj.nombre_archivo ?? evObj.nombreArchivo).trim()
              : undefined,
          rolAutor: rolEv,
        });
      }

      resultado.push({
        itemId,
        valor,
        estadoTrabajo,
        observacion:
          typeof reg.observacion === 'string' && reg.observacion.trim()
            ? reg.observacion.trim()
            : undefined,
        accionMejora:
          typeof (reg.accion_mejora ?? reg.accionMejora) === 'string' &&
          String(reg.accion_mejora ?? reg.accionMejora).trim()
            ? String(reg.accion_mejora ?? reg.accionMejora).trim()
            : undefined,
        responsable:
          typeof reg.responsable === 'string' && reg.responsable.trim()
            ? reg.responsable.trim()
            : undefined,
        rolAportante,
        evidencias: evidencias.length > 0 ? evidencias : undefined,
      });
    }
    return resultado;
  }

  private validarRoles(
    respuestas: RespuestaRegistroEntrada[],
    itemsPorId: ReadonlyMap<string, ItemNormaCatalogo>,
    organizacionId: string,
    usuario: UsuarioPerfil,
  ): void {
    const esAdmin = esAdministradorPlataforma(usuario);
    for (const r of respuestas) {
      if (!r.rolAportante) continue;
      const item = itemsPorId.get(r.itemId);
      if (item && !item.rolesVse.includes(r.rolAportante)) {
        throw new ForbiddenError(
          `El ítem "${item.codigo}" no permite el rol VSE "${r.rolAportante}".`,
        );
      }
      if (
        !esAdmin &&
        !usuarioTieneRolVseEnOrganizacion(usuario, organizacionId, r.rolAportante)
      ) {
        throw new ForbiddenError(
          `El usuario no tiene asignado el rol VSE "${r.rolAportante}" en esta organización.`,
        );
      }
    }
  }
}
