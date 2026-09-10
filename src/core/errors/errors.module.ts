import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';

import { ErrorReporter, NoopErrorReporter } from './error-reporter.js';
import { GlobalExceptionFilter } from './global-exception.filter.js';

/**
 * Регистрирует единый обработчик ошибок.
 *
 * Фильтр объявлен через `APP_FILTER`, а не `app.useGlobalFilters()`, чтобы
 * получить доступ к DI — логгеру и reporter.
 */
@Module({
  providers: [
    { provide: ErrorReporter, useClass: NoopErrorReporter },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
  ],
  exports: [ErrorReporter],
})
export class ErrorsModule {}
