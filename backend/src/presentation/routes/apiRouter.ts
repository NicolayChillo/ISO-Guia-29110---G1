import { NextFunction, Request, Response, Router } from 'express';
import { CalcularCumplimientoUseCase } from '../../application/use-cases/CalcularCumplimientoUseCase';
import { CrearEvaluacionUseCase } from '../../application/use-cases/CrearEvaluacionUseCase';
import { ExportarReporteUseCase } from '../../application/use-cases/ExportarReporteUseCase';
import { GestionarCatalogoUseCase } from '../../application/use-cases/GestionarCatalogoUseCase';
import { GestionarEvaluacionesUseCase } from '../../application/use-cases/GestionarEvaluacionesUseCase';
import { GestionarOrganizacionesUseCase } from '../../application/use-cases/GestionarOrganizacionesUseCase';
import { ListarNormasUseCase } from '../../application/use-cases/ListarNormasUseCase';
import { LoginUseCase } from '../../application/use-cases/LoginUseCase';
import { ObtenerTableroUseCase } from '../../application/use-cases/ObtenerTableroUseCase';
import { UnauthorizedError } from '../../domain/errors/DomainError';
import { IAuthGateway } from '../../domain/ports/repositories';
import {
  AuthenticatedRequest,
  createRequireAuth,
  requireOrganizacionAccess,
  requireRoles,
} from '../middlewares/authMiddleware';

export interface RouterDependencies {
  authGateway: IAuthGateway;
  loginUseCase: LoginUseCase;
  listarNormasUseCase: ListarNormasUseCase;
  gestionarCatalogoUseCase: GestionarCatalogoUseCase;
  gestionarOrganizacionesUseCase: GestionarOrganizacionesUseCase;
  gestionarEvaluacionesUseCase: GestionarEvaluacionesUseCase;
  crearEvaluacionUseCase: CrearEvaluacionUseCase;
  obtenerTableroUseCase: ObtenerTableroUseCase;
  calcularCumplimientoUseCase: CalcularCumplimientoUseCase;
  exportarReporteUseCase: ExportarReporteUseCase;
  dataSourceMode?: 'supabase' | 'local';
}

