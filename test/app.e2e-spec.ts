import { testHeaders } from './support/auth.fixture.js';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { createTestApp, resetDatabase } from './support/e2e-app.js';

/**
 * Кросс-модульные проверки: приложение поднимается тем же bootstrap, что и
 * production, и корректно отвечает на запросы вне любого модуля.
 *
 * Контракты конкретных модулей проверяются в `<module>.e2e-spec.ts`.
 */
describe('App (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp(true);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('boots and serves a known route', async () => {
    const response = await app.inject({
      headers: testHeaders(app),
      method: 'GET',
      url: '/api/v1/patients',
    });

    expect(response.statusCode).toBe(200);
  });

  it('answers an unknown route with the shared error contract', async () => {
    const response = await app.inject({
      headers: testHeaders(app),
      method: 'GET',
      url: '/api/v1/does-not-exist',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: { code: 'NOT_FOUND' },
    });
  });
});
