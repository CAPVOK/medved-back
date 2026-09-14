import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { PinoLogger } from 'nestjs-pino';

import { REQUEST_ID_HEADER, getRequestId } from '../request-context/index.js';
import { AppException } from './app-exception.js';
import { CommonErrorCode } from './error-code.js';
import type { ErrorResponseBody } from './error-response.js';
import { ErrorReporter } from './error-reporter.js';
import { ValidationException } from './validation-exception.js';

/** Нейтральный текст для непредвиденных сбоев: детали остаются в логах. */
const INTERNAL_MESSAGE =
  'Не удалось выполнить операцию. Попробуйте позже или обратитесь в поддержку.';

/**
 * Публичные тексты для ошибок, порождённых самим фреймворком (неизвестный
 * маршрут, неподдерживаемый Content-Type, превышение лимита тела). Сообщения
 * Nest для них англоязычны и техничны.
 */
const HTTP_STATUS_ERRORS: Record<number, { code: string; message: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    code: CommonErrorCode.VALIDATION_FAILED,
    message: 'Некорректный запрос.',
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: CommonErrorCode.UNAUTHORIZED,
    message: 'Требуется вход в систему.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: CommonErrorCode.FORBIDDEN,
    message: 'Недостаточно прав для выполнения операции.',
  },
  [HttpStatus.NOT_FOUND]: {
    code: CommonErrorCode.NOT_FOUND,
    message: 'Запрашиваемые данные не найдены.',
  },
  [HttpStatus.METHOD_NOT_ALLOWED]: {
    code: CommonErrorCode.METHOD_NOT_ALLOWED,
    message: 'Операция недоступна для этого ресурса.',
  },
  [HttpStatus.CONFLICT]: {
    code: CommonErrorCode.CONFLICT,
    message: 'Данные были изменены. Обновите страницу и повторите попытку.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: CommonErrorCode.PAYLOAD_TOO_LARGE,
    message: 'Размер запроса превышает допустимый.',
  },
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: {
    code: CommonErrorCode.UNSUPPORTED_MEDIA_TYPE,
    message: 'Неподдерживаемый формат данных.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: CommonErrorCode.RATE_LIMITED,
    message: 'Слишком много запросов. Повторите попытку позже.',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: CommonErrorCode.SERVICE_UNAVAILABLE,
    message: 'Сервис временно недоступен. Повторите попытку позже.',
  },
};

interface NormalizedError {
  readonly status: number;
  readonly body: ErrorResponseBody;
  readonly logMessage: string;
  readonly logContext: Record<string, unknown>;
}

/**
 * Единственная точка преобразования исключения в HTTP-ответ.
 *
 * Гарантирует три вещи:
 * - клиент всегда получает одну и ту же форму ответа с готовым текстом;
 * - технические детали непредвиденной ошибки не покидают сервер;
 * - каждая ошибка попадает в лог ровно один раз, с `requestId`.
 */
@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: PinoLogger,
    private readonly errorReporter: ErrorReporter,
  ) {
    // Обычный `PinoLogger` + `setContext()`, а не `@InjectPinoLogger(context)`:
    // тот регистрирует провайдер `PinoLogger:<context>` через side-effect при
    // импорте модуля с декоратором — порядок относительно `LoggerModule.
    // forRootAsync()` в `logging.module.ts` не гарантирован (ESM import order,
    // легко ломается перестановкой импортов) и реально ломался так на проде.
    this.logger.setContext(GlobalExceptionFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    // Контекст запроса — основной источник; `request.id` как fallback на случай,
    // если ошибка возникла до `onRequest` hook.
    const requestId = getRequestId() ?? request.id;

    const normalized = this.normalize(exception, requestId);

    this.log(exception, normalized, request);

    if (normalized.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.errorReporter.report({
        code: normalized.body.error.code,
        requestId,
        error: exception,
        context: normalized.logContext,
      });
    }

    void reply
      .status(normalized.status)
      .header(REQUEST_ID_HEADER, requestId)
      .send(normalized.body);
  }

  private normalize(exception: unknown, requestId: string): NormalizedError {
    if (exception instanceof ValidationException) {
      return {
        status: exception.status,
        body: {
          error: {
            code: exception.code,
            message: exception.publicMessage,
            requestId,
            details: exception.fieldErrors,
          },
        },
        logMessage: exception.logMessage,
        logContext: {
          // Пути полей безопасны; сами значения в field errors не попадают.
          fields: exception.fieldErrors.map((error) => error.field),
          ...exception.logContext,
        },
      };
    }

    if (exception instanceof AppException) {
      return {
        status: exception.status,
        body: {
          error: {
            code: exception.code,
            message: exception.publicMessage,
            requestId,
          },
        },
        logMessage: exception.logMessage,
        logContext: { ...exception.logContext },
      };
    }

    if (exception instanceof HttpException) {
      return this.normalizeHttpException(exception, requestId);
    }

    // Непредвиденная ошибка: наружу уходит только нейтральный текст.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        error: {
          code: CommonErrorCode.INTERNAL_ERROR,
          message: INTERNAL_MESSAGE,
          requestId,
        },
      },
      logMessage:
        exception instanceof Error ? exception.message : 'Unhandled exception',
      logContext: {},
    };
  }

  /**
   * Исключения Nest и Fastify отображаются по статусу.
   *
   * Их собственный `message` не используется: он англоязычен, а у ошибок
   * парсинга тела может содержать фрагмент исходных данных.
   */
  private normalizeHttpException(
    exception: HttpException,
    requestId: string,
  ): NormalizedError {
    const status = exception.getStatus();
    const known = HTTP_STATUS_ERRORS[status];

    const fallback =
      status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? { code: CommonErrorCode.INTERNAL_ERROR, message: INTERNAL_MESSAGE }
        : {
            code: CommonErrorCode.VALIDATION_FAILED,
            message: 'Некорректный запрос.',
          };

    const { code, message } = known ?? fallback;

    return {
      status,
      body: { error: { code, message, requestId } },
      logMessage: exception.message,
      logContext: {},
    };
  }

  private log(
    exception: unknown,
    normalized: NormalizedError,
    request: FastifyRequest,
  ): void {
    const context = {
      err:
        normalized.status >= HttpStatus.INTERNAL_SERVER_ERROR
          ? exception
          : undefined,
      // Дублирует `requestId` на верхнем уровне записи: pino-http кладёт его
      // только в auto-лог "request completed", который для ошибок отключён.
      requestId: normalized.body.error.requestId,
      errorCode: normalized.body.error.code,
      statusCode: normalized.status,
      method: request.method,
      route: request.routeOptions?.url ?? request.url,
      ...normalized.logContext,
    };

    // Ожидаемые ошибки клиента не являются сбоями сервиса, поэтому 4xx не
    // поднимают уровень до error и не создают ложных алертов.
    if (normalized.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(context, normalized.logMessage);
    } else {
      this.logger.warn(context, normalized.logMessage);
    }
  }
}
