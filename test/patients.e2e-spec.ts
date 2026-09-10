import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { patientResponseSchema } from '../src/modules/patients/dto/patient-response.dto.js';
import { createTestApp } from './support/e2e-app.js';
import { createPatient } from './support/patients.fixture.js';

const UNKNOWN_PATIENT_ID = '1b2ffbd4-9a4f-4c9e-8f0a-2c7a5f6d1e3b';

describe('Patients (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/patients', () => {
    it('creates a patient and returns the response contract', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/patients',
        payload: { displayName: 'Тестовый пациент' },
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(() => patientResponseSchema.parse(body)).not.toThrow();
      expect(body).toMatchObject({
        id: expect.any(String),
        displayName: 'Тестовый пациент',
        createdAt: expect.any(String),
      });
    });

    it('rejects an empty displayName with a field error', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/patients',
        payload: { displayName: '' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: {
          code: 'VALIDATION_FAILED',
          details: [{ field: 'displayName', code: 'TOO_SMALL' }],
        },
      });
    });

    it('rejects an unknown property', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/patients',
        payload: { displayName: 'Тест', role: 'admin' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_FAILED');
    });
  });

  describe('GET /api/v1/patients', () => {
    it('returns the created patient in the list', async () => {
      const created = await createPatient(app, 'Пациент из списка');

      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/patients',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toContainEqual(created);
    });
  });

  describe('GET /api/v1/patients/:patientId', () => {
    it('returns a single patient by id', async () => {
      const created = await createPatient(app, 'Запрошенный пациент');

      const response = await app.inject({
        method: 'GET',
        url: `/api/v1/patients/${created.id}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(created);
    });

    it('reports a missing patient with the domain code', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/v1/patients/${UNKNOWN_PATIENT_ID}`,
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({
        error: {
          code: 'PATIENT_NOT_FOUND',
          message: 'Пациент не найден.',
        },
      });
    });

    it('rejects a malformed patientId as a field error', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/patients/1234',
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: {
          code: 'VALIDATION_FAILED',
          details: [{ field: 'patientId', code: 'INVALID_FORMAT' }],
        },
      });
    });
  });
});
