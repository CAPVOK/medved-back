import type { ValidationError } from '@nestjs/common';
import type { FieldError } from './validation-exception.js';

/**
 * Человекочитаемые сообщения по типу нарушения (имени constraint'а
 * `class-validator`, например `isLength`, `isNotEmpty`).
 *
 * Сообщения самого `class-validator` англоязычны и технич ("displayName must
 * be longer than or equal to 1 characters"), поэтому тексты задаются здесь.
 */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  isNotEmpty: 'Значение обязательно.',
  isDefined: 'Значение обязательно.',
  isString: 'Неверный тип значения.',
  isNumber: 'Неверный тип значения.',
  isBoolean: 'Неверный тип значения.',
  isArray: 'Неверный тип значения.',
  isUuid: 'Неверный формат значения.',
  isDateString: 'Неверный формат значения.',
  isEmail: 'Неверный формат значения.',
  isEnum: 'Недопустимое значение.',
  isLength: 'Недопустимая длина значения.',
  minLength: 'Значение слишком короткое.',
  maxLength: 'Значение слишком длинное.',
  min: 'Значение слишком маленькое.',
  max: 'Значение слишком большое.',
  whitelistValidation: 'Передано неизвестное поле.',
};

const DEFAULT_CODE = 'INVALID';
const DEFAULT_MESSAGE = 'Недопустимое значение.';

/**
 * Преобразует `class-validator` errors в field errors.
 *
 * Отвергнутое значение (`error.value`) намеренно отбрасывается: входные
 * данные содержат ФИО и медицинские значения, а ни ответ, ни логи не должны
 * их нести. Наружу уходят только путь к полю и тип нарушения.
 *
 * Рекурсивно разворачивает `children` (вложенные объекты/массивы), собирая
 * плоский список — тот же формат, что был у Zod issues.
 */
export function mapIssues(errors: readonly ValidationError[]): FieldError[] {
  return errors.flatMap((error) => mapOne(error, ''));
}

function mapOne(error: ValidationError, parentPath: string): FieldError[] {
  const field = parentPath
    ? `${parentPath}.${error.property}`
    : error.property;

  const ownErrors = Object.keys(error.constraints ?? {}).map(
    (constraint): FieldError => ({
      field,
      code: constraint.toUpperCase(),
      message: CONSTRAINT_MESSAGES[constraint] ?? DEFAULT_MESSAGE,
    }),
  );

  const childErrors = (error.children ?? []).flatMap((child) =>
    mapOne(child, field),
  );

  const errors = [...ownErrors, ...childErrors];

  // Свойство есть в error, но ни constraints, ни children не заполнены —
  // защита от неизвестного формата ошибки, а не ожидаемый случай.
  return errors.length > 0
    ? errors
    : [{ field, code: DEFAULT_CODE, message: DEFAULT_MESSAGE }];
}
