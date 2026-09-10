import type { ArgumentMetadata } from '@nestjs/common';
import { ParseUuidPipe } from './parse-uuid.pipe.js';
import { ValidationException } from '../errors/index.js';

const UUID = '1b2ffbd4-9a4f-4c9e-8f0a-2c7a5f6d1e3b';

function metadata(data?: string): ArgumentMetadata {
  return { type: 'param', data };
}

describe('ParseUuidPipe', () => {
  const pipe = new ParseUuidPipe();

  it('passes a valid uuid through', async () => {
    await expect(pipe.transform(UUID, metadata('patientId'))).resolves.toBe(
      UUID,
    );
  });

  it('names the rejected field after the route parameter', async () => {
    const error = await pipe
      .transform('1234', metadata('documentId'))
      .catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).fieldErrors).toEqual([
      {
        field: 'documentId',
        code: 'INVALID_FORMAT',
        message: 'Неверный формат идентификатора.',
      },
    ]);
  });

  it('rejects a non-string value', async () => {
    await expect(pipe.transform(42, metadata('patientId'))).rejects.toBeInstanceOf(
      ValidationException,
    );
  });

  it('falls back when the parameter is unnamed', async () => {
    const error = (await pipe
      .transform('1234', metadata())
      .catch((thrown: unknown) => thrown)) as ValidationException;

    expect(error.fieldErrors[0]?.field).toBe('id');
  });
});
