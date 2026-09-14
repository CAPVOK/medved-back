import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

import { AppConfig, ConfigurationModule } from '../../config/index.js';
import { REDACTED_PATHS, REDACTION_CENSOR } from './redaction.js';

/**
 * Structured JSON logging.
 *
 * Каждая строка лога несёт `requestId`, что позволяет собрать полную историю
 * запроса и связать её с `requestId` из ответа клиенту. Сам идентификатор
 * формирует `genReqId` Fastify-адаптера (см. `bootstrap.ts`).
 */
const pinoLoggerModule = LoggerModule.forRootAsync({
  imports: [ConfigurationModule],
  inject: [AppConfig],
  useFactory: (config: AppConfig) => ({
    pinoHttp: {
      level: config.logLevel,

      // кладёт `req.id` в каждую строку запроса как top-level поле
      quietReqLogger: true,
      customAttributeKeys: { reqId: 'requestId' },

      redact: { paths: REDACTED_PATHS, censor: REDACTION_CENSOR },

      // Тела запроса и ответа не логируются: они содержат медицинские и
      // персональные данные. Из `req` остаётся только путь; `id` и `method`
      // уже идут top-level (`requestId`) и из `GlobalExceptionFilter`.
      serializers: {
        req: (request: { url: string }) => ({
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
});

/**
 * `nestjs-pino`'s `LoggerModule` не глобальный: без явного `exports` здесь
 * `PinoLogger`/`@InjectPinoLogger()` доступны только внутри `LoggingModule`,
 * а не другим модулям, импортированным рядом в `AppModule` (`ErrorsModule` в
 * частности, через `GlobalExceptionFilter`).
 */
@Module({
  imports: [pinoLoggerModule],
  exports: [pinoLoggerModule],
})
export class LoggingModule {}

/** Идентификаторы не должны попадать в query params (baseline §17). */
function stripQuery(url: string): string {
  const separator = url.indexOf('?');

  return separator === -1 ? url : url.slice(0, separator);
}
