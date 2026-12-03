import ExcelJS from 'exceljs';
import type { CellValue, Worksheet } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ExportarReporteUseCase } from '../../src/application/use-cases/ExportarReporteUseCase';
import {
  EvaluacionConDetalles,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  UsuarioPerfil,
} from '../../src/domain/models/types';
import {
  IEvaluacionRepository,
  INormaRepository,
} from '../../src/domain/ports/repositories';
import { CalculadoraCumplimiento } from '../../src/domain/services/CalculadoraCumplimiento';
import { CsvReportGenerator } from '../../src/infrastructure/reportes/CsvReportGenerator';
import { ExcelReportGenerator } from '../../src/infrastructure/reportes/ExcelReportGenerator';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const NORMA_ID = '22222222-2222-4222-8222-222222222222';
const EVAL_ID = '33333333-3333-4333-8333-333333333333';
const ITEM_GP1 = '44444444-4444-4444-8444-444444444441';
const ITEM_GP2 = '44444444-4444-4444-8444-444444444442';
const ITEM_IS1 = '44444444-4444-4444-8444-444444444443';
const ITEM_IS2 = '44444444-4444-4444-8444-444444444444';

const OBSERVACION_CON_CARACTERES_ESPECIALES =
  'Entrega "parcial", pendiente\nrevisión con el cliente';

const organizacion: OrganizacionResumen = {
  id: ORG_ID,
  nombre: 'Finca JIRAH Software VSE',
  numeroPersonas: 3,
  perfilObjetivo: 'Perfil Básico',
};

const norma: NormaCatalogo = {
  id: NORMA_ID,
  familiaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  familiaNombre: 'ISO/IEC 29110',
  codigo: '29110-5-1-2',
  titulo: 'Guía del Perfil Básico',
  edicion: '2011',
  tipo: 'guias',
  proposito: 'Procesos GP e IS para una VSE con un proyecto a la vez.',
  audiencia: 'Entidades muy pequeñas (VSE) de hasta 25 personas.',
  introduccion:
    'Guía de gestión e ingeniería para el Perfil Básico en desarrollo de software.',
  enlaceOficial: 'https://standards.iso.org/ittf/PubliclyAvailableStandards/',
  tipoAcceso: 'gratuito',
  orden: 8,
};

const items: ItemNormaCatalogo[] = [
  {
    id: ITEM_GP1,
    codigo: 'GP.1.1',
    enunciado: 'Se revisó el Enunciado del trabajo con el cliente.',
    productoEsperado: 'Enunciado del trabajo revisado',
    rolResponsable: 'GP, LT, CL',
    rolesVse: ['GP', 'LT', 'CL'],
    apartadoCodigo: 'GP.1',
    apartadoNombre: 'Planificación del proyecto',
    proceso: 'GP',
  },
  {
    id: ITEM_GP2,
    codigo: 'GP.1.2',
    enunciado: 'Existe un Plan del proyecto aprobado.',
    productoEsperado: 'Plan del proyecto aprobado',
    rolResponsable: 'GP',
    rolesVse: ['GP'],
    apartadoCodigo: 'GP.1',
    apartadoNombre: 'Planificación del proyecto',
    proceso: 'GP',
  },
  {
    id: ITEM_IS1,
    codigo: 'IS.2.1',
    enunciado:
      'La Especificación de requisitos está verificada y validada por el cliente.',
    productoEsperado: 'SRS validada',
    rolResponsable: 'AN, CL',
    rolesVse: ['AN', 'CL'],
    apartadoCodigo: 'IS.2',
    apartadoNombre: 'Análisis de requisitos de software',
    proceso: 'IS',
  },
  {
    id: ITEM_IS2,
    codigo: 'IS.4.1',
    enunciado: 'Los componentes se construyeron con pruebas unitarias.',
    productoEsperado: 'Componentes y resultados de pruebas',
    rolResponsable: 'PR',
    rolesVse: ['PR'],
    apartadoCodigo: 'IS.4',
    apartadoNombre: 'Construcción del software',
    proceso: 'IS',
  },
];

