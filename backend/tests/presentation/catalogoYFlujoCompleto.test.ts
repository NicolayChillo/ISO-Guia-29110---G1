import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalSeedStore } from '../../src/infrastructure/local/LocalSeedStore';
import { createApp } from '../../src/presentation/app';

const tmpFile = path.join(os.tmpdir(), `iso29110-test-${Date.now()}.json`);
const store = new LocalSeedStore(tmpFile);
const app = createApp({
  authGateway: store,
  normaRepository: store,
  evaluacionRepository: store,
});

afterAll(() => {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
});

describe('Catálogo verificado y flujo completo M1–M6 (LocalSeedStore)', () => {
  it('GET /api/familias y GET /api/normas retornan la familia y las 14 partes verificadas de Tabla 6', async () => {
    const resFam = await request(app).get('/api/familias');
    expect(resFam.status).toBe(200);
    expect(resFam.body.total).toBe(1);
    expect(resFam.body.familias[0].codigo).toBe('ISO/IEC 29110');

    const resNormas = await request(app).get('/api/normas');
    expect(resNormas.status).toBe(200);
    expect(resNormas.body.total).toBe(14);

    const codigos = resNormas.body.normas.map((n: { codigo: string }) => n.codigo);
    expect(codigos).toContain('ISO/IEC 29110-5-3');
    expect(codigos).toContain('ISO/IEC 29110-5-4');
    expect(codigos).toContain('ISO/IEC 29110-5-1-2');

    for (const norma of resNormas.body.normas) {
      expect(norma.enlaceOficial).toMatch(/^https:\/\/www\.iso\.org\/standard\/\d+\.html$/);
      expect(norma.edicion).not.toBe('Edición vigente');
    }
  });

  it('GET /api/normas/:id/items retorna los 40 ítems del Perfil Básico y 5 en las demás partes (105 total)', async () => {
    const { body } = await request(app).get('/api/normas');
    let totalItems = 0;

    for (const norma of body.normas) {
      const res = await request(app).get(`/api/normas/${norma.id}/items`);
      expect(res.status).toBe(200);
      totalItems += res.body.totalItems;

      if (norma.codigo === 'ISO/IEC 29110-5-1-2') {
        expect(res.body.totalItems).toBe(40);
        expect(res.body.apartados.length).toBe(10);
      } else {
        expect(res.body.totalItems).toBe(5);
      }
    }

    expect(totalItems).toBe(105);
  });

  it('Flujo completo autenticado: login -> crear org -> evaluar -> actualizar -> adjuntar evidencia -> tablero -> exportar XLSX/CSV', async () => {
    const loginRes = await request(app).post('/api/login').send({
      correo: 'evaluador@espe.edu.ec',
      password: 'Espe2026!',
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;
    expect(token).toBeTruthy();

    const orgRes = await request(app)
      .post('/api/organizaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombre: 'Laboratorio QA ESPE',
        numero_personas: 5,
        perfil_objetivo: 'Perfil Básico',
      });
    expect(orgRes.status).toBe(201);
    const orgId = orgRes.body.organizacion.id as string;

    const normasRes = await request(app).get('/api/normas?q=29110-5-1-2');
    const normaBasica = normasRes.body.normas[0];
    const itemsRes = await request(app).get(`/api/normas/${normaBasica.id}/items`);
    const itemGP1 = itemsRes.body.items[0];
    const itemGP2 = itemsRes.body.items[1];

    const evalCreate = await request(app)
      .post('/api/evaluaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        organizacion_id: orgId,
        norma_id: normaBasica.id,
        estado_ciclo: 'borrador',
        respuestas: [
          {
            item_id: itemGP1.id,
            valor: 'C',
            rol_aportante: 'GP',
            observacion: 'Enunciado revisado.',
          },
          {
            item_id: itemGP2.id,
            valor: 'P',
            rol_aportante: 'GP',
            observacion: 'Estimación preliminar.',
            accion_mejora: 'Completar estimación de costos.',
            responsable: 'Ariel Morillo',
          },
        ],
      });
    expect(evalCreate.status).toBe(201);
    const evalId = evalCreate.body.evaluacion.id as string;
    const respId = evalCreate.body.evaluacion.respuestas[0].id as string;

    const evRes = await request(app)
      .post(`/api/evaluaciones/${evalId}/evidencias`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        respuesta_id: respId,
        tipo: 'enlace',
        ruta: 'https://github.com/NicolayChillo/ISO-Guia-29110---G1',
        descripcion: 'Acta de enunciado revisado',
        rol_autor: 'GP',
      });
    expect(evRes.status).toBe(201);

    const updRes = await request(app)
      .put(`/api/evaluaciones/${evalId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        estado_ciclo: 'cerrada',
        respuestas: [
          {
            item_id: itemGP2.id,
            valor: 'C',
            rol_aportante: 'GP',
            observacion: 'Estimación aprobada.',
          },
        ],
      });
    expect(updRes.status).toBe(200);
    expect(updRes.body.evaluacion.estadoCiclo).toBe('cerrada');
    expect(updRes.body.metricas.cumple).toBe(2);

    const tabRes = await request(app)
      .get(`/api/tablero/${orgId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(tabRes.status).toBe(200);
    expect(tabRes.body.organizacion.nombre).toBe('Laboratorio QA ESPE');
    expect(tabRes.body.porNorma.length).toBe(1);

    const xlsxRes = await request(app)
      .get(`/api/reportes/${evalId}/exportar?formato=xlsx`)
      .set('Authorization', `Bearer ${token}`);
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml');

    const csvRes = await request(app)
      .get(`/api/reportes/${evalId}/exportar?formato=csv`)
      .set('Authorization', `Bearer ${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
  });
});
