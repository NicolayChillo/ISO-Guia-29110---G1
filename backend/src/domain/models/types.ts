export type RolPlataforma = 'administrador' | 'evaluador' | 'consultor';

export type RolVse = 'GP' | 'LT' | 'AN' | 'DIS' | 'PR' | 'ET' | 'CL';

export type ValorRespuesta = 'C' | 'P' | 'NC' | 'NA';

export type EstadoTrabajo =
  | 'pendiente'
  | 'en_revision'
  | 'validacion_pendiente'
  | 'observado'
  | 'aprobado';

export type EstadoAplicacion =
  | 'No iniciado'
  | 'En inicio'
  | 'En progreso'
  | 'Casi conforme'
  | 'Conforme'
  | 'No evaluable';

export type EstadoCicloEvaluacion = 'borrador' | 'cerrada';

export type TipoDocumentoNorma =
  | 'vision_general'
  | 'perfiles'
  | 'evaluacion_certificacion'
  | 'guias';

export type TipoAccesoNorma =
  | 'gratuito'
  | 'catalogo_iso'
  | 'de_pago'
  | 'institucional'
  | 'verificar';

export interface AsignacionOrganizacionRol {
  organizacionId: string;
  rolesVse: RolVse[];
}

export interface UsuarioPerfil {
  id: string;
  nombre: string;
  correo: string;
  rol: RolPlataforma;
  rolVsePredeterminado: RolVse | null;
  organizaciones: AsignacionOrganizacionRol[];
}

export interface SesionAutenticada {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  usuario: UsuarioPerfil;
}

