/**
 * Адрес e2e-базы в одном месте: его читают и `vitest.config.e2e.ts`, и
 * `global-setup`, и `e2e-app`.
 *
 * Имя базы проверяется на каждом использовании: e2e очищает таблицы целиком,
 * поэтому указать рабочую базу в `TEST_DATABASE_URL` должно быть невозможно,
 * а не просто не рекомендовано.
 */
const TEST_DATABASE_NAME = 'medved_auth_test';

/** Сервис `postgres-test` из `docker-compose.yml`. */
const DEFAULT_TEST_DATABASE_URL = `postgres://medved:medved@127.0.0.1:55439/${TEST_DATABASE_NAME}`;

export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
  assertTestDatabase(url);
  return url;
}

export function assertTestDatabase(url = process.env.DATABASE_URL): void {
  if (
    new URL(url ?? 'postgres://localhost/').pathname !==
    `/${TEST_DATABASE_NAME}`
  ) {
    throw new Error(
      `A dedicated ${TEST_DATABASE_NAME} database is required for e2e`,
    );
  }
}
