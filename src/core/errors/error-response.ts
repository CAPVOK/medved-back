import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FieldError } from './validation-exception.js';

/**
 * Тело ответа при ошибке. Публичный API contract — форма стабильна для всех
 * ошибок, включая непредвиденные.
 *
 * Класс, а не interface: `GlobalExceptionFilter` строит из него только
 * plain-объекты (структурно совместимые, `new` нигде не вызывается) — но
 * `@nestjs/swagger` умеет читать схему только из декорированных классов, не
 * из чистых TS-типов. Без этого схема ошибки не попадала бы в OpenAPI-документ
 * вообще, несмотря на `@ApiResponse({ status: 404, ... })` на контроллерах.
 */
export class ErrorBodyDto {
  @ApiProperty({
    description: 'Стабильный машинный код.',
    example: 'PATIENT_NOT_FOUND',
  })
  code!: string;

  @ApiProperty({
    description: 'Готовый человекочитаемый текст для пользователя.',
    example: 'Пациент не найден.',
  })
  message!: string;

  @ApiProperty({
    description: 'Корреляция ответа с логами при обращении в поддержку.',
    example: '0b1f3f7a-6e2e-4c9a-9a3a-2f1a7e8c9d10',
  })
  requestId!: string;

  @ApiPropertyOptional({
    description:
      'Пофайловые ошибки формы. Присутствует только при VALIDATION_FAILED.',
    type: [FieldError],
  })
  details?: readonly FieldError[];
}

export class ErrorResponseBody {
  @ApiProperty({ type: ErrorBodyDto })
  readonly error!: ErrorBodyDto;
}
