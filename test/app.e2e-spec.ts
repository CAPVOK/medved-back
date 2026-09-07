import { Test, TestingModule } from '@nestjs/testing';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './../src/app.module.js';
import { patientResponseSchema } from './../src/modules/patients/dto/patient-response.dto.js';

describe('App (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        transform: true,
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  it('POST /api/v1/patients creates a patient', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      payload: { displayName: 'Test Patient' },
    });

    expect(response.statusCode).toBe(201);
    expect(patientResponseSchema.parse(response.json())).toMatchObject({
      displayName: 'Test Patient',
    });
  });

  it('POST /api/v1/patients rejects an invalid body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      payload: { displayName: '' },
    });

    expect(response.statusCode).toBe(400);
  });

  it('GET /api/v1/patients returns the patients list', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      payload: { displayName: 'Another Test Patient' },
    });
    const createdPatient = patientResponseSchema.parse(createResponse.json());

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/patients',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toContainEqual(createdPatient);
  });

  it('GET /api/v1/patients/:patientId returns one patient', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      payload: { displayName: 'Requested Test Patient' },
    });
    const createdPatient = patientResponseSchema.parse(createResponse.json());

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/patients/${createdPatient.id}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      id: createdPatient.id,
      displayName: 'Requested Test Patient',
    });
  });

  it('GET /api/v1/patients/:patientId rejects an invalid patientId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/patients/1234`,
    });

    expect(response.statusCode).toBe(400);
  });

  afterAll(async () => {
    await app.close();
  });
});
