import { Test, TestingModule } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './../src/app.module.js';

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
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  it('GET /api/v1/patients returns the patients list placeholder', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/patients',
    });

    expect(response.statusCode).toBe(200);
    expect(response.payload).toBe('List of patients');
  });

  it('GET /api/v1/patients/:patientId returns one patient placeholder', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/patients/patient-123',
    });

    expect(response.statusCode).toBe(200);
    expect(response.payload).toBe('Patient patient-123');
  });

  afterAll(async () => {
    await app.close();
  });
});
