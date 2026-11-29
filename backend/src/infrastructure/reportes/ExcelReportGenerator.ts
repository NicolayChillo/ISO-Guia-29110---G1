import ExcelJS from 'exceljs';
import {
  DatosReporteEvaluacion,
  FilaDetalleReporte,
  IGeneradorXlsx,
} from '../../domain/ports/reportes';
import {
  COLUMNAS_DETALLE,
  formatearFechaHora,
} from './reporteComun';

const AZUL_INSTITUCIONAL = 'FF1F3864';
const AZUL_CLARO = 'FFD9E1F2';
const GRIS_BORDE = 'FFBFBFBF';

const ANCHOS_COLUMNAS: Record<keyof FilaDetalleReporte, number> = {
  proceso: 10,
  apartadoCodigo: 16,
  apartadoNombre: 32,
  itemCodigo: 16,
  enunciado: 60,
  respuesta: 14,
  estadoTrabajo: 20,
  rolAportante: 14,
  validacionCliente: 18,
  observacion: 40,
  accionMejora: 40,
  responsable: 24,
};

const ETIQUETA_ESTADO_CICLO: Record<string, string> = {
  borrador: 'Borrador',
  cerrada: 'Cerrada',
};

interface FilaResumen {
  etiqueta: string;
  valor: string | number;
  formato?: string;
}

export class ExcelReportGenerator implements IGeneradorXlsx {
  public async generarXlsx(
    datos: DatosReporteEvaluacion,
  ): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'ISO-Guía 29110';
    libro.created = new Date();
    libro.subject = `Reporte de evaluación ${datos.normaCodigo}`;

    this.construirHojaResumen(libro, datos);
    this.construirHojaDetalle(libro, datos);

    const contenido = await libro.xlsx.writeBuffer();
    return Buffer.from(contenido as ArrayBuffer);
  }

  private construirHojaResumen(
    libro: ExcelJS.Workbook,
    datos: DatosReporteEvaluacion,
  ): void {
    const hoja = libro.addWorksheet('Resumen', {
      views: [{ showGridLines: false }],
    });

    hoja.columns = [{ width: 34 }, { width: 72 }];

    hoja.mergeCells('A1:B1');
    const titulo = hoja.getCell('A1');
    titulo.value = 'Reporte de evaluación ISO/IEC 29110';
    titulo.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    titulo.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: AZUL_INSTITUCIONAL },
    };
    titulo.alignment = { vertical: 'middle', horizontal: 'center' };
    hoja.getRow(1).height = 28;

    const filas: FilaResumen[] = [
      { etiqueta: 'Organización', valor: datos.organizacion },
      {
        etiqueta: 'Norma',
        valor: `${datos.normaCodigo} — ${datos.normaTitulo}`,
      },
      { etiqueta: 'Edición', valor: datos.edicion },
      { etiqueta: 'Fecha de evaluación', valor: formatearFechaHora(datos.fecha) },
      {
        etiqueta: 'Estado del ciclo',
        valor: ETIQUETA_ESTADO_CICLO[datos.estadoCiclo] ?? datos.estadoCiclo,
      },
      { etiqueta: 'Total de ítems', valor: datos.metricas.totalItems },
      { etiqueta: 'Ítems evaluados', valor: datos.metricas.evaluados },
      { etiqueta: 'C (Cumple)', valor: datos.metricas.cumple },
      { etiqueta: 'P (Parcial)', valor: datos.metricas.parcial },
      { etiqueta: 'NC (No cumple)', valor: datos.metricas.noCumple },
      { etiqueta: 'NA (No aplica)', valor: datos.metricas.noAplica },
      {
        etiqueta: 'Avance (%)',
        valor: datos.metricas.avanceRevisionPorcentaje,
        formato: '0.00"%"',
      },
      {
        etiqueta: 'Cumplimiento (%)',
        valor: datos.metricas.porcentaje,
        formato: '0.00"%"',
      },
      { etiqueta: 'Estado global', valor: datos.estado },
    ];

    hoja.addRow([]);

    for (const fila of filas) {
      const filaHoja = hoja.addRow([fila.etiqueta, fila.valor]);
      const celdaEtiqueta = filaHoja.getCell(1);
      const celdaValor = filaHoja.getCell(2);

      celdaEtiqueta.font = { bold: true, color: { argb: AZUL_INSTITUCIONAL } };
      celdaEtiqueta.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: AZUL_CLARO },
      };

      celdaEtiqueta.alignment = { vertical: 'middle' };
      celdaValor.alignment = { vertical: 'middle', wrapText: true };

      if (fila.formato) {
        celdaValor.numFmt = fila.formato;
      }

      for (const celda of [celdaEtiqueta, celdaValor]) {
        celda.border = {
          top: { style: 'thin', color: { argb: GRIS_BORDE } },
          left: { style: 'thin', color: { argb: GRIS_BORDE } },
          bottom: { style: 'thin', color: { argb: GRIS_BORDE } },
          right: { style: 'thin', color: { argb: GRIS_BORDE } },
        };
      }
    }
  }

  private construirHojaDetalle(
    libro: ExcelJS.Workbook,
    datos: DatosReporteEvaluacion,
  ): void {
    const hoja = libro.addWorksheet('Detalle por Ítem', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    hoja.columns = COLUMNAS_DETALLE.map((columna) => ({
      header: columna.titulo,
      key: columna.clave,
      width: ANCHOS_COLUMNAS[columna.clave],
    }));

    const filaEncabezado = hoja.getRow(1);
    filaEncabezado.height = 24;

    filaEncabezado.eachCell((celda) => {
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celda.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: AZUL_INSTITUCIONAL },
      };
      celda.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true,
      };
      celda.border = {
        top: { style: 'thin', color: { argb: GRIS_BORDE } },
        left: { style: 'thin', color: { argb: GRIS_BORDE } },
        bottom: { style: 'thin', color: { argb: GRIS_BORDE } },
        right: { style: 'thin', color: { argb: GRIS_BORDE } },
      };
    });

    for (const fila of datos.detalle) {
      const filaHoja = hoja.addRow(fila);
      filaHoja.alignment = { vertical: 'top', wrapText: true };
      filaHoja.eachCell((celda) => {
        celda.border = {
          top: { style: 'thin', color: { argb: GRIS_BORDE } },
          left: { style: 'thin', color: { argb: GRIS_BORDE } },
          bottom: { style: 'thin', color: { argb: GRIS_BORDE } },
          right: { style: 'thin', color: { argb: GRIS_BORDE } },
        };
      });
    }

    hoja.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: COLUMNAS_DETALLE.length },
    };
  }
}
