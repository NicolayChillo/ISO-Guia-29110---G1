import { User } from '@supabase/supabase-js';
import {
  ExternalServiceError,
  ForbiddenError,
  UnauthorizedError,
} from '../../domain/errors/DomainError';
import {
  AsignacionOrganizacionRol,
  RolPlataforma,
  RolVse,
  SesionAutenticada,
  UsuarioPerfil,
} from '../../domain/models/types';
import { IAuthGateway } from '../../domain/ports/repositories';
import { AppEnvConfig } from './env';
import {
  createSupabaseAnonClient,
  createSupabaseDataClient,
} from './supabaseClient';

interface FilaUsuarioDb {
  id: string;
  nombre: string;
  correo: string;
  rol: RolPlataforma;
  rol_vse_predeterminado: RolVse | null;
  activo: boolean;
}

interface FilaOrganizacionUsuarioDb {
  organizacion_id: string;
  roles_vse: RolVse[] | null;
}

export class SupabaseAuthGateway implements IAuthGateway {
  constructor(private readonly config: AppEnvConfig) {}

  public async loginConPassword(
    correo: string,
    password: string,
  ): Promise<SesionAutenticada> {
    const authClient = createSupabaseAnonClient(this.config);
    const { data, error } = await authClient.auth.signInWithPassword({
      email: correo,
      password,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedError('Correo electrónico o contraseña incorrectos.');
    }

    const perfil = await this.cargarPerfilUsuario(
      data.user,
      data.session.access_token,
    );

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
      usuario: perfil,
    };
  }

  public async verificarToken(accessToken: string): Promise<UsuarioPerfil> {
    const authClient = createSupabaseAnonClient(this.config);
    const { data, error } = await authClient.auth.getUser(accessToken);

    if (error || !data.user) {
      throw new UnauthorizedError('Token de sesión inválido o expirado.');
    }

    return this.cargarPerfilUsuario(data.user, accessToken);
  }

  private async cargarPerfilUsuario(
    authUser: User,
    accessToken: string,
  ): Promise<UsuarioPerfil> {
    const db = createSupabaseDataClient(this.config, accessToken);

    const { data: usuarioRow, error: usuarioError } = await db
      .from('usuario')
      .select('id, nombre, correo, rol, rol_vse_predeterminado, activo')
      .eq('id', authUser.id)
      .maybeSingle<FilaUsuarioDb>();

    if (usuarioError) {
      throw new ExternalServiceError(
        `Error al consultar el perfil del usuario en Supabase: ${usuarioError.message}`,
      );
    }

    if (usuarioRow && !usuarioRow.activo) {
      throw new ForbiddenError('La cuenta de usuario se encuentra desactivada.');
    }

    const { data: orgRows, error: orgError } = await db
      .from('organizacion_usuario')
      .select('organizacion_id, roles_vse')
      .eq('usuario_id', authUser.id)
      .returns<FilaOrganizacionUsuarioDb[]>();

    if (orgError) {
      throw new ExternalServiceError(
        `Error al consultar roles de organización del usuario: ${orgError.message}`,
      );
    }

    const organizaciones: AsignacionOrganizacionRol[] = (orgRows ?? []).map((fila) => ({
      organizacionId: fila.organizacion_id,
      rolesVse: fila.roles_vse ?? [],
    }));

    if (usuarioRow) {
      return {
        id: usuarioRow.id,
        nombre: usuarioRow.nombre,
        correo: usuarioRow.correo,
        rol: usuarioRow.rol,
        rolVsePredeterminado: usuarioRow.rol_vse_predeterminado,
        organizaciones,
      };
    }

    // Respaldo seguro si el usuario existe en auth.users antes de sincronizar public.usuario
    const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
    const rolMeta = meta.rol;
    const rolFallback: RolPlataforma =
      rolMeta === 'administrador' || rolMeta === 'consultor' ? rolMeta : 'evaluador';

    return {
      id: authUser.id,
      nombre:
        typeof meta.nombre === 'string' && meta.nombre.trim().length > 0
          ? meta.nombre.trim()
          : (authUser.email?.split('@')[0] ?? 'Usuario'),
      correo: authUser.email ?? '',
      rol: rolFallback,
      rolVsePredeterminado: null,
      organizaciones,
    };
  }
}
