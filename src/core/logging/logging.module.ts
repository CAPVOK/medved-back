import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

import { AppConfig } from '../../config/app-config.js';
import { ConfigurationModule } from '../../config/configuration.module.js';
import { REDACTED_PATHS, REDACTION_CENSOR } from './redaction.js';

/**
 * Structured JSON logging.
 *
 * Каждая строка лога несёт `requestId`, что позволяет собрать полную историю
 * запроса и связать её с `requestId` из ответа клиенту. Сам идентификатор
 * формирует `genReqId` Fastify-адаптера (см. `bootstrap.ts`).
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigurationModule],
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.logLevel,

          // Ключ `requestId` вместо pino-дефолтного `reqId` — для единообразия
          // с телом ответа об ошибке. Значение берётся из `req.id`, который
          // формирует `genReqId` адаптера.
          customAttributeKeys: { reqId: 'requestId' },

          redact: { paths: REDACTED_PATHS, censor: REDACTION_CENSOR },

          // Тела запроса и ответа не логируются: они содержат медицинские и
          // персональные данные. Из запроса берутся только метаданные.
          serializers: {
            req: (request: { method: string; url: string; id: string }) => ({
              id: request.id,
              method: request.method,
              url: stripQuery(request.url),
            }),
            res: (response: { statusCode: number }) => ({
              statusCode: response.statusCode,
            }),
          },

          // Ошибки логирует GlobalExceptionFilter — он знает доменный код и
          // контекст. Здесь они заглушаются, иначе на запрос приходится две
          // записи, причём вторая без этих сведений.
          customLogLevel: (_request, response, error) =>
            error || response.statusCode >= 400 ? 'silent' : 'info',

          transport:
            config.environment === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
  ],
})
export class LoggingModule {}

/** Идентификаторы не должны попадать в query params (baseline §17). */
function stripQuery(url: string): string {
  const separator = url.indexOf('?');

  return separator === -1 ? url : url.slice(0, separator);
}