const evaluacion: EvaluacionConDetalles = {
  id: EVAL_ID,
  organizacionId: ORG_ID,
  normaId: NORMA_ID,
  normaCodigo: norma.codigo,
  normaTitulo: norma.titulo,
  normaEdicion: norma.edicion,
  evaluadorId: '99999999-9999-4999-8999-999999999991',
  fecha: '2026-12-08T18:00:00.000Z',
  porcentaje: 50,
  estado: 'En progreso',
  estadoCiclo: 'borrador',
  observacionGeneral: 'Evaluación de demostración.',
  respuestas: [
    {
      id: '55555555-5555-4555-8555-555555555551',
      itemId: ITEM_GP1,
      valor: 'C',
      estadoTrabajo: 'aprobado',
      observacion: OBSERVACION_CON_CARACTERES_ESPECIALES,
      accionMejora: null,
      responsable: 'Justin Villarroel',
      rolAportante: 'GP',
      validadoPorCliente: true,
      fecha: '2026-12-08T18:00:00.000Z',
    },
    {
      id: '55555555-5555-4555-8555-555555555552',
      itemId: ITEM_GP2,
      valor: 'P',
      estadoTrabajo: 'validacion_pendiente',
      observacion: 'Plan v0.9 aprobado verbalmente.',
      accionMejora: 'Firmar el acta de aprobación del Plan del proyecto.',
      responsable: 'Justin Villarroel',
      rolAportante: 'GP',
      validadoPorCliente: false,
      fecha: '2026-12-08T18:00:00.000Z',
    },
    {
      id: '55555555-5555-4555-8555-555555555553',
      itemId: ITEM_IS1,
      valor: 'NC',
      estadoTrabajo: 'observado',
      observacion: 'La SRS no cuenta con validación formal del cliente.',
      accionMejora: 'Realizar sesión de validación y registrar conformidad.',
      responsable: 'Analista Equipo',
      rolAportante: 'AN',
      validadoPorCliente: false,
      fecha: '2026-12-08T18:00:00.000Z',
    },
    {
      id: '55555555-5555-4555-8555-555555555554',
      itemId: ITEM_IS2,
      valor: 'NA',
      estadoTrabajo: 'aprobado',
      observacion: 'El producto no incluye componentes de software a medida.',
      accionMejora: null,
      responsable: 'Programador Equipo',
      rolAportante: 'PR',
      validadoPorCliente: false,
      fecha: '2026-12-08T18:00:00.000Z',
    },
  ],
};

const usuarioConAcceso: UsuarioPerfil = {
  id: '99999999-9999-4999-8999-999999999991',
  nombre: 'Justin Villarroel',
  correo: 'jjvillarroel1@espe.edu.ec',
  rol: 'evaluador',
  rolVsePredeterminado: 'GP',
  organizaciones: [
    {
      organizacionId: ORG_ID,
      rolesVse: ['GP', 'AN', 'PR'],
    },
  ],
};

const usuarioAjeno: UsuarioPerfil = {
  id: '99999999-9999-4999-8999-999999999992',
  nombre: 'Usuario de otra organización',
  correo: 'ajeno@otra.ec',
  rol: 'evaluador',
  rolVsePredeterminado: 'GP',
  organizaciones: [],
};

function crearEvaluacionRepository(
  evaluacionPersistida: EvaluacionConDetalles | null,
): IEvaluacionRepository {
  return {
    async obtenerOrganizacionPorId(organizacionId: string) {
      return organizacionId === ORG_ID ? organizacion : null;
    },
    async crearEvaluacion() {
      throw new Error('No se usa en las pruebas de exportación.');
    },
    async listarEvaluacionesPorOrganizacion() {
      return evaluacionPersistida ? [evaluacionPersistida] : [];
    },
    async obtenerEvaluacionPorId(evaluacionId: string) {
      return evaluacionPersistida?.id === evaluacionId
        ? evaluacionPersistida
        : null;
    },
  };
}

function crearNormaRepository(): INormaRepository {
  return {
    async listarNormas() {
      return [norma];
    },
    async obtenerNormaPorId(normaId: string) {
      return normaId === NORMA_ID ? norma : null;
    },
    async listarItemsPorNorma(normaId: string) {
      return normaId === NORMA_ID ? items : [];
    },
  };
}

function crearCasoDeUso(
  evaluacionPersistida: EvaluacionConDetalles | null = evaluacion,
): ExportarReporteUseCase {
  return new ExportarReporteUseCase(
    crearEvaluacionRepository(evaluacionPersistida),
    crearNormaRepository(),
    new CalculadoraCumplimiento(),
    new ExcelReportGenerator(),
    new CsvReportGenerator(),
  );
}

function leerValorResumen(hoja: Worksheet, etiqueta: string): CellValue {
  for (let fila = 1; fila <= hoja.rowCount; fila += 1) {
    if (hoja.getCell(fila, 1).value === etiqueta) {
      return hoja.getCell(fila, 2).value;
    }
  }

  return null;
}

function obtenerHoja(libro: ExcelJS.Workbook, nombre: string): Worksheet {
  const hoja = libro.getWorksheet(nombre);
  expect(hoja).toBeDefined();

  if (!hoja) {
    throw new Error(`No se encontró la hoja "${nombre}" en el reporte XLSX.`);
  }

  return hoja;
}

