import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalSeedStore } from '../../src/infrastructure/local/LocalSeedStore';
import { EvidenciaStorageService } from '../../src/infrastructure/storage/EvidenciaStorageService';
import { loadEnvConfig } from '../../src/infrastructure/supabase/env';
import { createApp } from '../../src/presentation/app';

const tmpFile = path.join(os.tmpdir(), `iso29110-roles-rf08-${Date.now()}.json`);
const tmpUploadsDir = path.join(os.tmpdir(), `iso29110-uploads-${Date.now()}`);
const store = new LocalSeedStore(tmpFile);
const envConfig = { ...loadEnvConfig(), dataSource: 'local' as const };
const storageService = new EvidenciaStorageService(envConfig, tmpUploadsDir);

const app = createApp({
  authGateway: store,
  normaRepository: store,
  evaluacionRepository: store,
  adminRepository: store,
  evidenciaStorageService: storageService,
});

afterAll(() => {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
  if (fs.existsSync(tmpUploadsDir)) {
    fs.rmSync(tmpUploadsDir, { recursive: true, force: true });
  }
});

describe('Flujo colaborativo por roles ISO/IEC 29110, aislamiento de borradores para CL, RF-08 y Tabla 7', () => {
  it('autentica las cuentas separadas del equipo por rol (GP/AN, LT/DIS, PR/ET, ET/PR) con sus roles VSE exactos', async () => {
    const cuentas = [
      { correo: 'gp@espe.edu.ec', esperado: ['GP', 'AN'], pred: 'GP' },
      { correo: 'lt@espe.edu.ec', esperado: ['LT', 'DIS'], pred: 'LT' },
      { correo: 'pr@espe.edu.ec', esperado: ['PR', 'ET'], pred: 'PR' },
      { correo: 'et@espe.edu.ec', esperado: ['ET', 'PR'], pred: 'ET' },
    ];

    for (const c of cuentas) {
      const res = await request(app).post('/api/login').send({
        correo: c.correo,
        password: 'Espe2026!',
      });
      expect(res.status).toBe(200);
      expect(res.body.usuario.rol).toBe('evaluador');
      expect(res.body.usuario.rolVsePredeterminado).toBe(c.pred);
      expect(res.body.usuario.organizaciones[0].rolesVse).toEqual(c.esperado);
    }
  });

  it('aísla borradores internos del Cliente (CL), impide a PR publicar corte y habilita publicación a GP con desglose porRolVse', async () => {
    const loginPr = await request(app).post('/api/login').send({
      correo: 'pr@espe.edu.ec',
      password: 'Espe2026!',
    });
    const loginGp = await request(app).post('/api/login').send({
      correo: 'gp@espe.edu.ec',
      password: 'Espe2026!',
    });
    const loginCl = await request(app).post('/api/login').send({
      correo: 'cliente@fincajirah.ec',
      password: 'Espe2026!',
    });

    const prToken = loginPr.body.accessToken as string;
    const gpToken = loginGp.body.accessToken as string;
    const clToken = loginCl.body.accessToken as string;

    const orgsRes = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${clToken}`);
    const fincaId = orgsRes.body.organizaciones[0].id as string;

    // Usar una norma distinta a 5-1-2 (por ej. 29110-5-4) donde Finca JIRAH aún no tiene cortes cerrados
    const normasRes = await request(app).get('/api/normas?q=29110-5-4');
    const normaAgil = normasRes.body.normas[0];
    const itemsRes = await request(app).get(`/api/normas/${normaAgil.id}/items`);
    const itemPr = itemsRes.body.items.find((it: { rolesVse: string[] }) =>
      it.rolesVse.includes('PR'),
    );
    expect(itemPr).toBeTruthy();

    // 1. PR intenta crear directamente un corte 'cerrada' -> 403 (solo GP/LT/admin pueden publicar)
    const intentoPublicarPr = await request(app)
      .post('/api/evaluaciones')
      .set('Authorization', `Bearer ${prToken}`)
      .send({
        organizacion_id: fincaId,
        norma_id: normaAgil.id,
        estado_ciclo: 'cerrada',
        respuestas: [{ item_id: itemPr.id, valor: 'C', rol_aportante: 'PR' }],
      });
    expect(intentoPublicarPr.status).toBe(403);

    // 2. PR guarda su aporte en estado 'borrador' -> 201
    const draftRes = await request(app)
      .post('/api/evaluaciones')
      .set('Authorization', `Bearer ${prToken}`)
      .send({
        organizacion_id: fincaId,
        norma_id: normaAgil.id,
        estado_ciclo: 'borrador',
        respuestas: [
          {
            item_id: itemPr.id,
            valor: 'C',
            rol_aportante: 'PR',
            observacion: 'Aporte interno de programación en borrador.',
          },
        ],
      });
    expect(draftRes.status).toBe(201);
    const draftId = draftRes.body.evaluacion.id as string;

    // 3. Cliente (CL) NO ve el borrador en listado, ni en tablero, ni por ID directo
    const listClAntes = await request(app)
      .get(`/api/evaluaciones?organizacion_id=${fincaId}&norma_id=${normaAgil.id}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(listClAntes.status).toBe(200);
    expect(listClAntes.body.total).toBe(0);

    const detClAntes = await request(app)
      .get(`/api/evaluaciones/${draftId}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(detClAntes.status).toBe(403);

    const tabClDirectoAntes = await request(app)
      .get(`/api/tablero/${draftId}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(tabClDirectoAntes.status).toBe(403);

    const tabClOrgAntes = await request(app)
      .get(`/api/tablero/${fincaId}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(tabClOrgAntes.status).toBe(200);
    expect(
      tabClOrgAntes.body.porNorma.some(
        (n: { normaId: string }) => n.normaId === normaAgil.id,
      ),
    ).toBe(false);

    // 4. GP sí ve el borrador, lo cierra y publica al Cliente -> 200
    const publicarGp = await request(app)
      .put(`/api/evaluaciones/${draftId}`)
      .set('Authorization', `Bearer ${gpToken}`)
      .send({
        estado_ciclo: 'cerrada',
        observacion_general: 'Corte consolidado y publicado por GP.',
      });
    expect(publicarGp.status).toBe(200);
    expect(publicarGp.body.evaluacion.estadoCiclo).toBe('cerrada');

    // 5. Ahora el Cliente (CL) SÍ ve el corte publicado y el desglose porRolVse
    const listClDespues = await request(app)
      .get(`/api/evaluaciones?organizacion_id=${fincaId}&norma_id=${normaAgil.id}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(listClDespues.status).toBe(200);
    expect(listClDespues.body.total).toBe(1);

    const tabClDespues = await request(app)
      .get(`/api/tablero/${fincaId}`)
      .set('Authorization', `Bearer ${clToken}`);
    expect(tabClDespues.status).toBe(200);
    expect(
      tabClDespues.body.porNorma.some(
        (n: { normaId: string }) => n.normaId === normaAgil.id,
      ),
    ).toBe(true);
    expect(Array.isArray(tabClDespues.body.porRolVse)).toBe(true);
    expect(tabClDespues.body.porRolVse.length).toBe(6);
  });

  it('permite subir y descargar archivos físicos de evidencia (RF-08) y rechaza extensiones no permitidas', async () => {
    const loginGp = await request(app).post('/api/login').send({
      correo: 'gp@espe.edu.ec',
      password: 'Espe2026!',
    });
    const gpToken = loginGp.body.accessToken as string;

    // Rechaza extensión ejecutable
    const badFile = await request(app)
      .post('/api/evidencias/archivo')
      .set('Authorization', `Bearer ${gpToken}`)
      .send({
        nombre_archivo: 'script.exe',
        contenido_base64: Buffer.from('MZ').toString('base64'),
      });
    expect(badFile.status).toBe(400);

    // Sube archivo PDF válido
    const pdfContent = Buffer.from('%PDF-1.4\n%Evidencia ISO-Guia 29110\n');
    const uploadRes = await request(app)
      .post('/api/evidencias/archivo')
      .set('Authorization', `Bearer ${gpToken}`)
      .send({
        nombre_archivo: 'Acta_Aceptacion_Finca_JIRAH.pdf',
        mime_type: 'application/pdf',
        contenido_base64: `data:application/pdf;base64,${pdfContent.toString('base64')}`,
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.archivo.ruta).toMatch(/^\/api\/evidencias\/archivos\//);

    // Descarga el archivo físico subido
    const dlRes = await request(app).get(uploadRes.body.archivo.ruta);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/pdf');
    expect(dlRes.headers['content-disposition']).toContain(
      'Acta_Aceptacion_Finca_JIRAH.pdf',
    );
  });

  it('incluye las 3 frases literales de la Tabla 7 en los 40 ítems del Perfil Básico (ISO/IEC 29110-5-1-2)', async () => {
    const normasRes = await request(app).get('/api/normas?q=29110-5-1-2');
    const basico = normasRes.body.normas[0];
    const itemsRes = await request(app).get(`/api/normas/${basico.id}/items`);

    expect(itemsRes.status).toBe(200);
    expect(itemsRes.body.totalItems).toBe(40);

    const textos = itemsRes.body.items
      .map(
        (it: { codigo: string; enunciado: string; productoEsperado: string }) =>
          `${it.codigo} ${it.enunciado} ${it.productoEsperado ?? ''}`.toLowerCase(),
      )
      .join('\n');

    expect(textos).toContain('el repositorio del proyecto tiene respaldo periódico');
    expect(textos).toContain('el equipo revisó el plan del proyecto al iniciar la implementación');
    expect(textos).toContain('guía de usuario y el documento de mantenimiento');
  });

  it('permite al Cliente (CL) entregar el Enunciado del Trabajo (SOW) con PDF adjunto y lo hace visible para GP', async () => {
    const loginCl = await request(app).post('/api/login').send({
      correo: 'cliente@fincajirah.ec',
      password: 'Espe2026!',
    });
    const loginGp = await request(app).post('/api/login').send({
      correo: 'gp@espe.edu.ec',
      password: 'Espe2026!',
    });

    const clToken = loginCl.body.accessToken as string;
    const gpToken = loginGp.body.accessToken as string;

    const orgsCl = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${clToken}`);
    const fincaId = orgsCl.body.organizaciones[0].id as string;

    const sowPdf = Buffer.from('%PDF-1.4\n%Enunciado del Trabajo Finca JIRAH\n');
    const sowRes = await request(app)
      .post(`/api/organizaciones/${fincaId}/enunciado`)
      .set('Authorization', `Bearer ${clToken}`)
      .send({
        titulo: 'Enunciado del Trabajo — Módulo Cosecha Finca JIRAH',
        descripcion:
          'Se requiere una aplicación web para registrar cosechas, trazabilidad y reportes semanales.',
        criterios_aceptacion: 'Pruebas unitarias e integración documentadas y manual de usuario.',
        archivo_nombre: 'SOW_Finca_JIRAH.pdf',
        archivo_mime: 'application/pdf',
        archivo_base64: `data:application/pdf;base64,${sowPdf.toString('base64')}`,
      });

    expect(sowRes.status).toBe(200);
    expect(sowRes.body.organizacion.enunciadoTrabajo.titulo).toContain('Finca JIRAH');
    expect(sowRes.body.organizacion.enunciadoTrabajo.archivoRuta).toMatch(
      /^\/api\/evidencias\/archivos\//,
    );

    // GP ve inmediatamente el SOW al consultar sus organizaciones
    const orgsGp = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${gpToken}`);
    const fincaGp = orgsGp.body.organizaciones.find(
      (o: { id: string }) => o.id === fincaId,
    );
    expect(fincaGp.enunciadoTrabajo.titulo).toContain('Finca JIRAH');
    expect(fincaGp.enunciadoTrabajo.archivoNombre).toBe('SOW_Finca_JIRAH.pdf');

    // El PDF adjunto por el cliente es descargable
    const dl = await request(app).get(fincaGp.enunciadoTrabajo.archivoRuta);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toContain('application/pdf');
  });

  it('permite colaboración secuencial multi-rol en el mismo borrador (GP/AN → PR → GP cierra) sin perder ni rechazar aportes previos', async () => {
    const loginGp = await request(app).post('/api/login').send({
      correo: 'gp@espe.edu.ec',
      password: 'Espe2026!',
    });
    const loginPr = await request(app).post('/api/login').send({
      correo: 'pr@espe.edu.ec',
      password: 'Espe2026!',
    });
    const gpToken = loginGp.body.accessToken as string;
    const prToken = loginPr.body.accessToken as string;

    const orgsGp = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${gpToken}`);
    const fincaId = orgsGp.body.organizaciones[0].id as string;

    const normasRes = await request(app).get('/api/normas?q=29110-5-4');
    const normaAgil = normasRes.body.normas[0];
    const itemsRes = await request(app).get(`/api/normas/${normaAgil.id}/items`);
    const items = itemsRes.body.items as Array<{ id: string; rolesVse: string[] }>;

    const itemAn = items.find((i) => i.rolesVse.includes('AN'))!;
    const itemPr = items.find((i) => i.rolesVse.includes('PR') && i.id !== itemAn.id)!;

    // 1) GP/AN crea borrador con un aporte de rol AN
    const crearRes = await request(app)
      .post('/api/evaluaciones')
      .set('Authorization', `Bearer ${gpToken}`)
      .send({
        organizacion_id: fincaId,
        norma_id: normaAgil.id,
        estado_ciclo: 'borrador',
        respuestas: [
          {
            item_id: itemAn.id,
            valor: 'C',
            rol_aportante: 'AN',
            observacion: 'Backlog revisado por AN',
          },
        ],
      });
    expect(crearRes.status).toBe(201);
    const evalId = crearRes.body.evaluacion.id as string;

    // 2) PR actualiza el mismo borrador (incluso si reenvía el ítem AN sin cambios junto a su ítem PR)
    const prRes = await request(app)
      .put(`/api/evaluaciones/${evalId}`)
      .set('Authorization', `Bearer ${prToken}`)
      .send({
        estado_ciclo: 'borrador',
        respuestas: [
          {
            item_id: itemAn.id,
            valor: 'C',
            rol_aportante: 'AN',
            observacion: 'Backlog revisado por AN',
          },
          {
            item_id: itemPr.id,
            valor: 'C',
            rol_aportante: 'PR',
            observacion: 'Incremento validado por PR',
          },
        ],
      });
    expect(prRes.status).toBe(200);
    expect(prRes.body.evaluacion.respuestas.length).toBe(2);

    // 3) GP consolida y publica el corte sin modificar las respuestas de PR
    const cierreRes = await request(app)
      .put(`/api/evaluaciones/${evalId}`)
      .set('Authorization', `Bearer ${gpToken}`)
      .send({
        estado_ciclo: 'cerrada',
        respuestas: [],
      });
    expect(cierreRes.status).toBe(200);
    expect(cierreRes.body.evaluacion.estadoCiclo).toBe('cerrada');
    expect(cierreRes.body.evaluacion.respuestas.length).toBe(2);
  });
});
