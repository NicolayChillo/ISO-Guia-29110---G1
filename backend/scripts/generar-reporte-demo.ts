import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ExportarReporteUseCase } from '../src/application/use-cases/ExportarReporteUseCase';
import {
  EstadoTrabajo,
  EvaluacionConDetalles,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RespuestaDetalle,
  RolVse,
  UsuarioPerfil,
  ValorRespuesta,
} from '../src/domain/models/types';
import {
  IEvaluacionRepository,
  INormaRepository,
} from '../src/domain/ports/repositories';
import { CalculadoraCumplimiento } from '../src/domain/services/CalculadoraCumplimiento';
import { CsvReportGenerator } from '../src/infrastructure/reportes/CsvReportGenerator';
import { ExcelReportGenerator } from '../src/infrastructure/reportes/ExcelReportGenerator';

const ORGANIZACION_ID = '11111111-1111-4111-8111-111111111111';
const NORMA_ID = '22222222-2222-4222-8222-222222222222';
const EVALUACION_ID = '33333333-3333-4333-8333-333333333333';
const EVALUADOR_ID = '99999999-9999-4999-8999-999999999991';
const FECHA_EVALUACION = '2026-12-09T15:30:00.000Z';

const DIRECTORIO_EVIDENCIA = path.resolve(
  __dirname,
  '..',
  'docs',
  'evidencia-reportes',
);
const ARCHIVO_XLSX = 'reporte-demo-29110-5-1-2.xlsx';
const ARCHIVO_CSV = 'reporte-demo-29110-5-1-2.csv';

interface DefinicionItemDemo {
  codigo: string;
  apartadoCodigo: string;
  apartadoNombre: string;
  proceso: 'GP' | 'IS';
  enunciado: string;
  productoEsperado: string;
  rolResponsable: string;
  rolesVse: RolVse[];
  valor: ValorRespuesta;
  estadoTrabajo: EstadoTrabajo;
  rolAportante: RolVse;
  observacion: string;
  accionMejora: string;
  responsable: string;
  validadoPorCliente: boolean;
}

/**
 * Evaluación de demostración del Perfil Básico (ISO/IEC 29110-5-1-2).
 * Mezcla respuestas C, P, NC y NA para ejercitar todos los estados y las
 * métricas oficiales de la Sección 4.5.
 */
