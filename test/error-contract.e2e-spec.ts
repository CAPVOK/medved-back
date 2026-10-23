import { testHeaders } from './support/auth.fixture.js';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { createTestApp, resetDatabase } from './support/e2e-app.js';

/**
 * Гарантии слоя ошибок на живом HTTP.
 *
 * Проверяет инфраструктуру, а не бизнес-логику: маршруты patients здесь —
 * лишь удобный способ спровоцировать каждый тип ошибки.
 */
describe('Error contract (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp(true);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('wraps every error in { code, message, requestId }', async () => {
    const response = await app.inject({
      headers: testHeaders(app),
      method: 'GET',
      url: '/api/v1/patients/1b2ffbd4-9a4f-4c9e-8f0a-2c7a5f6d1e3b',
    });

    expect(response.json()).toEqual({
      error: {
        code: expect.any(String),
        message: expect.any(String),
        requestId: expect.any(String),
      },
    });
  });

  it('returns a requestId that matches the x-request-id header', async () => {
    const response = await app.inject({
      headers: testHeaders(app),
      method: 'GET',
      url: '/api/v1/patients/not-a-uuid',
    });

    const { requestId } = response.json().error;

    expect(requestId).toEqual(expect.any(String));
    expect(response.headers['x-request-id']).toBe(requestId);
  });

  it('propagates an inbound x-request-id for cross-service correlation', async () => {
    const inbound = 'trace-0123456789abcdef';

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/patients/not-a-uuid',
      headers: { ...testHeaders(app), 'x-request-id': inbound },
    });

    expect(response.json().error.requestId).toBe(inbound);
    expect(response.headers['x-request-id']).toBe(inbound);
  });

  it('translates a framework 404 instead of forwarding its message', async () => {
    const response = await app.inject({
      headers: testHeaders(app),
      method: 'GET',
      url: '/api/v1/unknown-route',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: {
        code: 'NOT_FOUND',
        message: 'Запрашиваемые данные не найдены.',
      },
    });
    // Технический текст Nest ("Cannot GET ...") наружу не уходит.
    expect(response.payload).not.toContain('Cannot GET');
  });

  it('does not echo a submitted value back in a validation error', async () => {
    const patientName = 'Иванов Иван Иванович';

    const response = await app.inject({
      headers: testHeaders(app),
      method: 'POST',
      url: '/api/v1/patients',
      payload: { displayName: patientName.repeat(20) },
    });

    expect(response.statusCode).toBe(400);
    expect(response.payload).not.toContain(patientName);
  });

  it('rejects a spoofed x-request-id and generates a safe one', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/patients/not-a-uuid',
      headers: { ...testHeaders(app), 'x-request-id': 'bad id with spaces' },
    });

    expect(response.json().error.requestId).not.toBe('bad id with spaces');
    expect(response.json().error.requestId).toEqual(expect.any(String));
  });
});
