import { NextFunction, Request, Response, Router } from 'express';
import { AdministrarPlataformaUseCase } from '../../application/use-cases/AdministrarPlataformaUseCase';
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
import { EvidenciaStorageService } from '../../infrastructure/storage/EvidenciaStorageService';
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
  administrarPlataformaUseCase: AdministrarPlataformaUseCase;
  gestionarOrganizacionesUseCase: GestionarOrganizacionesUseCase;
  gestionarEvaluacionesUseCase: GestionarEvaluacionesUseCase;
  crearEvaluacionUseCase: CrearEvaluacionUseCase;
  obtenerTableroUseCase: ObtenerTableroUseCase;
  calcularCumplimientoUseCase: CalcularCumplimientoUseCase;
  exportarReporteUseCase: ExportarReporteUseCase;
  evidenciaStorageService?: EvidenciaStorageService;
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

  // 2d. POST /organizaciones/:id/enunciado - Entrega del Enunciado del Trabajo (SOW) por el Cliente (CL) o equipo
  router.post(
    '/organizaciones/:id/enunciado',
    requireAuth,
    requireRoles('administrador', 'evaluador', 'consultor'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const body = { ...((req.body ?? {}) as Record<string, unknown>) };

        const archivoBase64 = body.archivo_base64 ?? body.archivoBase64;
        const archivoNombre = body.archivo_nombre ?? body.archivoNombre;
        if (
          typeof archivoBase64 === 'string' &&
          archivoBase64.trim() &&
          typeof archivoNombre === 'string' &&
          archivoNombre.trim() &&
          deps.evidenciaStorageService
        ) {
          const guardado = await deps.evidenciaStorageService.guardarArchivo({
            nombreArchivo: archivoNombre.trim(),
            mimeType:
              typeof (body.archivo_mime ?? body.archivoMime) === 'string'
                ? String(body.archivo_mime ?? body.archivoMime)
                : undefined,
            contenidoBase64: archivoBase64,
            organizacionId: req.params.id,
          });
          body.archivo_ruta = guardado.ruta;
          body.archivo_nombre = guardado.nombreArchivo;
        }

        const organizacion =
          await deps.gestionarOrganizacionesUseCase.guardarEnunciadoTrabajo(
            req.params.id,
            req.usuario,
            body,
          );
        res.status(200).json({ organizacion });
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

  // 3f. POST /evidencias/archivo y GET /evidencias/archivos/:archivoId (RF-08 archivos físicos)
  router.post(
    '/evidencias/archivo',
    requireAuth,
    requireRoles('administrador', 'evaluador'),
    async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction,
    ): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        if (!deps.evidenciaStorageService) {
          res.status(501).json({
            error: {
              code: 'STORAGE_UNAVAILABLE',
              message: 'El servicio de carga de archivos no está habilitado.',
            },
          });
          return;
        }
        const body = (req.body ?? {}) as Record<string, unknown>;
        const archivo = await deps.evidenciaStorageService.guardarArchivo({
          nombreArchivo: String(
            body.nombre_archivo ?? body.nombreArchivo ?? '',
          ),
          mimeType:
            typeof (body.mime_type ?? body.mimeType) === 'string'
              ? String(body.mime_type ?? body.mimeType)
              : undefined,
          contenidoBase64: String(
            body.contenido_base64 ?? body.contenidoBase64 ?? '',
          ),
          organizacionId:
            typeof (body.organizacion_id ?? body.organizacionId) === 'string'
              ? String(body.organizacion_id ?? body.organizacionId)
              : undefined,
        });
        res.status(201).json({ archivo });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/evidencias/archivos/:archivoId',
    (req: Request, res: Response, next: NextFunction): void => {
      try {
        if (!deps.evidenciaStorageService) {
          res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: 'Archivo de evidencia no disponible.',
            },
          });
          return;
        }
        const archivo = deps.evidenciaStorageService.obtenerArchivoLocal(
          req.params.archivoId ?? '',
        );
        const safeDispositionName = archivo.nombreArchivo.replace(/"/g, '');
        res.setHeader('Content-Type', archivo.mimeType);
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${safeDispositionName}"`,
        );
        res.status(200).send(archivo.buffer);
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

  // ===========================================================================
  // 7. MÓDULO M7 — ADMINISTRACIÓN DE CATÁLOGO Y USUARIOS (RF-15 · ISO-11)
  //    Protegido estrictamente para rol 'administrador'
  // ===========================================================================
  const adminGuard = [requireAuth, requireRoles('administrador')];

  // --- Familias (Extensibilidad § 4.1) ---
  router.post(
    '/admin/familias',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const familia = await deps.administrarPlataformaUseCase.crearFamilia(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ familia });
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/admin/familias/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const familia = await deps.administrarPlataformaUseCase.actualizarFamilia(
          req.usuario,
          req.params.id,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json({ familia });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/admin/familias/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        await deps.administrarPlataformaUseCase.eliminarFamilia(
          req.usuario,
          req.params.id,
        );
        res.status(200).json({ deleted: true, id: req.params.id });
      } catch (error) {
        next(error);
      }
    },
  );

  // --- Normas ---
  router.post(
    '/admin/normas',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const norma = await deps.administrarPlataformaUseCase.crearNorma(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ norma });
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/admin/normas/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const norma = await deps.administrarPlataformaUseCase.actualizarNorma(
          req.usuario,
          req.params.id,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json({ norma });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/admin/normas/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        await deps.administrarPlataformaUseCase.eliminarNorma(
          req.usuario,
          req.params.id,
        );
        res.status(200).json({ deleted: true, id: req.params.id });
      } catch (error) {
        next(error);
      }
    },
  );

  // --- Apartados ---
  router.get(
    '/admin/normas/:normaId/apartados',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const apartados =
          await deps.administrarPlataformaUseCase.listarApartadosPorNorma(
            req.usuario,
            req.params.normaId,
          );
        res.status(200).json({ total: apartados.length, apartados });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/admin/apartados',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const apartado = await deps.administrarPlataformaUseCase.crearApartado(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ apartado });
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/admin/apartados/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const apartado = await deps.administrarPlataformaUseCase.actualizarApartado(
          req.usuario,
          req.params.id,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json({ apartado });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/admin/apartados/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        await deps.administrarPlataformaUseCase.eliminarApartado(
          req.usuario,
          req.params.id,
        );
        res.status(200).json({ deleted: true, id: req.params.id });
      } catch (error) {
        next(error);
      }
    },
  );

  // --- Ítems de verificación ---
  router.post(
    '/admin/items',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const item = await deps.administrarPlataformaUseCase.crearItem(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ item });
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/admin/items/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const item = await deps.administrarPlataformaUseCase.actualizarItem(
          req.usuario,
          req.params.id,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json({ item });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/admin/items/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        await deps.administrarPlataformaUseCase.eliminarItem(
          req.usuario,
          req.params.id,
        );
        res.status(200).json({ deleted: true, id: req.params.id });
      } catch (error) {
        next(error);
      }
    },
  );

  // --- Usuarios y roles ---
  router.get(
    '/admin/usuarios',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const usuarios = await deps.administrarPlataformaUseCase.listarUsuarios(
          req.usuario,
        );
        res.status(200).json({ total: usuarios.length, usuarios });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/admin/usuarios',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const usuario = await deps.administrarPlataformaUseCase.crearUsuario(
          req.usuario,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(201).json({ usuario });
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/admin/usuarios/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        const usuario = await deps.administrarPlataformaUseCase.actualizarUsuario(
          req.usuario,
          req.params.id,
          (req.body ?? {}) as Record<string, unknown>,
        );
        res.status(200).json({ usuario });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/admin/usuarios/:id',
    ...adminGuard,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.usuario) throw new UnauthorizedError();
        await deps.administrarPlataformaUseCase.eliminarUsuario(
          req.usuario,
          req.params.id,
        );
        res.status(200).json({ deleted: true, id: req.params.id });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