const DEFINICION_ITEMS: ReadonlyArray<DefinicionItemDemo> = [
  {
    codigo: 'GP.1.1',
    apartadoCodigo: 'GP.1',
    apartadoNombre: 'Planificación del proyecto',
    proceso: 'GP',
    enunciado:
      'Se revisó y aprobó el Enunciado del trabajo con el cliente y el equipo.',
    productoEsperado: 'Enunciado del trabajo revisado y aprobado',
    rolResponsable: 'GP, LT, CL',
    rolesVse: ['GP', 'LT', 'CL'],
    valor: 'C',
    estadoTrabajo: 'aprobado',
    rolAportante: 'GP',
    observacion: 'Acta de reunión firmada por el cliente y el equipo.',
    accionMejora: '',
    responsable: 'Justin Villarroel',
    validadoPorCliente: true,
  },
  {
    codigo: 'GP.2.1',
    apartadoCodigo: 'GP.2',
    apartadoNombre: 'Ejecución del plan del proyecto',
    proceso: 'GP',
    enunciado:
      'El Plan del proyecto incluye alcance, cronograma, recursos y presupuesto.',
    productoEsperado: 'Plan del proyecto aprobado',
    rolResponsable: 'GP',
    rolesVse: ['GP'],
    valor: 'P',
    estadoTrabajo: 'validacion_pendiente',
    rolAportante: 'GP',
    observacion:
      'El cronograma está definido, pero falta la estimación de esfuerzo del módulo de reportes.',
    accionMejora:
      'Completar la estimación de esfuerzo y obtener la aprobación formal del Plan del proyecto.',
    responsable: 'Justin Villarroel',
    validadoPorCliente: false,
  },
  {
    codigo: 'GP.3.1',
    apartadoCodigo: 'GP.3',
    apartadoNombre: 'Evaluación y control del proyecto',
    proceso: 'GP',
    enunciado:
      'Se monitorea periódicamente el avance del proyecto frente al plan establecido.',
    productoEsperado: 'Registro de reuniones de seguimiento y avance',
    rolResponsable: 'GP',
    rolesVse: ['GP'],
    valor: 'NC',
    estadoTrabajo: 'observado',
    rolAportante: 'GP',
    observacion:
      'No existe un registro formal de reuniones de seguimiento ni de desviaciones del cronograma.',
    accionMejora:
      'Implementar reuniones semanales de seguimiento y registrar acuerdos y desviaciones en el repositorio del proyecto.',
    responsable: 'Justin Villarroel',
    validadoPorCliente: false,
  },
  {
    codigo: 'GP.4.1',
    apartadoCodigo: 'GP.4',
    apartadoNombre: 'Cierre del proyecto',
    proceso: 'GP',
    enunciado:
      'Se gestionan los riesgos, los cambios y las lecciones aprendidas del proyecto.',
    productoEsperado: 'Matriz de riesgos y registro de cambios',
    rolResponsable: 'GP',
    rolesVse: ['GP'],
    valor: 'C',
    estadoTrabajo: 'aprobado',
    rolAportante: 'GP',
    observacion:
      'Matriz de riesgos actualizada y registro de cambios con trazabilidad.',
    accionMejora: '',
    responsable: 'Justin Villarroel',
    validadoPorCliente: true,
  },
  {
    codigo: 'IS.1.1',
    apartadoCodigo: 'IS.1',
    apartadoNombre: 'Iniciación de la implementación de software',
    proceso: 'IS',
    enunciado:
      'La implementación de software se inicia a partir de la Especificación de requisitos de software aprobada.',
    productoEsperado: 'SRS aprobada y plan de iteración',
    rolResponsable: 'AN, GP',
    rolesVse: ['AN', 'GP'],
    valor: 'C',
    estadoTrabajo: 'aprobado',
    rolAportante: 'AN',
    observacion:
      'La SRS v1.0 y el plan de iteración fueron aprobados por el cliente.',
    accionMejora: '',
    responsable: 'Analista Equipo',
    validadoPorCliente: true,
  },
  {
    codigo: 'IS.2.1',
    apartadoCodigo: 'IS.2',
    apartadoNombre: 'Análisis de requisitos de software',
    proceso: 'IS',
    enunciado:
      'La Especificación de requisitos de software está verificada y validada por el cliente.',
    productoEsperado: 'SRS validada',
    rolResponsable: 'AN, CL',
    rolesVse: ['AN', 'CL'],
    valor: 'P',
    estadoTrabajo: 'validacion_pendiente',
    rolAportante: 'AN',
    observacion:
      'La SRS cuenta con revisión interna, pero la validación formal del cliente está pendiente de firma.',
    accionMejora:
      'Realizar la sesión de validación con el cliente y registrar la conformidad en el acta correspondiente.',
    responsable: 'Analista Equipo',
    validadoPorCliente: false,
  },
  {
    codigo: 'IS.3.1',
    apartadoCodigo: 'IS.3',
    apartadoNombre: 'Diseño del software',
    proceso: 'IS',
    enunciado:
      'El diseño de la arquitectura y de los componentes de software está documentado y verificado.',
    productoEsperado: 'Documento de diseño de software',
    rolResponsable: 'DIS',
    rolesVse: ['DIS'],
    valor: 'C',
    estadoTrabajo: 'aprobado',
    rolAportante: 'DIS',
    observacion:
      'Diagramas de arquitectura, modelo de datos e interfaces documentados y revisados.',
    accionMejora: '',
    responsable: 'Diseñador Equipo',
    validadoPorCliente: false,
  },
  {
    codigo: 'IS.4.1',
    apartadoCodigo: 'IS.4',
    apartadoNombre: 'Construcción del software',
    proceso: 'IS',
    enunciado:
      'Los componentes de software se construyen, versionan y prueban unitariamente.',
    productoEsperado: 'Componentes y resultados de pruebas unitarias',
    rolResponsable: 'PR',
    rolesVse: ['PR'],
    valor: 'C',
    estadoTrabajo: 'aprobado',
    rolAportante: 'PR',
    observacion:
      'Componentes versionados en Git y cobertura de pruebas unitarias del 82 %.',
    accionMejora: '',
    responsable: 'Programador Equipo',
    validadoPorCliente: false,
  },
  {
    codigo: 'IS.5.1',
    apartadoCodigo: 'IS.5',
    apartadoNombre: 'Integración y pruebas del software',
    proceso: 'IS',
    enunciado:
      'Se ejecutan pruebas de integración y de sistema con evidencia de resultados.',
    productoEsperado: 'Informe de pruebas de integración y sistema',
    rolResponsable: 'PR, ET',
    rolesVse: ['PR', 'ET'],
    valor: 'NC',
    estadoTrabajo: 'observado',
    rolAportante: 'ET',
    observacion:
      'Solo se ejecutaron pruebas unitarias; no hay evidencia de pruebas de integración ni de sistema.',
    accionMejora:
      'Diseñar y ejecutar el plan de pruebas de integración y sistema, y adjuntar los resultados al repositorio.',
    responsable: 'Tester Equipo',
    validadoPorCliente: false,
  },
  {
    codigo: 'IS.6.1',
    apartadoCodigo: 'IS.6',
    apartadoNombre: 'Entrega del producto de software',
    proceso: 'IS',
    enunciado:
      'Se realiza la entrega formal del producto de software y la aceptación del cliente.',
    productoEsperado: 'Acta de entrega y aceptación del producto',
    rolResponsable: 'CL, GP',
    rolesVse: ['CL', 'GP'],
    valor: 'NA',
    estadoTrabajo: 'pendiente',
    rolAportante: 'CL',
    observacion:
      'La entrega formal no aplica en esta iteración: el producto se encuentra en construcción.',
    accionMejora: '',
    responsable: 'Cliente Finca JIRAH',
    validadoPorCliente: false,
  },
];

