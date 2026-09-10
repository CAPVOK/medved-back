import { z } from 'zod';

const nodeEnvironmentSchema = z.enum(['development', 'staging', 'production']);

const logLevelSchema = z.enum([
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
]);

export const environmentSchema = z.object({
  NODE_ENV: nodeEnvironmentSchema.default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: logLevelSchema.default('info'),

  TEST_STRING: z.string().trim().min(1),
  TEST_NUMBER: z.coerce.number().int(),
});

export type EnvironmentVariables = z.infer<typeof environmentSchema>;
export type NodeEnvironment = z.infer<typeof nodeEnvironmentSchema>;
export type LogLevel = z.infer<typeof logLevelSchema>;

export function resolveNodeEnvironment(
  value = process.env.NODE_ENV,
): NodeEnvironment {
  const result = nodeEnvironmentSchema.safeParse(value ?? 'development');

  if (!result.success) {
    throw new Error('Invalid environment variables: NODE_ENV');
  }

  return result.data;
}

export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const result = environmentSchema.safeParse(config);

  if (!result.success) {
    const invalidKeys = [
      ...new Set(
        result.error.issues.map(
          (issue) => issue.path.join('.') || 'environment',
        ),
      ),
    ];

    throw new Error(`Invalid environment variables: ${invalidKeys.join(', ')}`);
  }

  return result.data;
}
