import { NextFunction, Request, Response } from 'express';
import {
  ForbiddenError,
  UnauthorizedError,
} from '../../domain/errors/DomainError';
import { RolPlataforma, UsuarioPerfil } from '../../domain/models/types';
import { IAuthGateway } from '../../domain/ports/repositories';
import {
  esAdministradorPlataforma,
  usuarioPerteneceOrganizacion,
} from '../../domain/services/AccesoOrganizacion';
import { IdentificadorUuid } from '../../domain/value-objects/IdentificadorUuid';

export interface AuthenticatedRequest extends Request {
  usuario?: UsuarioPerfil;
}

export function createRequireAuth(authGateway: IAuthGateway) {
  return async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError(
          'Se requiere encabezado Authorization con formato "Bearer <token>".',
        );
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new UnauthorizedError('El token Bearer proporcionado está vacío.');
      }

      req.usuario = await authGateway.verificarToken(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireRoles(...rolesPermitidos: RolPlataforma[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ): void => {
    if (!req.usuario) {
      next(new UnauthorizedError());
      return;
    }

    if (!rolesPermitidos.includes(req.usuario.rol)) {
      next(
        new ForbiddenError(
          `El rol "${req.usuario.rol}" no tiene permisos para ejecutar esta operación.`,
        ),
      );
      return;
    }

    next();
  };
}

function leerIdentificadorOrganizacion(
  req: AuthenticatedRequest,
  orgIdParamOrBody: string,
): unknown {
  const desdeRuta = req.params[orgIdParamOrBody];
  if (typeof desdeRuta === 'string' && desdeRuta.trim().length > 0) {
    return desdeRuta;
  }

  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const desdeBody = body[orgIdParamOrBody];
  if (desdeBody !== undefined && desdeBody !== null) {
    return desdeBody;
  }

  const claveCamel = orgIdParamOrBody.replace(
    /_([a-z])/g,
    (_coincidencia, letra: string) => letra.toUpperCase(),
  );
  return body[claveCamel];
}

/**
 * Verifica que el usuario autenticado pertenezca a la organización indicada.
 * El identificador puede venir en la ruta (por nombre de parámetro) o en el
 * cuerpo de la petición. Los administradores de plataforma siempre pasan.
 */
export function requireOrganizacionAccess(orgIdParamOrBody: string) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ): void => {
    try {
      if (!req.usuario) {
        throw new UnauthorizedError();
      }

      const organizacionId = IdentificadorUuid.create(
        leerIdentificadorOrganizacion(req, orgIdParamOrBody),
        orgIdParamOrBody,
      ).getValue();

      if (esAdministradorPlataforma(req.usuario)) {
        next();
        return;
      }

      if (!usuarioPerteneceOrganizacion(req.usuario, organizacionId)) {
        throw new ForbiddenError(
          'No tiene acceso a la organización solicitada.',
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