function identificadorItem(indice: number): string {
  return `a0000000-0000-4000-8000-${String(indice + 1).padStart(12, '0')}`;
}

const organizacion: OrganizacionResumen = {
  id: ORGANIZACION_ID,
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
  proposito:
    'Definir los procesos de Gestión de Proyectos (GP) e Implementación de Software (IS) para una VSE.',
  audiencia: 'Entidades muy pequeñas (VSE) de hasta 25 personas.',
  introduccion:
    'Guía de gestión e ingeniería para el Perfil Básico en desarrollo de software.',
  enlaceOficial: 'https://standards.iso.org/ittf/PubliclyAvailableStandards/',
  tipoAcceso: 'gratuito',
  orden: 8,
};

const items: ItemNormaCatalogo[] = DEFINICION_ITEMS.map((definicion, indice) => ({
  id: identificadorItem(indice),
  codigo: definicion.codigo,
  enunciado: definicion.enunciado,
  productoEsperado: definicion.productoEsperado,
  rolResponsable: definicion.rolResponsable,
  rolesVse: definicion.rolesVse,
  apartadoCodigo: definicion.apartadoCodigo,
  apartadoNombre: definicion.apartadoNombre,
  proceso: definicion.proceso,
}));

const respuestas: RespuestaDetalle[] = DEFINICION_ITEMS.map(
  (definicion, indice) => ({
    id: `b0000000-0000-4000-8000-${String(indice + 1).padStart(12, '0')}`,
    itemId: identificadorItem(indice),
    valor: definicion.valor,
    estadoTrabajo: definicion.estadoTrabajo,
    observacion: definicion.observacion || null,
    accionMejora: definicion.accionMejora || null,
    responsable: definicion.responsable,
    rolAportante: definicion.rolAportante,
    validadoPorCliente: definicion.validadoPorCliente,
    fecha: FECHA_EVALUACION,
  }),
);

