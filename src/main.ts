import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from './app.module.js';
import { configureApp, createAdapter } from './bootstrap.js';
import { AppConfig } from './config/app-config.js';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createAdapter(),
    {
      routeConflictPolicy: { duplicate: 'error', shadow: 'warn' },
      bufferLogs: true,
    },
  );

  configureApp(app);

  const config = app.get(AppConfig);

  await app.listen(config.port);
}
await bootstrap();
