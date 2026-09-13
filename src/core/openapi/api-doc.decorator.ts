import { applyDecorators, type Type } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { ErrorResponseBody } from '../errors/error-response.js';

export interface ApiDocParam {
  readonly name: string;
  readonly description: string;
}

export interface ApiDocResponse {
  readonly status: number;
  readonly description: string;
  /** Класс модели ответа. Опущено для ответов без тела (например, 204). */
  readonly type?: Type<unknown> | [Type<unknown>];
}

export interface ApiDocOptions {
  readonly summary: string;
  readonly params?: readonly ApiDocParam[];
  readonly response: ApiDocResponse;
  /**
   * HTTP-статусы ошибок, доступных на этом маршруте. Схема всегда одна и та
   * же — `ErrorResponseBody` (ADR-0006) — поэтому здесь достаточно статуса и
   * текста, без повторения схемы на каждом методе.
   */
  readonly errors?: readonly { status: number; description: string }[];
}

/**
 * Вся OpenAPI-документация метода одним вызовом, отдельно от Nest-декораторов
 * маршрутизации (`@Get`, `@Patch`, ...) — они описывают, как Nest диспетчерит
 * запрос, а `@ApiDoc` — как этот маршрут выглядит для клиента.
 *
 * ```ts
 * @Get(':patientId')
 * @ApiDoc({
 *   summary: 'Получить пациента',
 *   params: [{ name: 'patientId', description: 'Идентификатор пациента.' }],
 *   response: { status: 200, description: 'Пациент найден.', type: PatientResponseDto },
 *   errors: [
 *     { status: 400, description: 'Идентификатор пациента имеет неверный формат.' },
 *     { status: 404, description: 'Пациент не найден.' },
 *   ],
 * })
 * findOne(...) {}
 * ```
 */
export function ApiDoc(
  options: ApiDocOptions,
): MethodDecorator & ClassDecorator {
  const decorators = [
    ApiOperation({ summary: options.summary }),
    ...(options.params ?? []).map((param) =>
      ApiParam({ name: param.name, description: param.description }),
    ),
    ApiResponse({
      status: options.response.status,
      description: options.response.description,
      type: options.response.type,
    }),
    ...(options.errors ?? []).map((error) =>
      ApiResponse({
        status: error.status,
        description: error.description,
        type: ErrorResponseBody,
      }),
    ),
  ];

  return applyDecorators(...decorators);
}
