import { resolveNodeEnvironment, validateEnvironment } from './environment.js';

describe('environment configuration', () => {
  it('coerces numeric values and applies defaults', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
      }),
    ).toEqual({
      APP_ORIGIN: 'http://localhost:5173',
      SESSION_HOURS: 12,
      SESSION_IDLE_MINUTES: 30,
      TRUSTED_PROXY: '',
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
  it('requires a canonical HTTPS origin in production', () => {
    const base = {
      DATABASE_URL: 'postgres://localhost/test',
      NODE_ENV: 'production',
    };
    expect(() => validateEnvironment(base)).toThrow('APP_ORIGIN');
    expect(() =>
      validateEnvironment({ ...base, APP_ORIGIN: 'https://example.test/path' }),
    ).toThrow('APP_ORIGIN');
    expect(
      validateEnvironment({ ...base, APP_ORIGIN: 'https://example.test' })
        .APP_ORIGIN,
    ).toBe('https://example.test');
  });

  it.each(['true', '*', 'ingress.example.test', '10.0.0.0/64', '10.0.0.1/8/8'])(
    'rejects %s as a trusted proxy',
    (TRUSTED_PROXY) => {
      expect(() =>
        validateEnvironment({
          DATABASE_URL: 'postgres://localhost/test',
          TRUSTED_PROXY,
        }),
      ).toThrow('TRUSTED_PROXY');
    },
  );

  it.each(['', 'loopback', '10.0.0.1', '10.0.0.0/8, 192.168.0.1', '::1/128'])(
    'accepts %s as a trusted proxy',
    (TRUSTED_PROXY) => {
      expect(
        validateEnvironment({
          DATABASE_URL: 'postgres://localhost/test',
          TRUSTED_PROXY,
        }).TRUSTED_PROXY,
      ).toBe(TRUSTED_PROXY);
    },
  );
});
