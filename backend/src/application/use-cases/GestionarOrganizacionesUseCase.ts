import {
  ForbiddenError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  OrganizacionResumen,
  UsuarioPerfil,
} from '../../domain/models/types';
import { IEvaluacionRepository } from '../../domain/ports/repositories';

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
}