const calculadora = new CalculadoraCumplimiento();
const metricas = calculadora.calcular({
  totalItems: items.length,
  respuestas,
});

const evaluacion: EvaluacionConDetalles = {
  id: EVALUACION_ID,
  organizacionId: ORGANIZACION_ID,
  normaId: NORMA_ID,
  normaCodigo: norma.codigo,
  normaTitulo: norma.titulo,
  normaEdicion: norma.edicion,
  evaluadorId: EVALUADOR_ID,
  fecha: FECHA_EVALUACION,
  porcentaje: metricas.porcentaje,
  estado: metricas.estado,
  estadoCiclo: 'cerrada',
  observacionGeneral:
    'Evaluación de demostración del Perfil Básico para la sustentación de ISO-16.',
  respuestas,
};

const usuarioEvaluador: UsuarioPerfil = {
  id: EVALUADOR_ID,
  nombre: 'Justin Villarroel',
  correo: 'jjvillarroel1@espe.edu.ec',
  rol: 'evaluador',
  rolVsePredeterminado: 'GP',
  organizaciones: [
    {
      organizacionId: ORGANIZACION_ID,
      rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
    },
  ],
};

const evaluacionRepository: IEvaluacionRepository = {
  async obtenerOrganizacionPorId(organizacionId: string) {
    return organizacionId === ORGANIZACION_ID ? organizacion : null;
  },
  async crearEvaluacion() {
    throw new Error(
      'El script de demostración solo exporta una evaluación ya registrada.',
    );
  },
  async listarEvaluacionesPorOrganizacion(organizacionId: string) {
    return organizacionId === ORGANIZACION_ID ? [evaluacion] : [];
  },
  async obtenerEvaluacionPorId(evaluacionId: string) {
    return evaluacionId === EVALUACION_ID ? evaluacion : null;
  },
};

const normaRepository: INormaRepository = {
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

async function generarEvidencia(): Promise<void> {
  const casoDeUso = new ExportarReporteUseCase(
    evaluacionRepository,
    normaRepository,
    calculadora,
    new ExcelReportGenerator(),
    new CsvReportGenerator(),
  );

  const [reporteXlsx, reporteCsv] = await Promise.all([
    casoDeUso.execute({
      evaluacionId: EVALUACION_ID,
      formato: 'xlsx',
      usuarioActual: usuarioEvaluador,
    }),
    casoDeUso.execute({
      evaluacionId: EVALUACION_ID,
      formato: 'csv',
      usuarioActual: usuarioEvaluador,
    }),
  ]);

  await mkdir(DIRECTORIO_EVIDENCIA, { recursive: true });

  const rutaXlsx = path.join(DIRECTORIO_EVIDENCIA, ARCHIVO_XLSX);
  const rutaCsv = path.join(DIRECTORIO_EVIDENCIA, ARCHIVO_CSV);

  await Promise.all([
    writeFile(rutaXlsx, reporteXlsx.buffer),
    writeFile(rutaCsv, reporteCsv.buffer),
  ]);

  console.log('Evidence ISO-16 generada correctamente.');
  console.log(`Evaluación: ${evaluacion.normaCodigo} — ${evaluacion.normaTitulo}`);
  console.log(
    `Métricas: ${metricas.porcentaje}% (${metricas.estado}) · C=${metricas.cumple} P=${metricas.parcial} NC=${metricas.noCumple} NA=${metricas.noAplica} · avance ${metricas.avanceRevisionPorcentaje}%`,
  );
  console.log(
    `- ${path.relative(process.cwd(), rutaXlsx)} (${reporteXlsx.buffer.length} bytes)`,
  );
  console.log(
    `- ${path.relative(process.cwd(), rutaCsv)} (${reporteCsv.buffer.length} bytes)`,
  );
}

generarEvidencia().catch((error: unknown) => {
  const mensaje =
    error instanceof Error ? error.message : 'Error desconocido al generar la evidencia.';
  console.error(`No se pudo generar la evidencia ISO-16: ${mensaje}`);
  process.exitCode = 1;
});
