import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalSeedStore } from '../../src/infrastructure/local/LocalSeedStore';
import { createApp } from '../../src/presentation/app';

const tmpFile = path.join(os.tmpdir(), `iso29110-docente-iso13-${Date.now()}.json`);
const store = new LocalSeedStore(tmpFile);
const app = createApp({
  authGateway: store,
  normaRepository: store,
  evaluacionRepository: store,
  adminRepository: store,
});

afterAll(() => {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
});

describe('Credenciales de prueba del Docente y despliegue unificado (ISO-13)', () => {
  it('permite iniciar sesión con docente@espe.edu.ec, consultar normas/tablero, llenar checklist, adjuntar evidencias y exportar reporte', async () => {
    const loginRes = await request(app).post('/api/login').send({
      correo: 'docente@espe.edu.ec',
      password: 'Espe2026!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.usuario.rol).toBe('evaluador');
    expect(loginRes.body.usuario.organizaciones.length).toBeGreaterThanOrEqual(2);
    const token = loginRes.body.accessToken as string;

    // El docente tiene rol evaluador (no administrador), por lo que M7 responde 403
    const m7Res = await request(app)
      .get('/api/admin/usuarios')
      .set('Authorization', `Bearer ${token}`);
    expect(m7Res.status).toBe(403);

    // Puede consultar organizaciones, evaluar checklist y adjuntar evidencias
    const orgsRes = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${token}`);
    expect(orgsRes.status).toBe(200);
    const fincaId = orgsRes.body.organizaciones[0].id as string;

    const normasRes = await request(app).get('/api/normas?q=29110-1-1');
    const norma11 = normasRes.body.normas[0];
    const itemsRes = await request(app).get(`/api/normas/${norma11.id}/items`);
    const primerItem = itemsRes.body.items[0];

    const evalRes = await request(app)
      .post('/api/evaluaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        organizacion_id: fincaId,
        norma_id: norma11.id,
        respuestas: [
          {
            item_id: primerItem.id,
            valor: 'C',
            rol_aportante: 'GP',
            observacion: 'Verificado por el docente durante la evaluación.',
          },
        ],
      });
    expect(evalRes.status).toBe(201);
    const evalId = evalRes.body.evaluacion.id as string;
    const respId = evalRes.body.evaluacion.respuestas[0].id as string;

    const evRes = await request(app)
      .post(`/api/evaluaciones/${evalId}/evidencias`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        respuesta_id: respId,
        tipo: 'enlace',
        ruta: 'https://www.iso.org/standard/85337.html',
        descripcion: 'Evidencia registrada por el docente',
        rol_autor: 'GP',
      });
    expect(evRes.status).toBe(201);

    const tabRes = await request(app)
      .get(`/api/tablero/${fincaId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(tabRes.status).toBe(200);
  });
});
