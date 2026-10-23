import { testHeaders } from './auth.fixture.js';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import type { PatientResponseDto } from '../../src/modules/patients/index.js';

/**
 * Создаёт пациента через публичный API и возвращает разобранный ответ.
 *
 * Убирает из тестов повторяющийся «POST + parse», позволяя каждому тесту
 * сосредоточиться на проверяемом поведении.
 */
export async function createPatient(
  app: NestFastifyApplication,
  displayName = 'Тестовый пациент',
): Promise<PatientResponseDto> {
  const response = await app.inject({
    headers: testHeaders(app),
    method: 'POST',
    url: '/api/v1/patients',
    payload: { displayName },
  });

  if (response.statusCode !== 201) {
    throw new Error(
      `Не удалось создать пациента: ${response.statusCode} ${response.payload}`,
    );
  }

  return response.json() as PatientResponseDto;
}
