import {
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  EvaluacionConDetalles,
  FiltroNormas,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RespuestaRegistroEntrada,
  SesionAutenticada,
  UsuarioPerfil,
} from '../models/types';

export interface IAuthGateway {
  loginConPassword(correo: string, password: string): Promise<SesionAutenticada>;
  verificarToken(accessToken: string): Promise<UsuarioPerfil>;
}

export interface INormaRepository {
  listarNormas(filtro?: FiltroNormas): Promise<NormaCatalogo[]>;
  obtenerNormaPorId(normaId: string): Promise<NormaCatalogo | null>;
  listarItemsPorNorma(normaId: string): Promise<ItemNormaCatalogo[]>;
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
  obtenerOrganizacionPorId(organizacionId: string): Promise<OrganizacionResumen | null>;
  crearEvaluacion(datos: CrearEvaluacionPersistencia): Promise<EvaluacionConDetalles>;
  listarEvaluacionesPorOrganizacion(organizacionId: string): Promise<EvaluacionConDetalles[]>;
  obtenerEvaluacionPorId(evaluacionId: string): Promise<EvaluacionConDetalles | null>;
}
