import type { ErrorCode } from './error-code.js';

/**
 * Контекст для логов. Никогда не покидает сервер.
 *
 * Запрещено класть сюда ФИО, диагнозы, medical values, OCR text, содержимое
 * документов, cookies, authorization headers и tokens. Допустимы opaque
 * identifiers и технические значения.
 */
export type LogContext = Record<string, unknown>;

export interface AppExceptionOptions {
  /** Технические детали для логов. Наружу не отдаются. */
  readonly logContext?: LogContext;
  /** Исходная ошибка. Наружу не отдаётся. */
  readonly cause?: unknown;
}

/**
 * Базовое доменное исключение.
 *
 * Намеренно не наследуется от `HttpException`: доменный слой не знает про HTTP,
 * поэтому те же исключения переиспользуются вне HTTP-границы (message consumer,
 * scheduled job). Статус навешивается транспортом на границе.
 *
 * Разделяет две аудитории:
 * - `publicMessage` — человекочитаемый текст, который увидит пользователь;
 * - `logContext` + `cause` — технические детали, только для логов.
 */
export abstract class AppException extends Error {
  abstract readonly code: ErrorCode;
  abstract readonly status: number;

  /** Текст для пользователя. Отдаётся клиенту как `error.message`. */
  abstract readonly publicMessage: string;

  readonly logContext?: LogContext;

  constructor(options: AppExceptionOptions = {}) {
    super(
      undefined,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = new.target.name;
    this.logContext = options.logContext;
  }

  /**
   * Сообщение для логов. По умолчанию совпадает с публичным, но подкласс может
   * дать более техничный текст, не показывая его пользователю.
   */
  get logMessage(): string {
    return this.publicMessage;
  }
}
