import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { AdministrarPlataformaUseCase } from '../application/use-cases/AdministrarPlataformaUseCase';
import { CalcularCumplimientoUseCase } from '../application/use-cases/CalcularCumplimientoUseCase';
import { CrearEvaluacionUseCase } from '../application/use-cases/CrearEvaluacionUseCase';
import { ExportarReporteUseCase } from '../application/use-cases/ExportarReporteUseCase';
import { GestionarCatalogoUseCase } from '../application/use-cases/GestionarCatalogoUseCase';
import { GestionarEvaluacionesUseCase } from '../application/use-cases/GestionarEvaluacionesUseCase';
import { GestionarOrganizacionesUseCase } from '../application/use-cases/GestionarOrganizacionesUseCase';
import { ListarNormasUseCase } from '../application/use-cases/ListarNormasUseCase';
import { LoginUseCase } from '../application/use-cases/LoginUseCase';
import { ObtenerTableroUseCase } from '../application/use-cases/ObtenerTableroUseCase';
import {
  IAdminRepository,
  IAuthGateway,
  IEvaluacionRepository,
  INormaRepository,
} from '../domain/ports/repositories';
import { CalculadoraCumplimiento } from '../domain/services/CalculadoraCumplimiento';
import { LocalSeedStore } from '../infrastructure/local/LocalSeedStore';
import { CsvReportGenerator } from '../infrastructure/reportes/CsvReportGenerator';
import { ExcelReportGenerator } from '../infrastructure/reportes/ExcelReportGenerator';
import { EvidenciaStorageService } from '../infrastructure/storage/EvidenciaStorageService';
import { loadEnvConfig } from '../infrastructure/supabase/env';
import { SupabaseAdminRepository } from '../infrastructure/supabase/SupabaseAdminRepository';
import { SupabaseAuthGateway } from '../infrastructure/supabase/SupabaseAuthGateway';
import { SupabaseEvaluacionRepository } from '../infrastructure/supabase/SupabaseEvaluacionRepository';
import { SupabaseNormaRepository } from '../infrastructure/supabase/SupabaseNormaRepository';
import { errorHandler } from './middlewares/errorHandler';
import { createApiRouter } from './routes/apiRouter';

export interface AppDependencies {
  authGateway: IAuthGateway;
  normaRepository: INormaRepository;
  evaluacionRepository: IEvaluacionRepository;
  adminRepository: IAdminRepository;
  evidenciaStorageService: EvidenciaStorageService;
}

export function createApp(overrides: Partial<AppDependencies> = {}): Express {
  const envConfig = loadEnvConfig();

  const localStore =
    envConfig.dataSource === 'local' &&
    (!overrides.authGateway ||
      !overrides.normaRepository ||
      !overrides.evaluacionRepository ||
      !overrides.adminRepository)
      ? new LocalSeedStore()
      : null;

  const authGateway =
    overrides.authGateway ?? localStore ?? new SupabaseAuthGateway(envConfig);
  const normaRepository =
    overrides.normaRepository ?? localStore ?? new SupabaseNormaRepository(envConfig);
  const evaluacionRepository =
    overrides.evaluacionRepository ??
    localStore ??
    new SupabaseEvaluacionRepository(envConfig);
  const adminRepository =
    overrides.adminRepository ?? localStore ?? new SupabaseAdminRepository(envConfig);

  const calculadora = new CalculadoraCumplimiento();

  const loginUseCase = new LoginUseCase(authGateway);
  const listarNormasUseCase = new ListarNormasUseCase(normaRepository);
  const gestionarCatalogoUseCase = new GestionarCatalogoUseCase(normaRepository);
  const administrarPlataformaUseCase = new AdministrarPlataformaUseCase(
    adminRepository,
  );
  const gestionarOrganizacionesUseCase = new GestionarOrganizacionesUseCase(
    evaluacionRepository,
  );
  const gestionarEvaluacionesUseCase = new GestionarEvaluacionesUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
  );
  const crearEvaluacionUseCase = new CrearEvaluacionUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
  );
  const obtenerTableroUseCase = new ObtenerTableroUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
  );
  const calcularCumplimientoUseCase = new CalcularCumplimientoUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
  );
  const generadorXlsx = new ExcelReportGenerator();
  const generadorCsv = new CsvReportGenerator();
  const exportarReporteUseCase = new ExportarReporteUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
    generadorXlsx,
    generadorCsv,
  );
  const evidenciaStorageService =
    overrides.evidenciaStorageService ?? new EvidenciaStorageService(envConfig);

  const app = express();
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || envConfig.corsOrigin === '*') {
          cb(null, true);
          return;
        }
        const allowed = envConfig.corsOrigin
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);
        const esLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
        if (allowed.includes(origin) || esLocal) {
          cb(null, true);
          return;
        }
        cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '8mb' }));

  const router = createApiRouter({
    authGateway,
    loginUseCase,
    listarNormasUseCase,
    gestionarCatalogoUseCase,
    administrarPlataformaUseCase,
    gestionarOrganizacionesUseCase,
    gestionarEvaluacionesUseCase,
    crearEvaluacionUseCase,
    obtenerTableroUseCase,
    calcularCumplimientoUseCase,
    exportarReporteUseCase,
    evidenciaStorageService,
    dataSourceMode: envConfig.dataSource,
  });

  // Montaje bajo /api y en raíz para compatibilidad total con pruebas y clientes
  app.use('/api', router);

  // Servir frontend estático si existe en ../frontend (permite abrir la app directo en http://localhost:4000)
  const frontendDir = path.resolve(__dirname, '../../../frontend');
  if (fs.existsSync(frontendDir)) {
    app.use(express.static(frontendDir));
  }

  app.use('/', router);

  app.use((req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
      },
    });
  });

  app.use(errorHandler);

  return app;
}
