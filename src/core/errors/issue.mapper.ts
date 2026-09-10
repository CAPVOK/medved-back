import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FieldError } from './validation-exception.js';

/**
 * Человекочитаемые сообщения по типу нарушения.
 *
 * Сообщения самого валидатора англоязычны и техничны ("Too small: expected
 * string to have >=1 characters"), поэтому тексты задаются здесь.
 */
const ISSUE_MESSAGES: Record<string, string> = {
  invalid_type: 'Неверный тип значения.',
  too_small: 'Значение слишком короткое или маленькое.',
  too_big: 'Значение слишком длинное или большое.',
  invalid_format: 'Неверный формат значения.',
  invalid_value: 'Недопустимое значение.',
  not_multiple_of: 'Недопустимое значение.',
  unrecognized_keys: 'Передано неизвестное поле.',
  invalid_union: 'Недопустимое значение.',
  invalid_key: 'Недопустимый ключ.',
  invalid_element: 'Недопустимый элемент.',
  custom: 'Недопустимое значение.',
};

const DEFAULT_CODE = 'INVALID';
const DEFAULT_MESSAGE = 'Недопустимое значение.';

/**
 * Преобразует issues валидации в field errors.
 *
 * Отвергнутое значение намеренно отбрасывается: входные данные содержат ФИО и
 * медицинские значения, а ни ответ, ни логи не должны их нести. Наружу уходят
 * только путь к полю и тип нарушения.
 */
export function mapIssues(
  issues: readonly StandardSchemaV1.Issue[],
): FieldError[] {
  return issues.map((issue) => {
    const code = readIssueCode(issue);

    return {
      field: formatPath(issue.path),
      code: code?.toUpperCase() ?? DEFAULT_CODE,
      message: (code && ISSUE_MESSAGES[code]) ?? DEFAULT_MESSAGE,
    } satisfies FieldError;
  });
}

function formatPath(path: StandardSchemaV1.Issue['path']): string {
  if (!path || path.length === 0) {
    return 'body';
  }

  return path
    .map((segment) =>
      typeof segment === 'object' && segment !== null && 'key' in segment
        ? String(segment.key)
        : String(segment),
    )
    .join('.');
}

/**
 * Спецификация Standard Schema не требует `code`, но Zod его предоставляет.
 * При отсутствии используется нейтральный fallback.
 */
function readIssueCode(
  issue: StandardSchemaV1.Issue,
): string | undefined {
  const code = (issue as { code?: unknown }).code;

  return typeof code === 'string' ? code : undefined;
}
