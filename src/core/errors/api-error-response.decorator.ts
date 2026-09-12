import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseBody } from './error-response.js';

/**
 * Композитный декоратор для документирования ошибки на конкретном методе:
 *
 * ```ts
 * @ApiErrorResponse(404, 'Пациент не найден.')
 * findOne(...) {}
 * ```
 *
 * Без него `@ApiResponse({ status: 404, description: '...' })` без `type`
 * не даёт `@nestjs/swagger` схемы тела — тело ошибки в документе не
 * появляется вообще, только код статуса. Схема одна и та же для всех кодов
 * (ADR-0006, единый error contract), поэтому декоратор подставляет
 * `ErrorResponseBody` сам — вызывающему методу схему указывать не нужно.
 */
export function ApiErrorResponse(
  status: number,
  description: string,
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiResponse({ status, description, type: ErrorResponseBody }),
  );
}
