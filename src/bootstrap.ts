import { ValidationPipe } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Logger } from 'nestjs-pino';

import { mapIssues, ValidationException } from './core/errors/index.js';
import {
  enterRequestContext,
  REQUEST_ID_HEADER,
  resolveRequestId,
} from './core/request-context/index.js';

/**
 * Fastify-адаптер приложения.
 *
 * `genReqId` — единственное место, где формируется `req.id`: Fastify вызывает
 * его на каждый запрос до middleware, поэтому `nestjs-pino` и фильтр получают
 * уже готовый идентификатор. Штатный `requestIdHeader` не задаётся — он подставил
 * бы заголовок клиента без валидации.
 *
 * `onRequest` hook открывает `RequestContext` в самом начале обработки, до
 * guards и pipes, поэтому `getRequestId()` доступен в любом слое, включая
 * `GlobalExceptionFilter`. `onSend` hook возвращает тот же `requestId` в
 * заголовке `x-request-id` на любом ответе — успешном и ошибочном.
 */
export function createAdapter(): FastifyAdapter {
  const adapter = new FastifyAdapter({
    genReqId: (request: FastifyRequest['raw']) =>
      resolveRequestId(request.headers),
  });

  const instance = adapter.getInstance();

  instance.addHook(
    'onRequest',
    (request: FastifyRequest, _reply: FastifyReply, done: () => void) => {
      enterRequestContext({ requestId: String(request.id) });
      done();
    },
  );

  instance.addHook(
    'onSend',
    (
      request: FastifyRequest,
      reply: FastifyReply,
      payload: unknown,
      done: (error: Error | null, payload?: unknown) => void,
    ) => {
      reply.header(REQUEST_ID_HEADER, String(request.id));
      done(null, payload);
    },
  );

  return adapter;
}

/**
 * Настройка приложения, общая для production bootstrap и e2e-тестов.
 *
 * Держится в одном месте, чтобы тесты проверяли ту же конфигурацию, что
 * работает в production.
 */
export function configureApp(app: NestFastifyApplication): void {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) => new ValidationException(mapIssues(errors)),
    }),
  );

  // Без этого Nest не подписывается на SIGTERM/SIGINT, и `onModuleDestroy`
  // никогда не вызывается при остановке процесса
  app.enableShutdownHooks();

  setupSwagger(app);
}

/**
 * OpenAPI-документация.
 */
function setupSwagger(app: NestFastifyApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Medved API')
    .setVersion('0.0.1')
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('api/docs', app, document);
}