export interface FamiliaCatalogo {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

export interface NormaCatalogo {
  id: string;
  familiaId: string;
  familiaNombre: string;
  codigo: string;
  titulo: string;
  edicion: string;
  tipo: TipoDocumentoNorma;
  proposito: string | null;
  audiencia: string;
  introduccion: string;
  contenidoPrincipal?: string | null;
  perfilesRelacionados?: string | null;
  normasVinculadas?: string | null;
  fuentesConsultadas?: string | null;
  enlaceOficial: string;
  enlaceEnmienda?: string | null;
  tipoAcceso: TipoAccesoNorma;
  accesoDetalle?: string | null;
  orden: number;
}

export interface FiltroNormas {
  familiaId?: string;
  tipo?: TipoDocumentoNorma;
  busqueda?: string;
}

export interface ItemNormaCatalogo {
  id: string;
  apartadoId?: string;
  codigo: string;
  enunciado: string;
  productoEsperado: string | null;
  rolResponsable: string;
  rolesVse: RolVse[];
  apartadoCodigo: string;
  apartadoNombre: string;
  proceso: string;
  orden?: number;
}

export interface ApartadoCatalogo {
  id: string;
  normaId: string;
  codigo: string;
  proceso: string;
  nombre: string;
  descripcion: string | null;
  orden: number;
}

export interface UsuarioAdminDetalle extends UsuarioPerfil {
  activo: boolean;
  createdAt?: string;
}

export interface GuardarFamiliaInput {
  codigo: string;
  nombre: string;
  descripcion?: string | null;
}

export interface GuardarNormaInput {
  familiaId: string;
  codigo: string;
  titulo: string;
  edicion: string;
  tipo: TipoDocumentoNorma;
  proposito?: string | null;
  audiencia: string;
  introduccion: string;
  contenidoPrincipal?: string | null;
  perfilesRelacionados?: string | null;
  normasVinculadas?: string | null;
  fuentesConsultadas?: string | null;
  enlaceOficial: string;
  tipoAcceso: TipoAccesoNorma;
  orden?: number;
}

export interface GuardarApartadoInput {
  normaId: string;
  codigo: string;
  proceso?: string | null;
  nombre: string;
  descripcion?: string | null;
  orden?: number;
}

export interface GuardarItemInput {
  apartadoId: string;
  codigo: string;
  enunciado: string;
  productoEsperado?: string | null;
  rolResponsable: string;
  rolesVse: RolVse[];
  orden?: number;
}

export interface CrearUsuarioAdminInput {
  nombre: string;
  correo: string;
  password: string;
  rol: RolPlataforma;
  rolVsePredeterminado?: RolVse | null;
  organizaciones?: AsignacionOrganizacionRol[];
}

export interface ActualizarUsuarioAdminInput {
  nombre?: string;
  password?: string;
  rol?: RolPlataforma;
  rolVsePredeterminado?: RolVse | null;
  activo?: boolean;
  organizaciones?: AsignacionOrganizacionRol[];
}

export interface EnunciadoTrabajoCliente {
  titulo: string;
  descripcion: string;
  criteriosAceptacion: string | null;
  archivoRuta: string | null;
  archivoNombre: string | null;
  enviadoPor: string;
  enviadoPorCorreo: string;
  fechaEnvio: string;
}

export interface OrganizacionResumen {
  id: string;
  nombre: string;
  numeroPersonas: number;
  perfilObjetivo: string;
  descripcion?: string | null;
  enunciadoTrabajo?: EnunciadoTrabajoCliente | null;
}

export interface EvidenciaDetalle {
  id: string;
  respuestaId: string;
  tipo: 'archivo' | 'enlace';
  ruta: string;
  descripcion: string | null;
  version: string;
  nombreArchivo: string | null;
  rolAutor: RolVse | null;
  createdAt: string;
}

export interface EvidenciaRegistroEntrada {
  tipo: 'archivo' | 'enlace';
  ruta: string;
  descripcion?: string;
  version?: string;
  nombreArchivo?: string;
  rolAutor?: RolVse;
}

export interface RespuestaRegistroEntrada {
  itemId: string;
  valor: ValorRespuesta | null;
  estadoTrabajo?: EstadoTrabajo;
  observacion?: string;
  accionMejora?: string;
  responsable?: string;
  rolAportante?: RolVse;
  evidencias?: EvidenciaRegistroEntrada[];
}

export interface RespuestaDetalle {
  id: string;
  itemId: string;
  valor: ValorRespuesta | null;
  estadoTrabajo: EstadoTrabajo;
  observacion: string | null;
  accionMejora: string | null;
  responsable: string | null;
  rolAportante: RolVse | null;
  validadoPorCliente: boolean;
  fecha: string;
  evidencias?: EvidenciaDetalle[];
}

export interface EvaluacionConDetalles {
  id: string;
  organizacionId: string;
  normaId: string;
  normaCodigo: string;
  normaTitulo: string;
  normaEdicion: string;
  evaluadorId: string;
  fecha: string;
  porcentaje: number;
  estado: EstadoAplicacion;
  estadoCiclo: EstadoCicloEvaluacion;
  observacionGeneral: string | null;
  respuestas: RespuestaDetalle[];
}

export interface ResultadoCumplimiento {
  totalItems: number;
  aplicables: number;
  evaluados: number;
  sinResponder: number;
  cumple: number;
  parcial: number;
  noCumple: number;
  noAplica: number;
  porcentaje: number;
  avanceRevisionPorcentaje: number;
  estado: EstadoAplicacion;
}

export interface ResumenProcesoTablero {
  proceso: string;
  porcentaje: number;
  estado: EstadoAplicacion;
  totalItems: number;
  aplicables: number;
  evaluados: number;
}

export interface ResumenNormaTablero {
  evaluacionId: string;
  normaId: string;
  normaCodigo: string;
  normaTitulo: string;
  edicion: string;
  fecha: string;
  estadoCiclo: EstadoCicloEvaluacion;
  metricas: ResultadoCumplimiento;
  porProceso: ResumenProcesoTablero[];
}

export interface BrechaTablero {
  evaluacionId: string;
  normaCodigo: string;
  apartadoCodigo: string;
  proceso: string;
  itemId: string;
  itemCodigo: string;
  enunciado: string;
  valor: 'NC' | 'P';
  estadoTrabajo: EstadoTrabajo;
  observacion: string | null;
  accionMejora: string | null;
  responsable: string | null;
  rolAportante: RolVse | null;
  fecha: string;
}

export interface ResumenRolTablero {
  rol: RolVse;
  totalItems: number;
  evaluados: number;
  aportesDirectos: number;
  cumple: number;
  parcial: number;
  noCumple: number;
  porcentaje: number;
  estado: EstadoAplicacion;
}

export interface TableroOrganizacion {
  organizacion: OrganizacionResumen;
  resumenGlobal: ResultadoCumplimiento;
  porNorma: ResumenNormaTablero[];
  porRolVse?: ResumenRolTablero[];
  brechas: BrechaTablero[];
}
