import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 1,
  });
}

// Generated at runtime, never a committed password or credential fixture.
const dummyHash = hashPassword(randomBytes(32).toString('base64url'));

export async function verifyPassword(
  passwordHash: string | undefined,
  password: string,
): Promise<boolean> {
  const valid = await verify(passwordHash ?? (await dummyHash), password);
  return passwordHash !== undefined && valid;
}
