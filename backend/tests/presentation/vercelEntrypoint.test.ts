import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('Entrypoint Serverless de Vercel (api/index.js)', () => {
  const prevSource = process.env.DATA_SOURCE;

  beforeAll(() => {
    process.env.DATA_SOURCE = 'local';
  });

  afterAll(() => {
    if (prevSource === undefined) {
      delete process.env.DATA_SOURCE;
    } else {
      process.env.DATA_SOURCE = prevSource;
    }
  });

  it('exporta la app Express y responde correctamente en /api/health y /api/normas', async () => {
    const entrypoint = path.resolve(__dirname, '../../../api/index.js');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const app = require(entrypoint);

    expect(typeof app).toBe('function');

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');

    const normasRes = await request(app).get('/api/normas');
    expect(normasRes.status).toBe(200);
    expect(normasRes.body.total).toBe(14);
  });
});
