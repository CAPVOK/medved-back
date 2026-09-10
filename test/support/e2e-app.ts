import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from '../../src/app.module.js';
import { configureApp, createAdapter } from '../../src/bootstrap.js';

/**
 * Поднимает приложение для e2e так же, как это делает production bootstrap.
 *
 * ```ts
 * let app: NestFastifyApplication;
 * beforeAll(async () => { app = await createTestApp(); });
 * afterAll(async () => { await app.close(); });
 * ```
 */
export async function createTestApp(): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app =
    moduleRef.createNestApplication<NestFastifyApplication>(createAdapter());

  configureApp(app);

  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return app;
}
