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

  get appOrigin(): string {
    return this.configService.get('APP_ORIGIN', { infer: true });
  }
  get sessionHours(): number {
    return this.configService.get('SESSION_HOURS', { infer: true });
  }
  get sessionIdleMinutes(): number {
    return this.configService.get('SESSION_IDLE_MINUTES', { infer: true });
  }
  get trustedProxy(): string {
    return this.configService.get('TRUSTED_PROXY', { infer: true });
  }
  get secureCookie(): boolean {
    return this.appOrigin.startsWith('https://');
  }
  get sessionCookieName(): string {
    return this.secureCookie ? '__Host-medved-session' : 'medved-session';
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', { infer: true });
  }
}