describe('ExportarReporteUseCase (M6 — XLSX/CSV)', () => {
  it('genera un XLSX válido con encabezados y las métricas oficiales de cumplimiento', async () => {
    const casoDeUso = crearCasoDeUso();

    const resultado = await casoDeUso.execute({
      evaluacionId: EVAL_ID,
      formato: 'xlsx',
      usuarioActual: usuarioConAcceso,
    });

    expect(resultado.contentType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(resultado.filename).toBe(
      'reporte-29110-5-1-2-2026-12-08.xlsx',
    );
    expect(Buffer.isBuffer(resultado.buffer)).toBe(true);
    expect(resultado.buffer.subarray(0, 2).toString('latin1')).toBe('PK');

    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(
      resultado.buffer as unknown as Parameters<typeof libro.xlsx.load>[0],
    );

    expect(libro.worksheets.map((hoja) => hoja.name)).toEqual([
      'Resumen',
      'Detalle por Ítem',
    ]);

    const resumen = obtenerHoja(libro, 'Resumen');
    expect(leerValorResumen(resumen, 'Organización')).toBe(
      'Finca JIRAH Software VSE',
    );
    expect(leerValorResumen(resumen, 'Total de ítems')).toBe(4);
    expect(leerValorResumen(resumen, 'Ítems evaluados')).toBe(4);
    expect(leerValorResumen(resumen, 'C (Cumple)')).toBe(1);
    expect(leerValorResumen(resumen, 'P (Parcial)')).toBe(1);
    expect(leerValorResumen(resumen, 'NC (No cumple)')).toBe(1);
    expect(leerValorResumen(resumen, 'NA (No aplica)')).toBe(1);
    expect(leerValorResumen(resumen, 'Cumplimiento (%)')).toBe(50);
    expect(leerValorResumen(resumen, 'Estado global')).toBe('En progreso');

    const detalle = obtenerHoja(libro, 'Detalle por Ítem');
    expect(detalle.getRow(1).values).toEqual(
      expect.arrayContaining([
        'Proceso',
        'Código de ítem',
        'Enunciado',
        'Respuesta',
        'Observación',
      ]),
    );
    expect(detalle.rowCount).toBe(5);
    expect(detalle.getRow(2).getCell(4).value).toBe('GP.1.1');
    expect(detalle.getRow(2).getCell(6).value).toBe('C');
  });

  it('genera un CSV con BOM UTF-8 y escapa comas, comillas y saltos de línea', async () => {
    const casoDeUso = crearCasoDeUso();

    const resultado = await casoDeUso.execute({
      evaluacionId: EVAL_ID,
      formato: 'csv',
      usuarioActual: usuarioConAcceso,
    });

    expect(resultado.contentType).toBe('text/csv; charset=utf-8');
    expect(resultado.filename).toBe('reporte-29110-5-1-2-2026-12-08.csv');

    const contenido = resultado.buffer.toString('utf8');
    expect(contenido.startsWith('\uFEFF')).toBe(true);
    expect(contenido).toContain('Código de ítem');
    expect(contenido).toContain('GP.1.1');
    expect(contenido).toContain(',NC,');
    expect(contenido).toContain(
      '"Entrega ""parcial"", pendiente\nrevisión con el cliente"',
    );
    expect(contenido.endsWith('\r\n')).toBe(true);
  });

  it('rechaza con error 400 un formato de reporte no soportado', async () => {
    const casoDeUso = crearCasoDeUso();

    await expect(
      casoDeUso.execute({
        evaluacionId: EVAL_ID,
        formato: 'pdf',
        usuarioActual: usuarioConAcceso,
      }),
    ).rejects.toMatchObject({
      name: 'ValidationError',
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('rechaza con error 403 cuando el usuario no pertenece a la organización', async () => {
    const casoDeUso = crearCasoDeUso();

    await expect(
      casoDeUso.execute({
        evaluacionId: EVAL_ID,
        formato: 'xlsx',
        usuarioActual: usuarioAjeno,
      }),
    ).rejects.toMatchObject({
      name: 'ForbiddenError',
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('rechaza con error 404 cuando la evaluación no existe', async () => {
    const casoDeUso = crearCasoDeUso(null);

    await expect(
      casoDeUso.execute({
        evaluacionId: EVAL_ID,
        formato: 'csv',
        usuarioActual: usuarioConAcceso,
      }),
    ).rejects.toMatchObject({
      name: 'NotFoundError',
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('rechaza con error 400 cuando el identificador de evaluación no es un UUID válido', async () => {
    const casoDeUso = crearCasoDeUso();

    await expect(
      casoDeUso.execute({
        evaluacionId: 'evaluacion-invalida',
        formato: 'xlsx',
        usuarioActual: usuarioConAcceso,
      }),
    ).rejects.toMatchObject({
      name: 'ValidationError',
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});
