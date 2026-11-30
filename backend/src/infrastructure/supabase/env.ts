import dotenv from 'dotenv';
import { ExternalServiceError } from '../../domain/errors/DomainError';

dotenv.config();

export interface AppEnvConfig {
  port: number;
  corsOrigin: string;
  dataSource: 'supabase' | 'local';
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  storageBucket: string;
}

export function loadEnvConfig(): AppEnvConfig {
  const rawSource = (process.env.DATA_SOURCE ?? 'supabase').trim().toLowerCase();
  return {
    port: Number(process.env.PORT ?? 4000),
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
    dataSource: rawSource === 'local' ? 'local' : 'supabase',
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'evidencias',
  };
}

export function assertSupabaseConfigured(config: AppEnvConfig): void {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new ExternalServiceError(
      'Faltan las variables SUPABASE_URL y/o SUPABASE_ANON_KEY en el archivo .env del backend.',
    );
  }
}
