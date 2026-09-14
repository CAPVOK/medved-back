import { HttpStatus, NotFoundException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { GlobalExceptionFilter } from './global-exception.filter.js';
import { defineException } from './define-exception.js';
import { ValidationException } from './validation-exception.js';
import { InternalException } from './common-exceptions.js';
import type { ErrorResponseBody } from './error-response.js';
import type { ErrorReporter } from './error-reporter.js';

class PatientNotFoundException extends defineException({
  code: 'PATIENT_NOT_FOUND',
  status: HttpStatus.NOT_FOUND,
  message: 'Пациент не найден.',
}) {}

function createHost(): {
  host: ArgumentsHost;
  sent: { status?: number; body?: ErrorResponseBody };
} {
  const sent: { status?: number; body?: ErrorResponseBody } = {};
  const reply = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    header() {
      return this;
    },
    send(body: ErrorResponseBody) {
      sent.body = body;
      return this;
    },
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => ({
        id: 'req-1',
        method: 'GET',
        url: '/api/v1/patients/1',
        routeOptions: { url: '/api/v1/patients/:patientId' },
      }),
      getResponse: () => reply,
    }),
  } as unknown as ArgumentsHost;

  return { host, sent };
}

function createFilter() {
  const logger = {
    error: vi.fn<(context: object, message: string) => void>(),
    warn: vi.fn<(context: object, message: string) => void>(),
    setContext: vi.fn<(context: string) => void>(),
  };
  const reporter = { report: vi.fn<ErrorReporter['report']>() };
  const filter = new GlobalExceptionFilter(
    logger as never,
    reporter as unknown as ErrorReporter,
  );

  return { filter, logger, reporter };
}

describe('GlobalExceptionFilter', () => {
  it('renders a domain exception with its code and public message', () => {
    const { filter } = createFilter();
    const { host, sent } = createHost();

    filter.catch(new PatientNotFoundException(), host);

    expect(sent.status).toBe(HttpStatus.NOT_FOUND);
    expect(sent.body).toEqual({
      error: {
        code: 'PATIENT_NOT_FOUND',
        message: 'Пациент не найден.',
        requestId: 'req-1',
      },
    });
  });

  it('hides internals of an unexpected error from the client', () => {
    const { filter, reporter } = createFilter();
    const { host, sent } = createHost();
    const leak = 'column "diagnosis" of patient Иванов И.И.';

    filter.catch(new Error(leak), host);

    expect(sent.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(sent.body?.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(sent.body)).not.toContain(leak);
    expect(reporter.report).toHaveBeenCalledOnce();
  });

  it('keeps the technical detail of an InternalException in logs only', () => {
    const { filter, logger } = createFilter();
    const { host, sent } = createHost();

    filter.catch(new InternalException('S3 bucket unreachable'), host);

    expect(JSON.stringify(sent.body)).not.toContain('S3');
    expect(logger.error).toHaveBeenCalledWith(
      expect.anything(),
      'S3 bucket unreachable',
    );
  });

  it('returns field details for a validation exception', () => {
    const { filter } = createFilter();
    const { host, sent } = createHost();

    filter.catch(
      new ValidationException([
        { field: 'displayName', code: 'TOO_SMALL', message: 'Укажите имя.' },
      ]),
      host,
    );

    expect(sent.status).toBe(HttpStatus.BAD_REQUEST);
    expect(sent.body?.error.details).toEqual([
      { field: 'displayName', code: 'TOO_SMALL', message: 'Укажите имя.' },
    ]);
  });

  it('translates a framework exception instead of forwarding its message', () => {
    const { filter } = createFilter();
    const { host, sent } = createHost();

    filter.catch(new NotFoundException('Cannot GET /api/v1/unknown'), host);

    expect(sent.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Запрашиваемые данные не найдены.',
        requestId: 'req-1',
      },
    });
  });

  it('logs client errors as warnings and does not report them', () => {
    const { filter, logger, reporter } = createFilter();
    const { host } = createHost();

    filter.catch(new PatientNotFoundException(), host);

    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
    expect(reporter.report).not.toHaveBeenCalled();
  });

  it('passes logContext to the logger without exposing it to the client', () => {
    const { filter, logger } = createFilter();
    const { host, sent } = createHost();

    filter.catch(
      new PatientNotFoundException({ logContext: { patientId: 'p-42' } }),
      host,
    );

    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ patientId: 'p-42' }),
      expect.any(String),
    );
    expect(JSON.stringify(sent.body)).not.toContain('p-42');
  });
});
