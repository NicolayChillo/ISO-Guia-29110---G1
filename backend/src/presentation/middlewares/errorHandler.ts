import { NextFunction, Request, Response } from 'express';
import { DomainError } from '../../domain/errors/DomainError';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof DomainError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  const mensaje =
    err instanceof Error ? err.message : 'Error interno inesperado en el servidor.';

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: mensaje,
    },
  });
}
