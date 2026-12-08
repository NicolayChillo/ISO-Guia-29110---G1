import { NextFunction, Request, Response } from 'express';
import {
  ForbiddenError,
  UnauthorizedError,
} from '../../domain/errors/DomainError';
import { RolPlataforma, UsuarioPerfil } from '../../domain/models/types';
import { IAuthGateway } from '../../domain/ports/repositories';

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