export function createApiRouter(deps: RouterDependencies): Router {
  const router = Router();
  const requireAuth = createRequireAuth(deps.authGateway);

  // Estado de salud de la API
  router.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'iso-guia-29110-backend',
      dataSource: deps.dataSourceMode ?? 'supabase',
      timestamp: new Date().toISOString(),
    });
  });

  // 0. GET /familias - Familias de normas registradas (extensibilidad 4.1)
  router.get(
    '/familias',
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const familias = await deps.gestionarCatalogoUseCase.listarFamilias();
        res.status(200).json({ total: familias.length, familias });
      } catch (error) {
        next(error);
      }
    },
  );

  // 1. GET /normas - Catálogo de normas ISO/IEC 29110 (M1, M2, M3)
  router.get(
    '/normas',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const normas = await deps.listarNormasUseCase.execute({
          familiaId: req.query.familia_id ?? req.query.familiaId,
          tipo: req.query.tipo,
          busqueda: req.query.q ?? req.query.busqueda,
        });

        res.status(200).json({
          total: normas.length,
          normas,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // 1b. GET /normas/:id - Ficha completa de una norma (M2, M3)
  router.get(
    '/normas/:id',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const detalle = await deps.gestionarCatalogoUseCase.obtenerNormaDetalle(
          req.params.id,
        );
        res.status(200).json(detalle);
      } catch (error) {
        next(error);
      }
    },
  );

  // 1c. GET /normas/:id/items - Checklist de apartados e ítems por norma (M4)
  router.get(
    '/normas/:id/items',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const datos = await deps.gestionarCatalogoUseCase.listarItemsDeNorma(
          req.params.id,
        );
        res.status(200).json(datos);
      } catch (error) {
        next(error);
      }
    },
  );

  // 2b. GET /me - Perfil autenticado vigente
  router.get(
    '/me',
    requireAuth,
    (req: AuthenticatedRequest, res: Response): void => {
      res.status(200).json({ usuario: req.usuario });
    },
  );

  // 2c. GET /organizaciones y POST /organizaciones (RF-05)
  router.get(
    '/organizaciones',
    requireAuth,
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const organizaciones = await deps.gestionarOrganizacionesUseCase.listar(
          req.usuario,
        );
        res.status(200).json({ total: organizaciones.length, organizaciones });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/organizaciones',
    requireAuth,
    requireRoles('administrador', 'evaluador'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const organizacion = await deps.gestionarOrganizacionesUseCase.crear(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ organizacion });
      } catch (error) {
        next(error);
      }
    },
  );

  // 2. POST /login - Autenticación contra Supabase Auth + perfil de roles (RNF-03)
  router.post(
    '/login',
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const sesion = await deps.loginUseCase.execute(
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json(sesion);
      } catch (error) {
        next(error);
      }
    },
  );

  // 3. POST /evaluaciones - Registro y cálculo de evaluación (M4, RF-07..10)
  router.post(
    '/evaluaciones',
    requireAuth,
    requireRoles('administrador', 'evaluador'),
    requireOrganizacionAccess('organizacion_id'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) {
          throw new UnauthorizedError();
        }

        const resultado = await deps.crearEvaluacionUseCase.execute({
          usuarioActual: req.usuario,
          body: (req.body ?? {}) as Record<string, unknown>,
        });

        res.status(201).json(resultado);
      } catch (error) {
        next(error);
      }
    },
  );

  // 3b. GET /evaluaciones?organizacion_id=... - Historial de evaluaciones (RF-14)
  router.get(
    '/evaluaciones',
    requireAuth,
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const evaluaciones =
          await deps.gestionarEvaluacionesUseCase.listarPorOrganizacion(
            req.query.organizacion_id ?? req.query.organizacionId,
            req.query.norma_id ?? req.query.normaId,
            req.usuario,
          );
        res.status(200).json({ total: evaluaciones.length, evaluaciones });
      } catch (error) {
        next(error);
      }
    },
  );

  // 3c. GET /evaluaciones/:id - Detalle de una evaluación para M4/M5
  router.get(
    '/evaluaciones/:id',
    requireAuth,
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const resultado = await deps.gestionarEvaluacionesUseCase.obtenerPorId(
          req.params.id,
          req.usuario,
        );
        res.status(200).json(resultado);
      } catch (error) {
        next(error);
      }
    },
  );

  // 3d. PUT /evaluaciones/:id - Actualizar borrador/cierre de evaluación (M4)
  router.put(
    '/evaluaciones/:id',
    requireAuth,
    requireRoles('administrador', 'evaluador'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const resultado = await deps.gestionarEvaluacionesUseCase.actualizar(
          req.params.id,
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json(resultado);
      } catch (error) {
        next(error);
      }
    },
  );

  // 3e. POST /evaluaciones/:id/evidencias - Adjuntar evidencia a respuesta (RF-08)
  router.post(
    '/evaluaciones/:id/evidencias',
    requireAuth,
    requireRoles('administrador', 'evaluador'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const evidencia = await deps.gestionarEvaluacionesUseCase.adjuntarEvidencia(
          req.params.id,
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ evidencia });
      } catch (error) {
        next(error);
      }
    },
  );

  // 4. GET /tablero/:id - Tablero de cumplimiento por organización, norma, proceso y brechas (M5, RF-09..12)
  router.get(
    '/tablero/:id',
    requireAuth,
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) {
          throw new UnauthorizedError();
        }

        const tablero = await deps.obtenerTableroUseCase.execute(
          req.params.id,
          req.usuario,
        );
        res.status(200).json(tablero);
      } catch (error) {
        next(error);
      }
    },
  );

  // 5. GET /evaluaciones/:id/cumplimiento - Métricas oficiales de una evaluación (M5)
  router.get(
    '/evaluaciones/:id/cumplimiento',
    requireAuth,
    requireRoles('administrador', 'evaluador', 'consultor'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) {
          throw new UnauthorizedError();
        }

        const resultado = await deps.calcularCumplimientoUseCase.execute({
          evaluacionId: req.params.id,
          usuarioActual: req.usuario,
        });

        res.status(200).json(resultado);
      } catch (error) {
        next(error);
      }
    },
  );

  // 6. GET /reportes/:evaluacionId/exportar - Exportación XLSX/CSV (M6)
  router.get(
    '/reportes/:evaluacionId/exportar',
    requireAuth,
    requireRoles('administrador', 'evaluador', 'consultor'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) {
          throw new UnauthorizedError();
        }

        const resultado = await deps.exportarReporteUseCase.execute({
          evaluacionId: req.params.evaluacionId,
          formato: req.query.formato,
          usuarioActual: req.usuario,
        });

        res.setHeader('Content-Type', resultado.contentType);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${resultado.filename}"`,
        );
        res.status(200).send(resultado.buffer);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
