import {
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  EvaluacionConDetalles,
  EvidenciaDetalle,
  EvidenciaRegistroEntrada,
  FamiliaCatalogo,
  FiltroNormas,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RespuestaRegistroEntrada,
  RolVse,
  SesionAutenticada,
  UsuarioPerfil,
} from '../models/types';

export interface IAuthGateway {
  loginConPassword(correo: string, password: string): Promise<SesionAutenticada>;
  verificarToken(accessToken: string): Promise<UsuarioPerfil>;
}

export interface INormaRepository {
  listarFamilias?(): Promise<FamiliaCatalogo[]>;
  listarNormas(filtro?: FiltroNormas): Promise<NormaCatalogo[]>;
  obtenerNormaPorId(normaId: string): Promise<NormaCatalogo | null>;
  listarItemsPorNorma(normaId: string): Promise<ItemNormaCatalogo[]>;
}

export interface CrearOrganizacionPersistencia {
  nombre: string;
  numeroPersonas: number;
  perfilObjetivo: string;
  descripcion?: string;
  creadorUsuarioId: string;
  rolesCreador?: RolVse[];
}

export interface ActualizarEvaluacionPersistencia {
  evaluacionId: string;
  porcentaje: number;
  estado: EstadoAplicacion;
  estadoCiclo: EstadoCicloEvaluacion;
  observacionGeneral?: string;
  respuestas: RespuestaRegistroEntrada[];
}

export interface CrearEvaluacionPersistencia {
  organizacionId: string;
  normaId: string;
  evaluadorId: string;
  porcentaje: number;
  estado: EstadoAplicacion;
  estadoCiclo: EstadoCicloEvaluacion;
  observacionGeneral?: string;
  respuestas: RespuestaRegistroEntrada[];
}

export interface IEvaluacionRepository {
  listarOrganizaciones?(usuario: UsuarioPerfil): Promise<OrganizacionResumen[]>;
  crearOrganizacion?(datos: CrearOrganizacionPersistencia): Promise<OrganizacionResumen>;
  obtenerOrganizacionPorId(organizacionId: string): Promise<OrganizacionResumen | null>;
  crearEvaluacion(datos: CrearEvaluacionPersistencia): Promise<EvaluacionConDetalles>;
  actualizarEvaluacion?(datos: ActualizarEvaluacionPersistencia): Promise<EvaluacionConDetalles>;
  registrarEvidencia?(
    respuestaId: string,
    evidencia: EvidenciaRegistroEntrada,
    usuarioId: string,
  ): Promise<EvidenciaDetalle>;
  listarEvaluacionesPorOrganizacion(organizacionId: string): Promise<EvaluacionConDetalles[]>;
  obtenerEvaluacionPorId(evaluacionId: string): Promise<EvaluacionConDetalles | null>;
}
