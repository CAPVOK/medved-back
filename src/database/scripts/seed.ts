import { and, eq, ne, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { z } from 'zod';

import { resolveNodeEnvironment } from '../../config/environment.js';

import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
} from '../../modules/identity/password.js';
import {
  memberships,
  organizations,
  passwordCredentials,
  patients,
  sessions,
  users,
} from '../schema.js';

/**
 * Приводит local/staging БД в состояние «можно сразу войти»: кабинет,
 * дев-врач с паролем из `.env` и синтетические пациенты в этом кабинете.
 *
 * Идемпотентно: повторный прогон обновляет пароль врача и не плодит
 * пациентов. Обязательная смена начального пароля снимается намеренно —
 * иначе каждый прогон требовал бы ручного шага перед доступом к данным.
 *
 * Не для production: там доступ выдаёт оператор командой
 * `npm run auth:manage -- create`, а эта команда отказывает по `NODE_ENV`.
 * `DEV_SEED_*` читает только она — в схему конфигурации приложения эти
 * переменные не входят.
 *
 * Запускается из `dist` (`npm run db:seed` собирает проект сам): импорт
 * других файлов репозитория не работает под `--experimental-strip-types`,
 * который не резолвит `.js`-специфаеры в `.ts`-файлы.
 */

/** Кабинет дев-врача. Фиксированный id делает прогон идемпотентным. */
const DEV_ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001';

/**
 * Совпадает с примером email в `LoginDto`, чтобы «Try it out» в Swagger
 * работал без правки поля. Переопределяется `DEV_SEED_EMAIL`.
 */
const DEFAULT_DEV_EMAIL = 'doctor@medved.local';

const DEV_PATIENTS = [
  'Тестов Тест Тестович',
  'Синтетикова Синтетика Синтетиковна',
  'Пробный Пробий Пробиевич',
];

function requireDevEnvironment(): void {
  if (resolveNodeEnvironment() === 'production') {
    throw new Error(
      'Seed is for local and staging only; NODE_ENV=production is refused',
    );
  }
}

function requireDevCredentials(): { email: string; password: string } {
  const password = process.env.DEV_SEED_PASSWORD ?? '';
  if (!password) {
    throw new Error(
      `DEV_SEED_PASSWORD is required (${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters); add it to .env`,
    );
  }
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `DEV_SEED_PASSWORD must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`,
    );
  }

  // Формат проверяется здесь, а не только в `LoginDto`: врач с адресом,
  // который не проходит `@IsEmail`, создался бы молча и не смог бы войти.
  const email = z
    .email()
    .max(254)
    .safeParse(
      (process.env.DEV_SEED_EMAIL || DEFAULT_DEV_EMAIL).trim().toLowerCase(),
    );
  if (!email.success) {
    throw new Error('DEV_SEED_EMAIL is not a valid email address');
  }

  return { email: email.data, password };
}

async function main(): Promise<void> {
  requireDevEnvironment();
  const { email, password } = requireDevCredentials();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to seed the database');
  }

  const passwordHash = await hashPassword(password);
  const client = postgres(databaseUrl, { max: 1, connect_timeout: 5 });
  const db = drizzle(client);

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(organizations)
        .values({ id: DEV_ORGANIZATION_ID, active: true })
        .onConflictDoUpdate({
          target: organizations.id,
          set: { active: true },
        });

      const [user] = await tx
        .insert(users)
        .values({ email })
        .onConflictDoUpdate({ target: users.email, set: { active: true } })
        .returning({ id: users.id });

      // Врач мог быть создан раньше через `auth:manage -- create` и иметь
      // активный membership в своём кабинете, а partial unique index
      // допускает только один активный на пользователя. Дев-сид переселяет
      // его в дев-кабинет, деактивируя остальные вместо падения.
      await tx
        .update(memberships)
        .set({ active: false })
        .where(
          and(
            eq(memberships.userId, user.id),
            ne(memberships.organizationId, DEV_ORGANIZATION_ID),
          ),
        );

      await tx
        .insert(memberships)
        .values({ userId: user.id, organizationId: DEV_ORGANIZATION_ID })
        .onConflictDoUpdate({
          target: [memberships.organizationId, memberships.userId],
          set: { active: true },
        });

      await tx
        .insert(passwordCredentials)
        .values({ userId: user.id, passwordHash, mustChangePassword: false })
        .onConflictDoUpdate({
          target: passwordCredentials.userId,
          set: {
            passwordHash,
            mustChangePassword: false,
            updatedAt: sql`now()`,
          },
        });

      // Пароль сменился — прежние сессии этого врача недействительны.
      await tx.delete(sessions).where(eq(sessions.userId, user.id));

      const existing = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.organizationId, DEV_ORGANIZATION_ID))
        .limit(1);
      if (existing.length === 0) {
        await tx.insert(patients).values(
          DEV_PATIENTS.map((displayName) => ({
            organizationId: DEV_ORGANIZATION_ID,
            displayName,
          })),
        );
      }
    });
  } finally {
    await client.end();
  }

  // Пароль не печатается: он уже есть в вашем `.env`.
  console.log(`Дев-врач готов: ${email}`);
  console.log(`Кабинет: ${DEV_ORGANIZATION_ID}`);
  // Не Swagger: он отдаётся с origin бэкенда и не проходит CSRF-проверку
  // изменяющих запросов. См. раздел «Вход» в README.
  console.log('Вход: страница входа фронтенда либо curl, см. README');
}

try {
  await main();
} catch (error) {
  // Короткая причина вместо дампа запроса с параметрами: в параметры
  // попадают email и хеш пароля.
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  process.stderr.write(
    `Сид не выполнен: ${cause instanceof Error ? cause.message : String(cause)}\n`,
  );
  process.exitCode = 1;
}
