import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  EnvironmentVariables,
  LogLevel,
  NodeEnvironment,
} from './environment.js';

@Injectable()
export class AppConfig {
  constructor(
    private readonly configService: ConfigService<EnvironmentVariables, true>,
  ) {}

  get environment(): NodeEnvironment {
    return this.configService.get('NODE_ENV', { infer: true });
  }

  get port(): number {
    return this.configService.get('PORT', { infer: true });
  }

  get logLevel(): LogLevel {
    return this.configService.get('LOG_LEVEL', { infer: true });
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', { infer: true });
  }
}
