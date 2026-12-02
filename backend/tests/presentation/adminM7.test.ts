import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalSeedStore } from '../../src/infrastructure/local/LocalSeedStore';
import { createApp } from '../../src/presentation/app';

const tmpFile = path.join(os.tmpdir(), `iso29110-admin-m7-${Date.now()}.json`);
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

describe('Módulo M7 — Administración y Extensibilidad § 4.1 / RF-15 (ISO-11)', () => {
  it('rechaza con 401 sin token y con 403 cuando un evaluador o consultor intenta acceder a /api/admin/*', async () => {
    const sinToken = await request(app).get('/api/admin/usuarios');
    expect(sinToken.status).toBe(401);

    const loginEval = await request(app).post('/api/login').send({
      correo: 'evaluador@espe.edu.ec',
      password: 'Espe2026!',
    });
    expect(loginEval.status).toBe(200);

    const conEvaluador = await request(app)
      .get('/api/admin/usuarios')
      .set('Authorization', `Bearer ${loginEval.body.accessToken}`);
    expect(conEvaluador.status).toBe(403);

    const intentoCrearFamilia = await request(app)
      .post('/api/admin/familias')
      .set('Authorization', `Bearer ${loginEval.body.accessToken}`)
      .send({
        codigo: 'ISO/IEC 25010',
        nombre: 'Calidad de producto de software',
      });
    expect(intentoCrearFamilia.status).toBe(403);
  });

  it('permite al administrador demostrar extensibilidad (§ 4.1): CRUD completo de familia, norma, apartado e ítem', async () => {
    const loginAdmin = await request(app).post('/api/login').send({
      correo: 'admin@espe.edu.ec',
      password: 'Espe2026!',
    });
    expect(loginAdmin.status).toBe(200);
    const adminToken = loginAdmin.body.accessToken as string;

    // 1. Crear nueva familia (ISO/IEC 25010)
    const famRes = await request(app)
      .post('/api/admin/familias')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        codigo: 'ISO/IEC 25010',
        nombre: 'SQuaRE — Modelos de calidad de sistemas y software',
        descripcion: 'Familia incorporada dinámicamente desde M7 para demostrar extensibilidad.',
      });
    expect(famRes.status).toBe(201);
    const familiaId = famRes.body.familia.id as string;

    // Verificar que aparece en el catálogo público GET /api/familias
    const listFam = await request(app).get('/api/familias');
    expect(listFam.body.familias.some((f: { id: string }) => f.id === familiaId)).toBe(true);

    // Editar familia
    const famUpd = await request(app)
      .put(`/api/admin/familias/${familiaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: 'ISO/IEC 25010 (SQuaRE Actualizado)',
      });
    expect(famUpd.status).toBe(200);
    expect(famUpd.body.familia.nombre).toContain('SQuaRE Actualizado');

    // 2. Crear norma dentro de la nueva familia
    const normaRes = await request(app)
      .post('/api/admin/normas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        familia_id: familiaId,
        codigo: 'ISO/IEC 25010:2023',
        titulo: 'Modelo de calidad del producto de software',
        edicion: '2023',
        tipo: 'guias',
        proposito: 'Evaluar las características de calidad del producto de software.',
        audiencia: 'Equipos de desarrollo, QA y auditores.',
        introduccion: 'Define nueve características de calidad del producto según la edición vigente.',
        enlace_oficial: 'https://www.iso.org/standard/78176.html',
        tipo_acceso: 'catalogo_iso',
        fuentes_consultadas: 'ISO/IEC 25010:2023 — Catálogo oficial ISO.',
        orden: 1,
      });
    expect(normaRes.status).toBe(201);
    const normaId = normaRes.body.norma.id as string;

    // Editar norma
    const normaUpd = await request(app)
      .put(`/api/admin/normas/${normaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titulo: 'Modelo de calidad del producto SQuaRE',
      });
    expect(normaUpd.status).toBe(200);
    expect(normaUpd.body.norma.titulo).toBe('Modelo de calidad del producto SQuaRE');

    // 3. Crear apartado para la nueva norma
    const apRes = await request(app)
      .post('/api/admin/apartados')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        norma_id: normaId,
        codigo: 'CAL.1',
        proceso: 'CAL',
        nombre: 'Adecuación funcional y mantenibilidad',
        orden: 1,
      });
    expect(apRes.status).toBe(201);
    const apartadoId = apRes.body.apartado.id as string;

    const listAp = await request(app)
      .get(`/api/admin/normas/${normaId}/apartados`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listAp.status).toBe(200);
    expect(listAp.body.apartados).toHaveLength(1);

    // 4. Crear ítem de verificación
    const itemRes = await request(app)
      .post('/api/admin/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        apartado_id: apartadoId,
        codigo: 'CAL.1.1',
        enunciado: 'Se verificó la completitud funcional respecto a los requisitos especificados.',
        producto_esperado: 'Matriz de cobertura funcional',
        roles_vse: ['AN', 'PR'],
        orden: 1,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.item.id as string;

    // Verificar en endpoint público GET /api/normas/:id/items
    const publicItems = await request(app).get(`/api/normas/${normaId}/items`);
    expect(publicItems.status).toBe(200);
    expect(publicItems.body.totalItems).toBe(1);
    expect(publicItems.body.items[0].codigo).toBe('CAL.1.1');

    // Editar ítem
    const itemUpd = await request(app)
      .put(`/api/admin/items/${itemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        enunciado: 'Se verificó la completitud y corrección funcional del software.',
        roles_vse: ['AN', 'PR', 'LT'],
      });
    expect(itemUpd.status).toBe(200);
    expect(itemUpd.body.item.rolesVse).toContain('LT');

    // Eliminar ítem, apartado, norma y familia
    expect(
      (
        await request(app)
          .delete(`/api/admin/items/${itemId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .delete(`/api/admin/apartados/${apartadoId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .delete(`/api/admin/normas/${normaId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app)
          .delete(`/api/admin/familias/${familiaId}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);
  });

  it('permite al administrador gestionar usuarios y roles (crear, autenticar, actualizar rol y eliminar)', async () => {
    const loginAdmin = await request(app).post('/api/login').send({
      correo: 'admin@espe.edu.ec',
      password: 'Espe2026!',
    });
    const adminToken = loginAdmin.body.accessToken as string;

    const orgsRes = await request(app)
      .get('/api/organizaciones')
      .set('Authorization', `Bearer ${adminToken}`);
    const orgId = orgsRes.body.organizaciones[0].id as string;

    const createRes = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nombre: 'Auditor Invitado ESPE',
        correo: 'auditor.m7@espe.edu.ec',
        password: 'ClaveAuditor2026!',
        rol: 'evaluador',
        rol_vse_predeterminado: 'LT',
        organizaciones: [
          {
            organizacionId: orgId,
            rolesVse: ['LT', 'DIS'],
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const nuevoUserId = createRes.body.usuario.id as string;

    // El usuario creado puede iniciar sesión inmediatamente
    const loginNuevo = await request(app).post('/api/login').send({
      correo: 'auditor.m7@espe.edu.ec',
      password: 'ClaveAuditor2026!',
    });
    expect(loginNuevo.status).toBe(200);
    expect(loginNuevo.body.usuario.rol).toBe('evaluador');

    // Actualizar su rol a consultor
    const updUser = await request(app)
      .put(`/api/admin/usuarios/${nuevoUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rol: 'consultor',
        rol_vse_predeterminado: 'CL',
      });
    expect(updUser.status).toBe(200);
    expect(updUser.body.usuario.rol).toBe('consultor');

    // Impedir que el administrador se elimine a sí mismo
    const selfDel = await request(app)
      .delete(`/api/admin/usuarios/${loginAdmin.body.usuario.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfDel.status).toBe(400);

    // Eliminar usuario de prueba creado
    const delRes = await request(app)
      .delete(`/api/admin/usuarios/${nuevoUserId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});
