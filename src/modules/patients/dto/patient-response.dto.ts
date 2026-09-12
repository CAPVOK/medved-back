import { ApiProperty } from '@nestjs/swagger';

export class PatientResponseDto {
  @ApiProperty({
    description: 'Идентификатор пациента.',
    example: '240cc1b2-7ed0-43e6-b1c0-fb1455f3322a',
  })
  id!: string;

  @ApiProperty({
    description: 'Отображаемое имя пациента.',
    example: 'Иванов Иван Иванович',
  })
  displayName!: string;

  @ApiProperty({
    description: 'Дата и время создания записи.',
    example: '2026-09-12T22:05:22.417Z',
  })
  createdAt!: string;

  @ApiProperty({
    description: 'Дата и время последнего изменения записи.',
    example: '2026-09-12T22:05:22.490Z',
  })
  updatedAt!: string;
}
