import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Данные, доступные в пределах одного запроса без передачи через сигнатуры.
 */
export interface RequestContext {
  readonly requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Выполняет `callback` в пределах контекста запроса.
 *
 * Всё, что запущено синхронно или асинхронно внутри `callback`, видит тот же
 * контекст через `getRequestContext` / `getRequestId`. Подходит для не-HTTP
 * входов (message consumer, scheduled job), где есть явная точка входа.
 */
export function runWithRequestContext<T>(
  context: RequestContext,
  callback: () => T,
): T {
  return storage.run(context, callback);
}

/**
 * Входит в контекст запроса без обёртки колбэка.
 *
 * Для Fastify `onRequest` hook: он лишь помечает начало запроса и сразу отдаёт
 * управление, поэтому обернуть остаток обработки в `run` нельзя. `enterWith`
 * удерживает контекст до конца асинхронной цепочки запроса.
 */
export function enterRequestContext(context: RequestContext): void {
  storage.enterWith(context);
}

/**
 * Текущий контекст запроса, либо `undefined` вне запроса (bootstrap, scheduled
 * job, message consumer) — вызывающий сам решает, критично ли это.
 */
export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Текущий `requestId`, либо `undefined` вне запроса. */
export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
