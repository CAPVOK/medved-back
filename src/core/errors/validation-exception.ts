import { HttpStatus } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { AppException, type AppExceptionOptions } from './app-exception.js';
import { CommonErrorCode } from './error-code.js';

/**
 * Class, а не interface: только так `@nestjs/swagger` может отрендерить схему
 * в OpenAPI-документ (см. `error-response.ts`). Используется и как тип
 * (`readonly field: string` и т.п.), и как значение для `@ApiProperty({ type })`
 * — `GlobalExceptionFilter`/`issue.mapper.ts` строят только plain-объекты,
 * `new FieldError()` нигде не вызывается.
 */
export class FieldError {
  /** Путь к полю в формате `items.0.name`. */
  @ApiProperty({
    description: 'Путь к полю в формате `items.0.name`.',
    example: 'displayName',
  })
  readonly field!: string;

  /** Машинный код нарушения, например `ISLENGTH`. */
  @ApiProperty({ description: 'Машинный код нарушения.', example: 'ISLENGTH' })
  readonly code!: string;

  /** Человекочитаемый текст для конкретного поля. */
  @ApiProperty({
    description: 'Человекочитаемый текст для конкретного поля.',
    example: 'Недопустимая длина значения.',
  })
  readonly message!: string;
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
