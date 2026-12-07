import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  EnunciadoTrabajoCliente,
  OrganizacionResumen,
  UsuarioPerfil,
} from '../../domain/models/types';
import { IEvaluacionRepository } from '../../domain/ports/repositories';
import {
  esAdministradorPlataforma,
  usuarioPerteneceOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

export class GestionarOrganizacionesUseCase {
  constructor(private readonly evaluacionRepository: IEvaluacionRepository) {}

  public async listar(usuario: UsuarioPerfil): Promise<OrganizacionResumen[]> {
    if (this.evaluacionRepository.listarOrganizaciones) {
      return this.evaluacionRepository.listarOrganizaciones(usuario);
    }

    const resultado: OrganizacionResumen[] = [];
    for (const asignacion of usuario.organizaciones) {
      const org = await this.evaluacionRepository.obtenerOrganizacionPorId(
        asignacion.organizacionId,
      );
      if (org) resultado.push(org);
    }
    return resultado;
  }

  public async crear(
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<OrganizacionResumen> {
    if (usuario.rol !== 'administrador' && usuario.rol !== 'evaluador') {
      throw new ForbiddenError(
        'Solo administradores o evaluadores pueden registrar organizaciones.',
      );
    }

    const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
    if (nombre.length < 2) {
      throw new ValidationError(
        'El nombre de la organización debe tener al menos 2 caracteres.',
      );
    }

    const numeroPersonas = Number(body.numero_personas ?? body.numeroPersonas);
    if (!Number.isInteger(numeroPersonas) || numeroPersonas < 1 || numeroPersonas > 500) {
      throw new ValidationError(
        'El número de personas debe ser un entero positivo válido.',
      );
    }

    const perfilObjetivo =
      typeof (body.perfil_objetivo ?? body.perfilObjetivo) === 'string'
        ? String(body.perfil_objetivo ?? body.perfilObjetivo).trim()
        : '';
    if (!perfilObjetivo) {
      throw new ValidationError(
        'Debe indicar el perfil objetivo (p. ej., Perfil Básico).',
      );
    }

    const descripcion =
      typeof body.descripcion === 'string' && body.descripcion.trim().length > 0
        ? body.descripcion.trim()
        : undefined;

    if (!this.evaluacionRepository.crearOrganizacion) {
      throw new ValidationError(
        'El repositorio actual no soporta la creación de organizaciones.',
      );
    }

    return this.evaluacionRepository.crearOrganizacion({
      nombre,
      numeroPersonas,
      perfilObjetivo,
      descripcion,
      creadorUsuarioId: usuario.id,
    });
  }

  public async guardarEnunciadoTrabajo(
    rawOrganizacionId: unknown,
    usuario: UsuarioPerfil,
    body: Record<string, unknown>,
  ): Promise<OrganizacionResumen> {
    const organizacionId = IdentificadorUuid.create(
      rawOrganizacionId,
      'organizacion_id',
    ).getValue();

    const organizacion =
      await this.evaluacionRepository.obtenerOrganizacionPorId(organizacionId);
    if (!organizacion) {
      throw new NotFoundError(
        `No existe la organización con id "${organizacionId}".`,
      );
    }

    if (
      !esAdministradorPlataforma(usuario) &&
      !usuarioPerteneceOrganizacion(usuario, organizacionId)
    ) {
      throw new ForbiddenError(
        'No tiene permiso para enviar el Enunciado del Trabajo de esta organización.',
      );
    }

    const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : '';
    if (titulo.length < 3) {
      throw new ValidationError(
        'El título del Enunciado del Trabajo debe tener al menos 3 caracteres.',
      );
    }

    const descripcion =
      typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
    if (descripcion.length < 10) {
      throw new ValidationError(
        'Describe el alcance o necesidad del proyecto en al menos 10 caracteres.',
      );
    }

    const criteriosRaw =
      body.criterios_aceptacion ?? body.criteriosAceptacion;
    const criteriosAceptacion =
      typeof criteriosRaw === 'string' && criteriosRaw.trim()
        ? criteriosRaw.trim()
        : null;

    const archivoRutaRaw = body.archivo_ruta ?? body.archivoRuta;
    let archivoRuta: string | null = null;
    if (typeof archivoRutaRaw === 'string' && archivoRutaRaw.trim()) {
      const ruta = archivoRutaRaw.trim();
      if (!/^(https?:\/\/|\/api\/evidencias\/archivos\/)/i.test(ruta)) {
        throw new ValidationError(
          'La ruta del documento adjunto debe ser una URL válida o un archivo cargado.',
        );
      }
      archivoRuta = ruta;
    }

    const archivoNombreRaw = body.archivo_nombre ?? body.archivoNombre;
    const archivoNombre =
      typeof archivoNombreRaw === 'string' && archivoNombreRaw.trim()
        ? archivoNombreRaw.trim()
        : null;

    if (!this.evaluacionRepository.guardarEnunciadoTrabajo) {
      throw new ValidationError(
        'El repositorio actual no soporta registrar el Enunciado del Trabajo.',
      );
    }

    const enunciado: EnunciadoTrabajoCliente = {
      titulo,
      descripcion,
      criteriosAceptacion,
      archivoRuta,
      archivoNombre,
      enviadoPor: usuario.nombre,
      enviadoPorCorreo: usuario.correo,
      fechaEnvio: new Date().toISOString(),
    };

    return this.evaluacionRepository.guardarEnunciadoTrabajo(
      organizacionId,
      enunciado,
    );
  }
}
