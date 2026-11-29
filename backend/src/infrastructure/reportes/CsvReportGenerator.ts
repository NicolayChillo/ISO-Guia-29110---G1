import {
  DatosReporteEvaluacion,
  IGeneradorCsv,
} from '../../domain/ports/reportes';
import { construirCsvReporte } from './reporteComun';

/**
 * Genera el detalle por ítem en CSV UTF-8. Incluye BOM para que Excel en
 * español interprete correctamente tildes y ñ.
 */
export class CsvReportGenerator implements IGeneradorCsv {
  public generarCsv(datos: DatosReporteEvaluacion): string {
    return construirCsvReporte(datos);
  }
}
