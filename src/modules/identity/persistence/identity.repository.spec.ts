import { randomBytes } from 'node:crypto';
import type { Database } from '../../../database/index.js';
import { IdentityRepository } from './identity.repository.js';

describe('IdentityRepository error privacy', () => {
  it('redacts asynchronous transaction failures instead of leaking query parameters', async () => {
    const secret = randomBytes(32).toString('base64url');
    const db = { transaction: vi.fn().mockRejectedValue(new Error(secret)) };
    const repository = new IdentityRepository(db as unknown as Database);
    const operations = [
      repository.createSession('synthetic-user', secret, secret, 12, 30),
      repository.changePassword('synthetic-user', secret, secret),
      repository.resetPassword('synthetic@example.test', secret),
      repository.disableUser('synthetic@example.test'),
      repository.provision('synthetic@example.test', secret),
    ];
    const results = await Promise.allSettled(operations);
    const errors = results
      .filter(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      )
      .map((result) => result.reason as Error);
    expect(errors).toHaveLength(5);
    for (const error of errors) {
      expect(error.message === 'Identity storage operation failed').toBe(true);
      expect(error.cause === undefined).toBe(true);
    }
  });
});
