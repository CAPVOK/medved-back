import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AppConfig } from './app-config.js';
import { resolveNodeEnvironment, validateEnvironment } from './environment.js';

const nodeEnvironment = resolveNodeEnvironment();

const envFilePath = [
  `.env.${nodeEnvironment}.local`,
  `.env.${nodeEnvironment}`,
  '.env.local',
  '.env',
];

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      envFilePath,
      ignoreEnvFile: nodeEnvironment === 'production',
      validate: validateEnvironment,
    }),
  ],
  providers: [AppConfig],
  exports: [AppConfig],
})
export class ConfigurationModule {}
