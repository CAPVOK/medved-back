import { HttpStatus } from '@nestjs/common';
import { AppException, type AppExceptionOptions } from './app-exception.js';
import { CommonErrorCode } from './error-code.js';
import { defineException } from './define-exception.js';

/* 
  Общие исключения, не принадлежащие конкретному домену.
  Доменные ошибки объявляются в `<module>.errors.ts` своего модуля.
*/

export class UnauthorizedException extends defineException({
  code: CommonErrorCode.UNAUTHORIZED,
  status: HttpStatus.UNAUTHORIZED,
  message: 'Требуется вход в систему.',
}) {}

export class ForbiddenException extends defineException({
  code: CommonErrorCode.FORBIDDEN,
  status: HttpStatus.FORBIDDEN,
  message: 'Недостаточно прав для выполнения операции.',
}) {}

export class RateLimitedException extends defineException({
  code: CommonErrorCode.RATE_LIMITED,
  status: HttpStatus.TOO_MANY_REQUESTS,
  message: 'Слишком много запросов. Повторите попытку позже.',
}) {}

/**
 * Непредвиденный сбой. Публичный текст всегда нейтрален: детали произошедшего
 * попадают только в логи.
 */
export class InternalException extends AppException {
  readonly code = CommonErrorCode.INTERNAL_ERROR;
  readonly status = HttpStatus.INTERNAL_SERVER_ERROR;
  readonly publicMessage =
    'Не удалось выполнить операцию. Попробуйте позже или обратитесь в поддержку.';

  constructor(
    private readonly detail: string,
    options: AppExceptionOptions = {},
  ) {
    super(options);
  }

  override get logMessage(): string {
    return this.detail;
  }
}
