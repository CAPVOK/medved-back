import { resolveNodeEnvironment, validateEnvironment } from './environment.js';

describe('environment configuration', () => {
  it('coerces numeric values and applies defaults', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
      }),
    ).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
    });
  });

  it('rejects invalid values without including their contents', () => {
    const invalidValue = 'not-a-url';

    let caught: unknown;

    try {
      validateEnvironment({ DATABASE_URL: invalidValue });
    } catch (error) {
      caught = error;
    }

    // Присвоение вне `catch`, а не `expect` внутри него: если функция
    // перестанет бросать, тест должен упасть на этой проверке, а не молча
    // пройти без единого выполненного assert.
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe(
      'Invalid environment variables: DATABASE_URL',
    );
    expect((caught as Error).message).not.toContain(invalidValue);
  });

  it('rejects an unsupported NODE_ENV', () => {
    expect(() => resolveNodeEnvironment('preview')).toThrow(
      'Invalid environment variables: NODE_ENV',
    );
  });
});
