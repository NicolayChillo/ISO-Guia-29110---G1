import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import { CalcularCumplimientoUseCase } from '../application/use-cases/CalcularCumplimientoUseCase';
import { CrearEvaluacionUseCase } from '../application/use-cases/CrearEvaluacionUseCase';
import { ExportarReporteUseCase } from '../application/use-cases/ExportarReporteUseCase';
import { ListarNormasUseCase } from '../application/use-cases/ListarNormasUseCase';
import { LoginUseCase } from '../application/use-cases/LoginUseCase';
import { ObtenerTableroUseCase } from '../application/use-cases/ObtenerTableroUseCase';
import {
  IAuthGateway,
  IEvaluacionRepository,
  INormaRepository,
} from '../domain/ports/repositories';
import { CalculadoraCumplimiento } from '../domain/services/CalculadoraCumplimiento';
import { CsvReportGenerator } from '../infrastructure/reportes/CsvReportGenerator';
import { ExcelReportGenerator } from '../infrastructure/reportes/ExcelReportGenerator';
import { loadEnvConfig } from '../infrastructure/supabase/env';
import { SupabaseAuthGateway } from '../infrastructure/supabase/SupabaseAuthGateway';
import { SupabaseEvaluacionRepository } from '../infrastructure/supabase/SupabaseEvaluacionRepository';
import { SupabaseNormaRepository } from '../infrastructure/supabase/SupabaseNormaRepository';
import { errorHandler } from './middlewares/errorHandler';
import { createApiRouter } from './routes/apiRouter';

export interface AppDependencies {
  authGateway: IAuthGateway;
  normaRepository: INormaRepository;
  evaluacionRepository: IEvaluacionRepository;
}

export function createApp(overrides: Partial<AppDependencies> = {}): Express {
  const envConfig = loadEnvConfig();

  const authGateway = overrides.authGateway ?? new SupabaseAuthGateway(envConfig);
  const normaRepository =
    overrides.normaRepository ?? new SupabaseNormaRepository(envConfig);
  const evaluacionRepository =
    overrides.evaluacionRepository ?? new SupabaseEvaluacionRepository(envConfig);

  const calculadora = new CalculadoraCumplimiento();

  const loginUseCase = new LoginUseCase(authGateway);
  const listarNormasUseCase = new ListarNormasUseCase(normaRepository);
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

  const app = express();
  app.use(
    cors({
      origin: envConfig.corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  const router = createApiRouter({
    authGateway,
    loginUseCase,
    listarNormasUseCase,
    crearEvaluacionUseCase,
    obtenerTableroUseCase,
    calcularCumplimientoUseCase,
    exportarReporteUseCase,
  });

  // Montaje en raíz (GET /normas, POST /login, POST /evaluaciones, GET /tablero/:id,
  // GET /reportes/:evaluacionId/exportar) y bajo /api para integración flexible
  // con el frontend.
  app.use('/', router);
  app.use('/api', router);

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
