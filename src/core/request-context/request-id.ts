import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

/** Заголовок, по которому запрос коррелируется между сервисами. */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Входящий `x-request-id` контролируется клиентом, поэтому принимается только
 * ограниченный по длине и алфавиту идентификатор — иначе он становится каналом
 * инъекции в логи.
 */
export function isSafeRequestId(value: string | undefined): value is string {
  return value !== undefined && /^[\w-]{8,128}$/.test(value);
}

/**
 * Возвращает `requestId` для запроса: переиспользует валидный входящий заголовок
 * ради сквозной корреляции, иначе генерирует новый.
 */
export function resolveRequestId(headers: IncomingHttpHeaders): string {
  const incoming = headers[REQUEST_ID_HEADER];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;

  return isSafeRequestId(candidate) ? candidate : randomUUID();
}
