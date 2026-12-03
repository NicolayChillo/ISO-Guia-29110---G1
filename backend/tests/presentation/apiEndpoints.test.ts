import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/presentation/app';
import {
  IAuthGateway,
  IEvaluacionRepository,
  INormaRepository,
} from '../../src/domain/ports/repositories';
import {
  EvaluacionConDetalles,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  SesionAutenticada,
  UsuarioPerfil,
} from '../../src/domain/models/types';
import { UnauthorizedError } from '../../src/domain/errors/DomainError';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const NORMA_ID = '22222222-2222-4222-8222-222222222222';
const EVAL_ID = '33333333-3333-4333-8333-333333333333';
const ITEM_GP1 = '44444444-4444-4444-8444-444444444441';
const ITEM_GP2 = '44444444-4444-4444-8444-444444444442';
const ITEM_IS1 = '44444444-4444-4444-8444-444444444443';
const ITEM_IS2 = '44444444-4444-4444-8444-444444444444';

function buildTestDependencies() {
  const usuarioEvaluador: UsuarioPerfil = {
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

  const usuarioConsultor: UsuarioPerfil = {
    id: '99999999-9999-4999-8999-999999999992',
    nombre: 'Cliente Finca JIRAH',
    correo: 'cliente@jirah.ec',
    rol: 'consultor',
    rolVsePredeterminado: 'CL',
    organizaciones: [
      {
        organizacionId: ORG_ID,
        rolesVse: ['CL'],
      },
    ],
  };

  const usuarioAjeno: UsuarioPerfil = {
    id: '99999999-9999-4999-8999-999999999993',
    nombre: 'Usuario de otra organización',
    correo: 'ajeno@otra.ec',
    rol: 'evaluador',
    rolVsePredeterminado: 'GP',
    organizaciones: [],
  };

  const normas: NormaCatalogo[] = [
    {
      id: NORMA_ID,
      familiaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      familiaNombre: 'ISO/IEC 29110',
      codigo: '29110-5-1-2',
      titulo: 'Guía del Perfil Básico',
      edicion: '2011',
      tipo: 'guias',
      proposito: 'Procesos GP e IS para una VSE con un proyecto a la vez.',
      audiencia: 'Entidades muy pequeñas (VSE) de hasta 25 personas.',
      introduccion: 'Guía de gestión e ingeniería para el Perfil Básico en desarrollo de software.',
      enlaceOficial: 'https://standards.iso.org/ittf/PubliclyAvailableStandards/',
      tipoAcceso: 'gratuito',
      orden: 8,
    },
  ];

  const itemsNorma: ItemNormaCatalogo[] = [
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
      enunciado: 'La Especificación de requisitos está verificada y validada por el cliente.',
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

  const evaluacionesGuardadas: EvaluacionConDetalles[] = [];

  const authGateway: IAuthGateway = {
    async loginConPassword(correo: string, password: string): Promise<SesionAutenticada> {
      if (correo === usuarioEvaluador.correo && password === 'ClaveSegura123!') {
        return {
          accessToken: 'token-evaluador-valido',
          refreshToken: 'refresh-evaluador',
          expiresAt: 1900000000,
          usuario: usuarioEvaluador,
        };
      }
      throw new UnauthorizedError('Credenciales inválidas.');
    },
    async verificarToken(token: string): Promise<UsuarioPerfil> {
      if (token === 'token-evaluador-valido') {
        return usuarioEvaluador;
      }
      if (token === 'token-consultor-valido') {
        return usuarioConsultor;
      }
      if (token === 'token-ajeno-valido') {
        return usuarioAjeno;
      }
      throw new UnauthorizedError('Token inválido o expirado.');
    },
  };

  const normaRepository: INormaRepository = {
    async listarNormas(filtro) {
      return normas.filter((n) => {
        if (filtro?.tipo && n.tipo !== filtro.tipo) return false;
        if (filtro?.busqueda) {
          const q = filtro.busqueda.toLowerCase();
          return (
            n.codigo.toLowerCase().includes(q) ||
            n.titulo.toLowerCase().includes(q)
          );
        }
        return true;
      });
    },
    async obtenerNormaPorId(normaId: string) {
      return normas.find((n) => n.id === normaId) ?? null;
    },
    async listarItemsPorNorma(normaId: string) {
      if (normaId !== NORMA_ID) return [];
      return itemsNorma;
    },
  };

  const orgEjemplo: OrganizacionResumen = {
    id: ORG_ID,
    nombre: 'Finca JIRAH Software VSE',
    numeroPersonas: 3,
    perfilObjetivo: 'Perfil Básico',
  };

  const evaluacionRepository: IEvaluacionRepository = {
    async obtenerOrganizacionPorId(organizacionId: string) {
      return organizacionId === ORG_ID ? orgEjemplo : null;
    },
    async crearEvaluacion(datos) {
      const norma = normas.find((n) => n.id === datos.normaId)!;
      const creada: EvaluacionConDetalles = {
        id: EVAL_ID,
        organizacionId: datos.organizacionId,
        normaId: datos.normaId,
        normaCodigo: norma.codigo,
        normaTitulo: norma.titulo,
        normaEdicion: norma.edicion,
        evaluadorId: datos.evaluadorId,
        fecha: new Date('2026-12-08T18:00:00Z').toISOString(),
        porcentaje: datos.porcentaje,
        estado: datos.estado,
        estadoCiclo: datos.estadoCiclo,
        observacionGeneral: datos.observacionGeneral ?? null,
        respuestas: datos.respuestas.map((r, index) => ({
          id: `55555555-5555-4555-8555-55555555555${index + 1}`,
          itemId: r.itemId,
          valor: r.valor,
          estadoTrabajo: r.estadoTrabajo ?? 'en_revision',
          observacion: r.observacion ?? null,
          accionMejora: r.accionMejora ?? null,
          responsable: r.responsable ?? null,
          rolAportante: r.rolAportante ?? null,
          validadoPorCliente: false,
          fecha: new Date('2026-12-08T18:00:00Z').toISOString(),
        })),
      };
      evaluacionesGuardadas.push(creada);
      return creada;
    },
    async listarEvaluacionesPorOrganizacion(organizacionId: string) {
      return evaluacionesGuardadas.filter((e) => e.organizacionId === organizacionId);
    },
    async obtenerEvaluacionPorId(evaluacionId: string) {
      return evaluacionesGuardadas.find((e) => e.id === evaluacionId) ?? null;
    },
  };

  const app = createApp({
    authGateway,
    normaRepository,
    evaluacionRepository,
  });

  return { app };
}

describe('Endpoints base API REST + Auth (ISO-05)', () => {
  it('GET /normas devuelve el catálogo de normas de la familia ISO/IEC 29110', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app).get('/normas');

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.normas[0].codigo).toBe('29110-5-1-2');
  });

  it('POST /login autentica contra Supabase Auth y retorna accessToken y perfil con roles VSE', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app).post('/login').send({
      correo: 'jjvillarroel1@espe.edu.ec',
      password: 'ClaveSegura123!',
    });

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toBe('token-evaluador-valido');
    expect(response.body.usuario.rol).toBe('evaluador');
    expect(response.body.usuario.rolVsePredeterminado).toBe('GP');
  });

  it('POST /evaluaciones rechaza con 403 si el usuario tiene rol consultor (solo lectura)', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-consultor-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
      });

    expect(response.status).toBe(403);
  });

  it('POST /evaluaciones crea evaluación calculando porcentaje y GET /tablero/:id muestra avance por proceso y brechas', async () => {
    const { app } = buildTestDependencies();

    // 4 ítems en la norma: 2 C (GP.1.1, IS.4.1), 1 P (IS.2.1), 1 NC (GP.1.2)
    // Fórmula: (2 + 0.5 * 1) / 4 * 100 = 62.5% -> "En progreso"
    const postRes = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        estado_ciclo: 'cerrada',
        respuestas: [
          {
            item_id: ITEM_GP1,
            valor: 'C',
            responsable: 'Justin Villarroel',
            rol_aportante: 'GP',
            estado_trabajo: 'aprobado',
          },
          {
            item_id: ITEM_GP2,
            valor: 'NC',
            observacion: 'Falta firma formal del plan',
            accion_mejora: 'Aprobar el Plan del proyecto y adjuntar acta',
            responsable: 'Justin Villarroel',
            rol_aportante: 'GP',
            estado_trabajo: 'observado',
          },
          {
            item_id: ITEM_IS1,
            valor: 'P',
            observacion: 'SRS v1.0 enviada, pendiente validación del cliente',
            accion_mejora: 'Validar SRS v1.1 con el cliente (CL)',
            responsable: 'Analista Equipo',
            rol_aportante: 'AN',
            estado_trabajo: 'validacion_pendiente',
          },
          {
            item_id: ITEM_IS2,
            valor: 'C',
            responsable: 'Programador Equipo',
            rol_aportante: 'PR',
            estado_trabajo: 'aprobado',
          },
        ],
      });

    expect(postRes.status).toBe(201);
    expect(postRes.body.evaluacion.porcentaje).toBe(62.5);
    expect(postRes.body.evaluacion.estado).toBe('En progreso');

    // Consultor consulta GET /tablero/:id
    const tableroRes = await request(app)
      .get(`/tablero/${ORG_ID}`)
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(tableroRes.status).toBe(200);
    expect(tableroRes.body.organizacion.nombre).toBe('Finca JIRAH Software VSE');
    expect(tableroRes.body.resumenGlobal.porcentaje).toBe(62.5);
    expect(tableroRes.body.resumenGlobal.estado).toBe('En progreso');
    expect(tableroRes.body.porNorma).toHaveLength(1);
    expect(tableroRes.body.porNorma[0].porProceso).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ proceso: 'GP', porcentaje: 50 }),
        expect.objectContaining({ proceso: 'IS', porcentaje: 75 }),
      ]),
    );
    // Brechas: GP.1.2 (NC) e IS.2.1 (P)
    expect(tableroRes.body.brechas).toHaveLength(2);
    expect(tableroRes.body.brechas.map((b: { itemCodigo: string }) => b.itemCodigo)).toEqual(
      expect.arrayContaining(['GP.1.2', 'IS.2.1']),
    );
  });

  it('GET /evaluaciones/:id/cumplimiento devuelve las métricas oficiales de la evaluación', async () => {
    const { app } = buildTestDependencies();

    const postRes = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          { item_id: ITEM_GP1, valor: 'C', rol_aportante: 'GP' },
          { item_id: ITEM_GP2, valor: 'NC', rol_aportante: 'GP' },
          { item_id: ITEM_IS1, valor: 'P', rol_aportante: 'AN' },
          { item_id: ITEM_IS2, valor: 'C', rol_aportante: 'PR' },
        ],
      });

    expect(postRes.status).toBe(201);

    const response = await request(app)
      .get(`/evaluaciones/${EVAL_ID}/cumplimiento`)
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(response.status).toBe(200);
    expect(response.body.evaluacionId).toBe(EVAL_ID);
    expect(response.body.organizacionId).toBe(ORG_ID);
    expect(response.body.normaId).toBe(NORMA_ID);
    expect(response.body.estadoCiclo).toBe('borrador');
    expect(response.body.metricas.porcentaje).toBe(62.5);
    expect(response.body.metricas.estado).toBe('En progreso');
    expect(response.body.estado).toBe('En progreso');
  });

  it('GET /reportes/:evaluacionId/exportar genera un XLSX con cabeceras de descarga', async () => {
    const { app } = buildTestDependencies();

    await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          { item_id: ITEM_GP1, valor: 'C', rol_aportante: 'GP' },
          { item_id: ITEM_IS1, valor: 'P', rol_aportante: 'AN' },
        ],
      });

    const response = await request(app)
      .get(`/reportes/${EVAL_ID}/exportar`)
      .set('Authorization', 'Bearer token-consultor-valido')
      .buffer(true)
      .parse((res, callback) => {
        const fragmentos: Buffer[] = [];
        res.on('data', (fragmento: Buffer) => fragmentos.push(fragmento));
        res.on('end', () => callback(null, Buffer.concat(fragmentos)));
      });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('spreadsheetml');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="reporte-29110-5-1-2-2026-12-08.xlsx"',
    );
    expect(Buffer.isBuffer(response.body)).toBe(true);
    expect(response.body.subarray(0, 2).toString('latin1')).toBe('PK');
  });

  it('GET /reportes/:evaluacionId/exportar?formato=csv genera un CSV UTF-8 con BOM', async () => {
    const { app } = buildTestDependencies();

    await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          { item_id: ITEM_GP1, valor: 'C', rol_aportante: 'GP' },
        ],
      });

    const response = await request(app)
      .get(`/reportes/${EVAL_ID}/exportar?formato=csv`)
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.text.startsWith('\uFEFF')).toBe(true);
    expect(response.text).toContain('Código de ítem');
    expect(response.text).toContain('GP.1.1');
    expect(response.text).toContain('Sin responder');
  });

  it('GET /reportes/:evaluacionId/exportar rechaza formatos no soportados', async () => {
    const { app } = buildTestDependencies();

    await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          { item_id: ITEM_GP1, valor: 'C', rol_aportante: 'GP' },
        ],
      });

    const response = await request(app)
      .get(`/reportes/${EVAL_ID}/exportar?formato=pdf`)
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/xlsx/);
  });

  it('POST /evaluaciones rechaza un rol_aportante que el usuario no tiene asignado en la organización', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          {
            item_id: ITEM_IS1,
            valor: 'C',
            rol_aportante: 'CL',
          },
        ],
      });

    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/CL/);
  });

  it('POST /evaluaciones rechaza el registro en una organización ajena', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: '11111111-1111-4111-8111-111111111112',
        norma_id: NORMA_ID,
      });

    expect(response.status).toBe(403);
  });

  it('GET /tablero/:id rechaza a un usuario que no pertenece a la organización', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .get(`/tablero/${ORG_ID}`)
      .set('Authorization', 'Bearer token-ajeno-valido');

    expect(response.status).toBe(403);
  });

  it('GET /evaluaciones/:id/cumplimiento responde 404 si la evaluación no existe', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .get('/evaluaciones/66666666-6666-4666-8666-666666666666/cumplimiento')
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('GET /evaluaciones/:id/cumplimiento rechaza con 403 a un usuario de otra organización', async () => {
    const { app } = buildTestDependencies();

    const postRes = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [{ item_id: ITEM_GP1, valor: 'C', rol_aportante: 'GP' }],
      });

    expect(postRes.status).toBe(201);

    const response = await request(app)
      .get(`/evaluaciones/${EVAL_ID}/cumplimiento`)
      .set('Authorization', 'Bearer token-ajeno-valido');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('GET /evaluaciones/:id/cumplimiento rechaza con 400 un identificador que no es UUID', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .get('/evaluaciones/evaluacion-invalida/cumplimiento')
      .set('Authorization', 'Bearer token-consultor-valido');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /evaluaciones rechaza con 400 un roles_vse que no pertenece al Perfil Básico', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          {
            item_id: ITEM_GP1,
            valor: 'C',
            rol_aportante: 'XX',
          },
        ],
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toMatch(/GP, LT, AN, DIS, PR, ET, CL/);
  });

  it('POST /evaluaciones rechaza con 403 cuando el ítem no admite el rol VSE aportante', async () => {
    const { app } = buildTestDependencies();

    const response = await request(app)
      .post('/evaluaciones')
      .set('Authorization', 'Bearer token-evaluador-valido')
      .send({
        organizacion_id: ORG_ID,
        norma_id: NORMA_ID,
        respuestas: [
          {
            item_id: ITEM_GP2,
            valor: 'C',
            rol_aportante: 'AN',
          },
        ],
      });

    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/GP\.1\.2/);
  });
});
