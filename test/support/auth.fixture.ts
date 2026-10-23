import { randomBytes, randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { IdentityRepository } from '../../src/modules/identity/persistence/identity.repository.js';
import { hashPassword } from '../../src/modules/identity/password.js';

export const WRITE_HEADERS = {
  origin: 'http://localhost:5173',
  'x-medved-request': '1',
};
const contexts = new WeakMap<NestFastifyApplication, Record<string, string>>();

export async function createDoctor(
  app: NestFastifyApplication,
  mustChange = false,
) {
  const email = `${randomUUID()}@example.test`;
  const password = randomBytes(24).toString('base64url');
  const repository = app.get(IdentityRepository);
  const hash = await hashPassword(password);
  await repository.provision(email, hash);
  const credentials = await repository.findCredentials(email);
  if (!credentials) throw new Error('Synthetic identity creation failed');
  if (!mustChange)
    await repository.changePassword(credentials.userId, hash, hash);
  const login = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: WRITE_HEADERS,
    payload: { email, password },
  });
  if (login.statusCode !== 200) throw new Error('Synthetic login failed');
  const cookie = String(login.headers['set-cookie']).split(';', 1)[0];
  return {
    email,
    password,
    cookie,
    identity: login.json(),
    headers: { ...WRITE_HEADERS, cookie },
  };
}

export async function authorizeTestApp(
  app: NestFastifyApplication,
): Promise<void> {
  contexts.set(app, (await createDoctor(app)).headers);
}

export function testHeaders(
  app: NestFastifyApplication,
): Record<string, string> {
  const headers = contexts.get(app);
  if (!headers) throw new Error('No authenticated test context');
  return headers;
}
