import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppEnvConfig, assertSupabaseConfigured } from './env';

export function createSupabaseAnonClient(config: AppEnvConfig): SupabaseClient {
  assertSupabaseConfigured(config);

  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function createSupabaseDataClient(
  config: AppEnvConfig,
  userAccessToken?: string,
): SupabaseClient {
  assertSupabaseConfigured(config);

  // Si existe SUPABASE_SERVICE_ROLE_KEY en el servidor, se utiliza para
  // consultas de backend autorizadas por la capa de aplicación; de lo contrario,
  // reenvía el JWT del usuario autenticado para que actúen las políticas RLS.
  const apiKey = config.supabaseServiceRoleKey || config.supabaseAnonKey;

  return createClient(config.supabaseUrl, apiKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: userAccessToken && !config.supabaseServiceRoleKey
      ? {
          headers: {
            Authorization: `Bearer ${userAccessToken}`,
          },
        }
      : undefined,
  });
}
