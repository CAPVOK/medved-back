import {
  type ArgumentMetadata,
  Injectable,
  ParseUUIDPipe,
} from '@nestjs/common';

import { ValidationException } from '../errors/index.js';

/**
 * `ParseUUIDPipe`, приводящий ошибку к общему контракту валидации.
 *
 * Имя поля берётся из метаданных аргумента, поэтому клиент получает привязку к
 * конкретному параметру без настройки на каждом маршруте:
 *
 * ```ts
 * findOne(@Param('patientId', ParseUuidPipe) patientId: string) {}
 * ```
 */
@Injectable()
export class ParseUuidPipe extends ParseUUIDPipe {
  constructor() {
    super({ version: '4' });
  }

  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<string> {
    try {
      return (await super.transform(value, metadata)) as string;
    } catch {
      throw new ValidationException([
        {
          field: metadata.data ?? 'id',
          code: 'INVALID_FORMAT',
          message: 'Неверный формат идентификатора.',
        },
      ]);
    }
  }
}
