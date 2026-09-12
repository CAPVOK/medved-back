import {
  Inject,
  Injectable,
  Module,
  type OnModuleDestroy,
} from '@nestjs/common';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';

import { AppConfig } from '../config/app-config.js';
import { ConfigurationModule } from '../config/configuration.module.js';
import * as schema from './schema.js';

export type Database = PostgresJsDatabase<typeof schema>;

export const DATABASE_CONNECTION = Symbol('DATABASE_CONNECTION');

/**
 * Держит `postgres` соединение отдельно от Drizzle-обёртки — только ради
 * корректного `.end()` при остановке приложения.
 */
@Injectable()
class DatabaseConnection implements OnModuleDestroy {
  readonly sql: Sql;
  readonly db: Database;

  constructor(config: AppConfig) {
    this.sql = postgres(config.databaseUrl, {
      // Дефолт библиотеки — 30с; при недоступной БД приложение висело бы на
      // старте почти полминуты вместо быстрого и предсказуемого отказа.
      connect_timeout: 5,
      // Дефолт — `null` (соединение не закрывается по простою никогда).
      // 30с освобождает пул от простаивающих соединений между запросами.
      idle_timeout: 30,
      // Профилактическая ротация: соединение переоткрывается раз в 30 минут,
      // а не живёт вечно — снижает риск скопления сессий, зависших на стороне
      // управляемого Postgres после сетевых сбоев.
      max_lifetime: 60 * 30,
    });
    this.db = drizzle(this.sql, { schema });
  }

  async onModuleDestroy(): Promise<void> {
    await this.sql.end();
  }
}

@Module({
  imports: [ConfigurationModule],
  providers: [
    DatabaseConnection,
    {
      provide: DATABASE_CONNECTION,
      inject: [DatabaseConnection],
      useFactory: (connection: DatabaseConnection) => connection.db,
    },
  ],
  exports: [DATABASE_CONNECTION],
})
export class DatabaseModule {}

export function InjectDatabase(): ParameterDecorator {
  return Inject(DATABASE_CONNECTION);
}
