import '../setup.js';
import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../../src/app.js';
import { config } from '../../src/config.js';

it('serves public health with security headers and the configured browser origin', async () => {
  const origin = config.frontendUrls[0];
  await request(app).get('/health').set('Origin', origin)
    .expect('Access-Control-Allow-Origin', origin)
    .expect('X-Content-Type-Options', 'nosniff')
    .expect(200, { status: 'ok' });
  const other = await request(app).get('/health').set('Origin', 'https://untrusted.invalid').expect(200);
  expect(other.headers['access-control-allow-origin']).toBeUndefined();
});

it('uses the shared error format and never echoes a broken body', async () => {
  await request(app).get('/unknown').expect(404, {
    code: 'NOT_FOUND', error: 'The requested record was not found.', details: null,
  });
  await request(app).post('/api/auth/login').type('json').send('{')
    .expect(400, { error: 'Check the request format.', code: 'INVALID_BODY', details: null });
});
