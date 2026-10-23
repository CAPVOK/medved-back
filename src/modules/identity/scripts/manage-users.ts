import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { z } from 'zod';
import { ConfigurationModule } from '../../../config/index.js';
import { DatabaseModule } from '../../../database/index.js';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
} from '../password.js';
import { IdentityRepository } from '../persistence/identity.repository.js';

@Module({
  imports: [ConfigurationModule, DatabaseModule],
  providers: [IdentityRepository],
})
class AdministrationModule {}

async function prompt(label: string, hidden = false): Promise<string> {
  if (!process.stdin.isTTY) throw new Error('Interactive terminal required');
  const muted = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const reader = createInterface({
    input: process.stdin,
    output: hidden ? muted : process.stdout,
    terminal: true,
  });
  try {
    if (hidden) process.stdout.write(label);
    return await new Promise<string>((resolve, reject) => {
      reader.once('SIGINT', () => reject(new Error('Cancelled')));
      reader.question(hidden ? '' : label, resolve);
    });
  } finally {
    reader.close();
    if (hidden) process.stdout.write('\n');
  }
}

async function main(): Promise<void> {
  const operation = process.argv[2];
  if (
    !['create', 'reset', 'disable', 'cleanup'].includes(operation) ||
    process.argv.length !== 3
  ) {
    process.stderr.write(
      'Usage: npm run auth:manage -- create|reset|disable|cleanup\n',
    );
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.createApplicationContext(AdministrationModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    const repository = app.get(IdentityRepository);
    if (operation === 'cleanup') {
      await repository.cleanup();
    } else {
      const email = z
        .email()
        .max(254)
        .parse((await prompt('Email: ')).trim().toLowerCase());
      if (operation === 'disable') {
        if (!(await repository.disableUser(email)))
          throw new Error('User not found');
      } else {
        const password = await prompt('Начальный пароль (ввод скрыт): ', true);
        if (
          password.length < MIN_PASSWORD_LENGTH ||
          password.length > MAX_PASSWORD_LENGTH
        )
          throw new Error('Invalid password length');
        if (password !== (await prompt('Повторите пароль: ', true)))
          throw new Error('Passwords differ');
        const passwordHash = await hashPassword(password);
        if (operation === 'create')
          await repository.provision(email, passwordHash);
        else if (!(await repository.resetPassword(email, passwordHash)))
          throw new Error('User not found');
      }
    }
    process.stdout.write('Готово.\n');
  } finally {
    await app.close();
  }
}

try {
  await main();
} catch {
  // Never print database errors: they can contain identifiers or credentials.
  process.stderr.write(
    'Операция не выполнена. Проверьте команду, email, подключение к БД и совпадение паролей (15–128 символов).\n',
  );
  process.exitCode = 1;
}
