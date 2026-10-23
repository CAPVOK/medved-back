import { authorizeTestApp } from './auth.fixture.js';
import { assertTestDatabase } from './test-database.js';
import {
  authRateLimits,
  memberships,
  organizations,
  passwordCredentials,
  sessions,
  users,
} from '../../src/database/index.js';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from '../../src/app.module.js';
import { configureApp, createAdapter } from '../../src/bootstrap.js';
import {
  DATABASE_CONNECTION,
  type Database,
  patients,
} from '../../src/database/index.js';

/**
 * Поднимает приложение для e2e так же, как это делает production bootstrap.
 *
 * ```ts
 * let app: NestFastifyApplication;
 * beforeAll(async () => { app = await createTestApp(); });
 * afterAll(async () => { await resetDatabase(app); await app.close(); });
 * ```
 */
export async function createTestApp(
  authenticated = false,
): Promise<NestFastifyApplication> {
  assertTestDatabase();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app =
    moduleRef.createNestApplication<NestFastifyApplication>(createAdapter());

  configureApp(app);

  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  if (authenticated) await authorizeTestApp(app);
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
  assertTestDatabase();
  const db = app.get<Database>(DATABASE_CONNECTION);

  await db.delete(patients);
  await db.delete(sessions);
  await db.delete(passwordCredentials);
  await db.delete(memberships);
  await db.delete(users);
  await db.delete(organizations);
  await db.delete(authRateLimits);
}
