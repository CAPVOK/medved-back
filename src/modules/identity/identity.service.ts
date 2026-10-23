import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/index.js';
import { RateLimitedException } from '../../core/errors/index.js';
import {
  InvalidCredentialsException,
  PasswordUnchangedException,
} from './identity.errors.js';
import {
  IdentityRepository,
  type SessionIdentity,
} from './persistence/identity.repository.js';
import { hashPassword, verifyPassword } from './password.js';

export function secretHash(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly repository: IdentityRepository,
    private readonly config: AppConfig,
  ) {}

  async rateLimit(value: string, limit: number): Promise<void> {
    if ((await this.repository.consumeAttempt(secretHash(value))) > limit)
      throw new RateLimitedException();
  }

  private releaseRateLimit(value: string): Promise<void> {
    return this.repository.releaseAttempts(secretHash(value));
  }

  async login(email: string, password: string) {
    const bucket = `login:${email}`;
    await this.rateLimit(bucket, 10);
    const credentials = await this.repository.findCredentials(email);
    const valid = await verifyPassword(credentials?.passwordHash, password);
    if (!credentials || !valid) throw new InvalidCredentialsException();
    const token = randomBytes(32).toString('base64url');
    const identity = await this.repository.createSession(
      credentials.userId,
      credentials.passwordHash,
      secretHash(token),
      this.config.sessionHours,
      this.config.sessionIdleMinutes,
    );
    if (!identity) throw new InvalidCredentialsException();
    await this.releaseRateLimit(bucket);
    return { token, identity };
  }

  authenticate(token: string | undefined) {
    if (!token || !/^[\w-]{43}$/.test(token)) return Promise.resolve(undefined);
    return this.repository.authenticate(
      secretHash(token),
      this.config.sessionIdleMinutes,
    );
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.repository.revokeSession(secretHash(token));
  }

  async changePassword(
    identity: SessionIdentity,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const bucket = `password:${identity.userId}`;
    await this.rateLimit(bucket, 10);
    const credentials = await this.repository.findCredentialsByUserId(
      identity.userId,
    );
    const valid = await verifyPassword(
      credentials?.passwordHash,
      currentPassword,
    );
    if (!credentials || !valid) throw new InvalidCredentialsException();
    if (currentPassword === newPassword) throw new PasswordUnchangedException();
    const changed = await this.repository.changePassword(
      identity.userId,
      credentials.passwordHash,
      await hashPassword(newPassword),
    );
    if (!changed) throw new InvalidCredentialsException();
    await this.releaseRateLimit(bucket);
  }
}
