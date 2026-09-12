import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/* Схема данных приложения. */

export const patients = pgTable('patients', {
  id: uuid('id').primaryKey().defaultRandom(),

  // NOT NULL без внешнего ключа: таблицы `organizations`/`users` ещё не
  // существуют
  organizationId: uuid('organization_id').notNull(),

  displayName: text('display_name').notNull(),

  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),

  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});
