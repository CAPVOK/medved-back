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

    expect(() =>
      validateEnvironment({
        DATABASE_URL: invalidValue,
      }),
    ).toThrow('Invalid environment variables: DATABASE_URL');

    try {
      validateEnvironment({ DATABASE_URL: invalidValue });
    } catch (error) {
      expect((error as Error).message).not.toContain(invalidValue);
    }
  });

  it('rejects an unsupported NODE_ENV', () => {
    expect(() => resolveNodeEnvironment('preview')).toThrow(
      'Invalid environment variables: NODE_ENV',
    );
  });
});
