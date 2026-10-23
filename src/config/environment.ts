import { isIP } from 'node:net';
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

/** Предопределённые наборы адресов `proxy-addr`, безопасные сами по себе. */
const PROXY_KEYWORDS = new Set(['loopback', 'linklocal', 'uniquelocal']);

/**
 * `trustProxy` принимает и `true`, что заставило бы Fastify верить любому
 * `X-Forwarded-For`: клиент подменил бы свой IP и обошёл rate limit. Поэтому
 * разрешены только конкретные адреса, CIDR и предопределённые наборы.
 */
function isTrustedProxyList(value: string): boolean {
  if (value === '') return true;
  return value.split(',').every((item) => {
    const entry = item.trim();
    if (PROXY_KEYWORDS.has(entry)) return true;
    const [address, prefix, ...rest] = entry.split('/');
    const family = isIP(address);
    if (family === 0 || rest.length > 0) return false;
    if (prefix === undefined) return true;
    return (
      /^\d{1,3}$/.test(prefix) &&
      Number(prefix) <= (family === 4 ? 32 : 128)
    );
  });
}

export const environmentSchema = z
  .object({
    NODE_ENV: nodeEnvironmentSchema.default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: logLevelSchema.default('info'),

    DATABASE_URL: z.url(),
    APP_ORIGIN: z.url().default('http://localhost:5173'),
    SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(12),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(1).max(120).default(30),
    // Доверяются только явные адреса ingress, никогда произвольный
    // X-Forwarded-For. Пусто — используется peer IP соединения.
    TRUSTED_PROXY: z.string().default(''),
  })
  .superRefine((value, context) => {
    const origin = new URL(value.APP_ORIGIN);
    if (
      origin.origin !== value.APP_ORIGIN ||
      !['http:', 'https:'].includes(origin.protocol) ||
      (value.NODE_ENV === 'production' && origin.protocol !== 'https:')
    ) {
      context.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'Invalid application origin',
      });
    }
    if (!isTrustedProxyList(value.TRUSTED_PROXY)) {
      context.addIssue({
        code: 'custom',
        path: ['TRUSTED_PROXY'],
        message:
          'Expected a comma-separated list of IP addresses, CIDR ranges, or loopback/linklocal/uniquelocal',
      });
    }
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
