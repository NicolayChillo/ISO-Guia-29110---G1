import {
  DatosReporteEvaluacion,
  FilaDetalleReporte,
} from '../../domain/ports/reportes';

export interface ColumnaDetalleReporte {
  clave: keyof FilaDetalleReporte;
  titulo: string;
}

/** Columnas del detalle, compartidas por la exportación XLSX y CSV. */
export const COLUMNAS_DETALLE: ReadonlyArray<ColumnaDetalleReporte> = [
  { clave: 'proceso', titulo: 'Proceso' },
  { clave: 'apartadoCodigo', titulo: 'Código de apartado' },
  { clave: 'apartadoNombre', titulo: 'Nombre del apartado' },
  { clave: 'itemCodigo', titulo: 'Código de ítem' },
  { clave: 'enunciado', titulo: 'Enunciado' },
  { clave: 'respuesta', titulo: 'Respuesta' },
  { clave: 'estadoTrabajo', titulo: 'Estado de trabajo' },
  { clave: 'rolAportante', titulo: 'Rol aportante' },
  { clave: 'validacionCliente', titulo: 'Validación del cliente' },
  { clave: 'observacion', titulo: 'Observación' },
  { clave: 'accionMejora', titulo: 'Acción de mejora' },
  { clave: 'responsable', titulo: 'Responsable' },
];

const BOM_UTF8 = '\uFEFF';
const FIN_DE_LINEA = '\r\n';

/**
 * Presenta una fecha ISO como `YYYY-MM-DD HH:mm`, sin depender del locale del
 * servidor. Si el valor no es una fecha válida se devuelve tal cual.
 */
export function formatearFechaHora(valor: string): string {
  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return valor;
  }

  return fecha.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Escapa un campo CSV según RFC 4180: entrecomilla cuando contiene comas,
 * comillas, saltos de línea o espacios en los extremos, y duplica comillas.
 */
export function escaparCampoCsv(valor: string): string {
  const necesitaComillas =
    /[",\r\n]/.test(valor) || /^\s|\s$/.test(valor);

  if (!necesitaComillas) {
    return valor;
  }

  return `"${valor.replace(/"/g, '""')}"`;
}

/**
 * Construye el CSV del detalle con BOM UTF-8 para que Excel en español
 * reconozca correctamente tildes y ñ.
 */
export function construirCsvReporte(datos: DatosReporteEvaluacion): string {
  const encabezado = COLUMNAS_DETALLE.map((columna) =>
    escaparCampoCsv(columna.titulo),
  ).join(',');

  const filas = datos.detalle.map((fila) =>
    COLUMNAS_DETALLE.map((columna) =>
      escaparCampoCsv(String(fila[columna.clave] ?? '')),
    ).join(','),
  );

  return [BOM_UTF8 + encabezado, ...filas].join(FIN_DE_LINEA) + FIN_DE_LINEA;
}
