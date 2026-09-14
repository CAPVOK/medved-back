import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';

import { LoggingModule } from '../logging/index.js';
import { ErrorReporter, NoopErrorReporter } from './error-reporter.js';
import { GlobalExceptionFilter } from './global-exception.filter.js';

/**
 * Регистрирует единый обработчик ошибок.
 *
 * Фильтр объявлен через `APP_FILTER`, а не `app.useGlobalFilters()`, чтобы
 * получить доступ к DI — логгеру и reporter.
 *
 * `LoggingModule` импортирован явно: `GlobalExceptionFilter` внедряет
 * `PinoLogger` через `@InjectPinoLogger()`, а Nest не делится провайдерами
 * между модулями только потому, что оба стоят рядом в `AppModule.imports`.
 */
@Module({
  imports: [LoggingModule],
  providers: [
    { provide: ErrorReporter, useClass: NoopErrorReporter },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
  ],
  exports: [ErrorReporter],
})
export class ErrorsModule {}
