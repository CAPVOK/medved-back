import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

import { configureApp, createAdapter } from '../src/bootstrap.js';
import { LoggingModule } from '../src/core/logging/logging.module.js';
import { ErrorsModule } from '../src/core/errors/index.js';
import { getRequestId } from '../src/core/request-context/index.js';
import { ConfigurationModule } from '../src/config/configuration.module.js';

/** Провайдер в глубине графа: если id виден здесь, он виден и репозиторию. */
@Injectable()
class EchoService {
  currentRequestId(): string | undefined {
    return getRequestId();
  }
}

@Controller('__ctx')
class EchoController {
  constructor(private readonly echo: EchoService) {}

  @Get()
  read(): { requestId: string | undefined } {
    return { requestId: this.echo.currentRequestId() };
  }
}

@Module({
  imports: [ConfigurationModule, LoggingModule, ErrorsModule],
  controllers: [EchoController],
  providers: [EchoService],
})
class ContextProbeModule {}

describe('Request context (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ContextProbeModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createAdapter(),
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('makes requestId readable from a service without passing it through', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/__ctx' });

    expect(response.statusCode).toBe(200);
    expect(response.json().requestId).toEqual(expect.any(String));
  });

  it('reuses a valid inbound x-request-id all the way to the service', async () => {
    const inbound = 'trace-e2e-context-001';

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/__ctx',
      headers: { 'x-request-id': inbound },
    });

    expect(response.json().requestId).toBe(inbound);
    expect(response.headers['x-request-id']).toBe(inbound);
  });

  it('matches the requestId seen by the service with the one in the error body', async () => {
    const inbound = 'trace-e2e-context-002';

    const ok = await app.inject({
      method: 'GET',
      url: '/api/v1/__ctx',
      headers: { 'x-request-id': inbound },
    });
    const missing = await app.inject({
      method: 'GET',
      url: '/api/v1/__ctx/nope',
      headers: { 'x-request-id': inbound },
    });

    expect(ok.json().requestId).toBe(inbound);
    expect(missing.json().error.requestId).toBe(inbound);
  });
});
