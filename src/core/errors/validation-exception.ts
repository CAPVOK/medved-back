import { HttpStatus } from '@nestjs/common';
import { AppException, type AppExceptionOptions } from './app-exception.js';
import { CommonErrorCode } from './error-code.js';

export interface FieldError {
  /** Путь к полю в формате `items.0.name`. */
  readonly field: string;
  /** Машинный код нарушения, например `TOO_SHORT`. */
  readonly code: string;
  /** Человекочитаемый текст для конкретного поля. */
  readonly message: string;
}

/**
 * Ошибка валидации входных данных.
 */
export class ValidationException extends AppException {
  readonly code = CommonErrorCode.VALIDATION_FAILED;
  readonly status = HttpStatus.BAD_REQUEST;
  readonly publicMessage = 'Проверьте правильность заполнения полей.';

  constructor(
    readonly fieldErrors: readonly FieldError[],
    options: AppExceptionOptions = {},
  ) {
    super(options);
  }

  override get logMessage(): string {
    const fields = this.fieldErrors.map((error) => error.field).join(', ');

    return `Validation failed: ${fields || 'unknown'}`;
  }
}
