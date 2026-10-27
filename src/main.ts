import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { AppModule } from './app.module.js';
import { configureApp, createAdapter } from './bootstrap.js';
import { AppConfig, ConfigurationModule } from './config/index.js';

async function bootstrap() {
  const configuration = await NestFactory.createApplicationContext(
    ConfigurationModule,
    { logger: false, abortOnError: false },
  );
  const trustedProxy = configuration.get(AppConfig).trustedProxy || false;
  await configuration.close();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createAdapter(trustedProxy),
    {
      routeConflictPolicy: { duplicate: 'error', shadow: 'warn' },
      bufferLogs: true,
    },
  );

  configureApp(app);

  const config = app.get(AppConfig);

  await app.listen(config.port, '0.0.0.0');
}
await bootstrap();
