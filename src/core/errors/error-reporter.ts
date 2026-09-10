import { Injectable } from '@nestjs/common';

export interface ErrorReport {
  readonly code: string;
  readonly requestId: string;
  readonly error: unknown;
  readonly context: Record<string, unknown>;
}

/**
 * Точка расширения под error-monitoring platform.
 *
 * Платформа не выбрана (ADR-0002), поэтому по умолчанию используется noop:
 * фильтр уже вызывает reporter, и подключение трекера сводится к подмене
 * провайдера без изменения фильтра.
 *
 * Реализация обязана соблюдать те же ограничения на передаваемые данные, что и
 * логи, и учитывать регион хранения telemetry.
 */
@Injectable()
export abstract class ErrorReporter {
  abstract report(report: ErrorReport): void;
}

@Injectable()
export class NoopErrorReporter extends ErrorReporter {
  report(): void {
    // Трекер не выбран — отчёты не отправляются.
  }
}
