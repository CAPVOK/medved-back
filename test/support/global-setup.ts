import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

import { testDatabaseUrl } from './test-database.js';

/**
 * Приводит выделенную e2e-базу к текущим миграциям перед прогоном.
 *
 * Без этого шага `npm run test:e2e` зависел бы от того, применил ли кто-то
 * миграции руками: схема молча отставала бы от `src/database/schema.ts`,
 * а падения выглядели бы как ошибки тестов.
 */
export default async function setup(): Promise<void> {
  const sql = postgres(testDatabaseUrl(), {
    max: 1,
    connect_timeout: 5,
    onnotice: () => {},
  });

  try {
    await migrate(drizzle(sql), {
      migrationsFolder: './src/database/migrations',
    });
  } catch (cause) {
    throw new Error(
      'Не удалось подготовить e2e-базу. Запустите `docker compose up -d postgres-test` ' +
        'или задайте TEST_DATABASE_URL на отдельную базу medved_auth_test.',
      { cause },
    );
  } finally {
    await sql.end();
  }
}
