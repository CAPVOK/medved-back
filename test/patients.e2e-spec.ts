import { testHeaders } from './support/auth.fixture.js';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { createTestApp, resetDatabase } from './support/e2e-app.js';
import { createPatient } from './support/patients.fixture.js';

const UNKNOWN_PATIENT_ID = '1b2ffbd4-9a4f-4c9e-8f0a-2c7a5f6d1e3b';

describe('Patients (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp(true);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  describe('POST /api/v1/patients', () => {
    it('creates a patient and returns the response contract', async () => {
      const response = await app.inject({
        headers: testHeaders(app),
        method: 'POST',
        url: '/api/v1/patients',
        payload: { displayName: 'Тестовый пациент' },
      });

      expect(response.statusCode).toBe(201);

      expect(response.json()).toMatchObject({
        id: expect.any(String),
        displayName: 'Тестовый пациент',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('rejects an empty displayName with a field error', async () => {
      const response = await app.inject({
        headers: testHeaders(app),
        method: 'POST',
        url: '/api/v1/patients',
        payload: { displayName: '' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: {
          code: 'VALIDATION_FAILED',
          details: [{ field: 'displayName', code: 'ISLENGTH' }],
        },
      });
    });

    it('rejects an unknown property', async () => {
      const response = await app.inject({
        headers: testHeaders(app),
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
        headers: testHeaders(app),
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
        headers: testHeaders(app),
        method: 'GET',
        url: `/api/v1/patients/${created.id}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(created);
    });

    it('reports a missing patient with the domain code', async () => {
      const response = await app.inject({
        headers: testHeaders(app),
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
        headers: testHeaders(app),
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

  describe('PATCH /api/v1/patients/:patientId', () => {
    it('updates displayName and bumps updatedAt', async () => {
      const created = await createPatient(app, 'До обновления');

      const response = await app.inject({
        headers: testHeaders(app),
        method: 'PATCH',
        url: `/api/v1/patients/${created.id}`,
        payload: { displayName: 'После обновления' },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toMatchObject({
        id: created.id,
        displayName: 'После обновления',
      });
      expect(new Date(body.updatedAt).getTime()).toBeGreaterThanOrEqual(
        new Date(created.updatedAt).getTime(),
      );
    });

    it('reports a missing patient with the domain code', async () => {
      const response = await app.inject({
        headers: testHeaders(app),
        method: 'PATCH',
        url: `/api/v1/patients/${UNKNOWN_PATIENT_ID}`,
        payload: { displayName: 'Новое имя' },
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({
        error: { code: 'PATIENT_NOT_FOUND' },
      });
    });
  });

  describe('DELETE /api/v1/patients/:patientId', () => {
    it('deletes a patient and makes it unreachable afterwards', async () => {
      const created = await createPatient(app, 'На удаление');

      const deleteResponse = await app.inject({
        headers: testHeaders(app),
        method: 'DELETE',
        url: `/api/v1/patients/${created.id}`,
      });

      expect(deleteResponse.statusCode).toBe(204);

      const getResponse = await app.inject({
        headers: testHeaders(app),
        method: 'GET',
        url: `/api/v1/patients/${created.id}`,
      });

      expect(getResponse.statusCode).toBe(404);
    });

    it('excludes a deleted patient from the list', async () => {
      const created = await createPatient(app, 'Скрытый после удаления');

      await app.inject({
        headers: testHeaders(app),
        method: 'DELETE',
        url: `/api/v1/patients/${created.id}`,
      });

      const listResponse = await app.inject({
        headers: testHeaders(app),
        method: 'GET',
        url: '/api/v1/patients',
      });

      expect(listResponse.json()).not.toContainEqual(
        expect.objectContaining({ id: created.id }),
      );
    });

    it('reports deleting an already-deleted patient as not found', async () => {
      const created = await createPatient(app, 'Дважды удаляемый');

      await app.inject({
        headers: testHeaders(app),
        method: 'DELETE',
        url: `/api/v1/patients/${created.id}`,
      });
      const secondDelete = await app.inject({
        headers: testHeaders(app),
        method: 'DELETE',
        url: `/api/v1/patients/${created.id}`,
      });

      expect(secondDelete.statusCode).toBe(404);
      expect(secondDelete.json()).toMatchObject({
        error: { code: 'PATIENT_NOT_FOUND' },
      });
    });
  });
});
