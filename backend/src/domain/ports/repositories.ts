import {
  ActualizarUsuarioAdminInput,
  ApartadoCatalogo,
  CrearUsuarioAdminInput,
  EnunciadoTrabajoCliente,
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  EvaluacionConDetalles,
  EvidenciaDetalle,
  EvidenciaRegistroEntrada,
  FamiliaCatalogo,
  FiltroNormas,
  GuardarApartadoInput,
  GuardarFamiliaInput,
  GuardarItemInput,
  GuardarNormaInput,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RespuestaRegistroEntrada,
  RolVse,
  SesionAutenticada,
  UsuarioAdminDetalle,
  UsuarioPerfil,
} from '../models/types';

export interface IAdminRepository {
  crearFamilia(datos: GuardarFamiliaInput): Promise<FamiliaCatalogo>;
  actualizarFamilia(
    id: string,
    datos: Partial<GuardarFamiliaInput>,
  ): Promise<FamiliaCatalogo>;
  eliminarFamilia(id: string): Promise<void>;

  crearNorma(datos: GuardarNormaInput): Promise<NormaCatalogo>;
  actualizarNorma(
    id: string,
    datos: Partial<GuardarNormaInput>,
  ): Promise<NormaCatalogo>;
  eliminarNorma(id: string): Promise<void>;

  listarApartadosPorNorma(normaId: string): Promise<ApartadoCatalogo[]>;
  crearApartado(datos: GuardarApartadoInput): Promise<ApartadoCatalogo>;
  actualizarApartado(
    id: string,
    datos: Partial<GuardarApartadoInput>,
  ): Promise<ApartadoCatalogo>;
  eliminarApartado(id: string): Promise<void>;

  crearItem(datos: GuardarItemInput): Promise<ItemNormaCatalogo>;
  actualizarItem(
    id: string,
    datos: Partial<GuardarItemInput>,
  ): Promise<ItemNormaCatalogo>;
  eliminarItem(id: string): Promise<void>;

  listarUsuarios(): Promise<UsuarioAdminDetalle[]>;
  crearUsuario(datos: CrearUsuarioAdminInput): Promise<UsuarioAdminDetalle>;
  actualizarUsuario(
    id: string,
    datos: ActualizarUsuarioAdminInput,
  ): Promise<UsuarioAdminDetalle>;
  eliminarUsuario(id: string): Promise<void>;
}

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
  guardarEnunciadoTrabajo?(
    organizacionId: string,
    enunciado: EnunciadoTrabajoCliente,
  ): Promise<OrganizacionResumen>;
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
