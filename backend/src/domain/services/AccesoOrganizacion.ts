import { RolVse, UsuarioPerfil } from '../models/types';

/**
 * Reglas puras de acceso por organización y por rol VSE.
 * Se mantienen en el dominio para que middleware y casos de uso compartan
 * exactamente la misma decisión de autorización.
 */
export function esAdministradorPlataforma(usuario: UsuarioPerfil): boolean {
  return usuario.rol === 'administrador';
}

export function usuarioPerteneceOrganizacion(
  usuario: UsuarioPerfil,
  organizacionId: string,
): boolean {
  return usuario.organizaciones.some(
    (asignacion) => asignacion.organizacionId === organizacionId,
  );
}

export function usuarioTieneRolVseEnOrganizacion(
  usuario: UsuarioPerfil,
  organizacionId: string,
  rolVse: RolVse,
): boolean {
  return usuario.organizaciones.some(
    (asignacion) =>
      asignacion.organizacionId === organizacionId &&
      asignacion.rolesVse.includes(rolVse),
  );
}

export function esConsultorCliente(usuario: UsuarioPerfil): boolean {
  return usuario.rol === 'consultor';
}

export function puedeCerrarYPublicarEvaluacion(
  usuario: UsuarioPerfil,
  organizacionId: string,
): boolean {
  if (esAdministradorPlataforma(usuario)) {
    return true;
  }
  if (usuario.rol !== 'evaluador') {
    return false;
  }
  return (
    usuarioTieneRolVseEnOrganizacion(usuario, organizacionId, 'GP') ||
    usuarioTieneRolVseEnOrganizacion(usuario, organizacionId, 'LT')
  );
}
