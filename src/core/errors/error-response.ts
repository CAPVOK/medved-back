import type { FieldError } from './validation-exception.js';

/**
 * Тело ответа при ошибке. Публичный API contract — форма стабильна для всех
 * ошибок, включая непредвиденные.
 */
export interface ErrorResponseBody {
  readonly error: {
    /** Стабильный машинный код. */
    readonly code: string;
    /** Готовый человекочитаемый текст для пользователя. */
    readonly message: string;
    /** Корреляция ответа с логами при обращении в поддержку. */
    readonly requestId: string;

    /** Пофайловые ошибки формы. Присутствует только при VALIDATION_FAILED. */
    readonly details?: readonly FieldError[];
  };
}
