import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from '../../src/app.module.js';
import { configureApp, createAdapter } from '../../src/bootstrap.js';
import {
  DATABASE_CONNECTION,
  type Database,
} from '../../src/database/database.module.js';
import { patients } from '../../src/database/schema.js';

/**
 * Поднимает приложение для e2e так же, как это делает production bootstrap.
 *
 * ```ts
 * let app: NestFastifyApplication;
 * beforeAll(async () => { app = await createTestApp(); });
 * afterAll(async () => { await resetDatabase(app); await app.close(); });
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

/**
 * Очищает данные, созданные e2e-прогоном.
 *
 * e2e-тесты пишут в реальную БД (staging-конфигурация, `DATABASE_URL` из
 * `vitest.config.e2e.ts`)
 */
export async function resetDatabase(
  app: NestFastifyApplication,
): Promise<void> {
  const db = app.get<Database>(DATABASE_CONNECTION);

  await db.delete(patients);
}
