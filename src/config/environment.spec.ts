import { resolveNodeEnvironment, validateEnvironment } from './environment.js';

describe('environment configuration', () => {
  it('coerces numeric values and applies defaults', () => {
    expect(
      validateEnvironment({
        TEST_STRING: 'test value',
        TEST_NUMBER: '42',
      }),
    ).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      TEST_STRING: 'test value',
      TEST_NUMBER: 42,
    });
  });

  it('rejects invalid values without including their contents', () => {
    const invalidValue = 'not-a-number';

    expect(() =>
      validateEnvironment({
        TEST_STRING: 'test value',
        TEST_NUMBER: invalidValue,
      }),
    ).toThrow('Invalid environment variables: TEST_NUMBER');

    try {
      validateEnvironment({
        TEST_STRING: 'test value',
        TEST_NUMBER: invalidValue,
      });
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
