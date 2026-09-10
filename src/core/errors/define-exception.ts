import { AppException, type AppExceptionOptions } from './app-exception.js';
import type { ErrorCode } from './error-code.js';

export interface ExceptionDefinition {
  readonly code: ErrorCode;
  readonly status: number;
  /** Текст для пользователя. Готовая человекочитаемая строка. */
  readonly message: string;
}

/**
 * Конкретный подкласс `AppException`: абстрактные члены уже реализованы
 * определением, поэтому наследник не обязан их переопределять.
 */
export type ConcreteAppException = AppException & {
  readonly code: ErrorCode;
  readonly status: number;
  readonly publicMessage: string;
};

export type AppExceptionClass = new (
  options?: AppExceptionOptions,
) => ConcreteAppException;

/**
 * Объявляет класс исключения из его определения.
 *
 * Позволяет описывать доменные ошибки декларативно, не повторяя boilerplate
 * подкласса:
 *
 * ```ts
 * export class PatientNotFoundException extends defineException({
 *   code: 'PATIENT_NOT_FOUND',
 *   status: HttpStatus.NOT_FOUND,
 *   message: 'Пациент не найден',
 * }) {}
 * ```
 */
export function defineException(
  definition: ExceptionDefinition,
): AppExceptionClass {
  return class DefinedException extends AppException {
    readonly code = definition.code;
    readonly status = definition.status;
    readonly publicMessage = definition.message;
  };
}
