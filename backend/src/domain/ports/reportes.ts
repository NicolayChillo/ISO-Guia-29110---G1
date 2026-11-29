import {
  EstadoAplicacion,
  EstadoCicloEvaluacion,
  ResultadoCumplimiento,
} from '../models/types';

/**
 * Formatos de exportación soportados por el módulo de reportes (M6).
 */
export type FormatoReporte = 'xlsx' | 'csv';

/**
 * Fila ya normalizada del detalle por ítem. Los generadores de infraestructura
 * solo se encargan del formato; las etiquetas legibles se resuelven antes.
 */
export interface FilaDetalleReporte {
  proceso: string;
  apartadoCodigo: string;
  apartadoNombre: string;
  itemCodigo: string;
  enunciado: string;
  respuesta: string;
  estadoTrabajo: string;
  rolAportante: string;
  validacionCliente: string;
  observacion: string;
  accionMejora: string;
  responsable: string;
}

/**
 * Datos completos de un reporte de evaluación, independientes del formato.
 */
export interface DatosReporteEvaluacion {
  organizacion: string;
  normaCodigo: string;
  normaTitulo: string;
  edicion: string;
  fecha: string;
  estadoCiclo: EstadoCicloEvaluacion;
  metricas: ResultadoCumplimiento;
  estado: EstadoAplicacion;
  detalle: FilaDetalleReporte[];
}

/**
 * Contrato de generación de reportes. Cada infraestructura implementa la
 * porción que sabe producir (Excel o CSV) mediante los tipos derivados.
 */
export interface IReporteGenerator {
  generarXlsx(datos: DatosReporteEvaluacion): Promise<Buffer>;
  generarCsv(datos: DatosReporteEvaluacion): string;
}

export type IGeneradorXlsx = Pick<IReporteGenerator, 'generarXlsx'>;
export type IGeneradorCsv = Pick<IReporteGenerator, 'generarCsv'>;
