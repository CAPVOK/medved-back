import { randomBytes } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq, sql } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type Database,
  memberships,
  sessions,
  users,
} from '../src/database/index.js';
import { IdentityRepository } from '../src/modules/identity/persistence/identity.repository.js';
import { hashPassword } from '../src/modules/identity/password.js';
import { secretHash } from '../src/modules/identity/identity.service.js';
import { createTestApp, resetDatabase } from './support/e2e-app.js';
import { WRITE_HEADERS, createDoctor } from './support/auth.fixture.js';

describe('Identity and tenant isolation (real PostgreSQL)', () => {
  let app: NestFastifyApplication;
  let db: Database;
  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DATABASE_CONNECTION);
  });
  afterEach(async () => {
    await resetDatabase(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('denies unauthenticated access and rejects CSRF including login', async () => {
    const get = await app.inject({ method: 'GET', url: '/api/v1/patients' });
    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {},
    });
    const crossOrigin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { ...WRITE_HEADERS, origin: 'https://untrusted.example.test' },
      payload: {},
    });
    expect(get.statusCode).toBe(401);
    expect(post.statusCode).toBe(403);
    expect(crossOrigin.statusCode).toBe(403);
  });

  it('requires initial password change and revokes all sessions on change', async () => {
    const doctor = await createDoctor(app, true);
    const blocked = await app.inject({
      method: 'GET',
      url: '/api/v1/patients',
      headers: doctor.headers,
    });
    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    const extra = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: WRITE_HEADERS,
      payload: { email: doctor.email, password: doctor.password },
    });
    const next = randomBytes(24).toString('base64url');
    const change = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/password',
      headers: doctor.headers,
      payload: { currentPassword: doctor.password, newPassword: next },
    });
    const oldSession = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    const otherSession = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: String(extra.headers['set-cookie']).split(';', 1)[0] },
    });
    const oldLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: WRITE_HEADERS,
      payload: { email: doctor.email, password: doctor.password },
    });
    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: WRITE_HEADERS,
      payload: { email: doctor.email, password: next },
    });
    expect(blocked.json().error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect(me.json().mustChangePassword).toBe(true);
    expect(change.statusCode).toBe(204);
    expect(oldSession.statusCode).toBe(401);
    expect(otherSession.statusCode).toBe(401);
    expect(oldLogin.statusCode).toBe(401);
    expect(newLogin.json().mustChangePassword).toBe(false);
    expect(newLogin.headers['set-cookie']).toContain('HttpOnly');
    expect(newLogin.headers['set-cookie']).toContain('SameSite=Lax');
    expect(newLogin.headers['cache-control']).toBe('no-store');
  });

  it('isolates list, read, update and delete between two doctors', async () => {
    const a = await createDoctor(app);
    const b = await createDoctor(app);
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: a.headers,
      payload: { displayName: 'Синтетический пациент A' },
    });
    const id = created.json().id;
    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/patients',
      headers: b.headers,
    });
    const read = await app.inject({
      method: 'GET',
      url: `/api/v1/patients/${id}`,
      headers: b.headers,
    });
    const update = await app.inject({
      method: 'PATCH',
      url: `/api/v1/patients/${id}`,
      headers: b.headers,
      payload: { displayName: 'Синтетический пациент B' },
    });
    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/patients/${id}`,
      headers: b.headers,
    });
    const forged = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: b.headers,
      payload: {
        displayName: 'Синтетический пациент',
        organizationId: a.identity.organizationId,
      },
    });
    expect(created.statusCode).toBe(201);
    expect(list.json()).toEqual([]);
    expect([read.statusCode, update.statusCode, remove.statusCode]).toEqual([
      404, 404, 404,
    ]);
    expect(forged.statusCode).toBe(400);
  });

  it('revokes logout and enforces membership/user blocking on the next request', async () => {
    const doctor = await createDoctor(app);
    await db
      .update(memberships)
      .set({ active: false })
      .where(eq(memberships.id, doctor.identity.membershipId));
    const blocked = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    await db
      .update(memberships)
      .set({ active: true })
      .where(eq(memberships.id, doctor.identity.membershipId));
    await db
      .update(users)
      .set({ active: false })
      .where(eq(users.id, doctor.identity.userId));
    const disabled = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    await db
      .update(users)
      .set({ active: true })
      .where(eq(users.id, doctor.identity.userId));
    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: doctor.headers,
    });
    const after = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    expect(blocked.statusCode).toBe(401);
    expect(disabled.statusCode).toBe(401);
    expect(logout.statusCode).toBe(204);
    expect(after.statusCode).toBe(401);
  });

  it.each(['expiresAt', 'idleExpiresAt'] as const)(
    'does not revive a session past %s',
    async (field) => {
      const doctor = await createDoctor(app);
      await db
        .update(sessions)
        .set({ [field]: sql`now() - interval '1 second'` });
      const responses = await Promise.all(
        [1, 2].map(() =>
          app.inject({
            method: 'GET',
            url: '/api/v1/auth/me',
            headers: doctor.headers,
          }),
        ),
      );
      expect(responses.map((response) => response.statusCode)).toEqual([
        401, 401,
      ]);
    },
  );

  it('reset invalidates sessions and prevents an in-flight old-password login', async () => {
    const doctor = await createDoctor(app);
    const repository = app.get(IdentityRepository);
    const old = await repository.findCredentials(doctor.email);
    const next = randomBytes(24).toString('base64url');
    await repository.resetPassword(doctor.email, await hashPassword(next));
    const stale = await repository.createSession(
      doctor.identity.userId,
      old!.passwordHash,
      secretHash(randomBytes(32).toString('base64url')),
      12,
      30,
    );
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: doctor.headers,
    });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: WRITE_HEADERS,
      payload: { email: doctor.email, password: next },
    });
    expect(stale).toBeUndefined();
    expect(response.statusCode).toBe(401);
    expect(login.json().mustChangePassword).toBe(true);
  });

  it('limits account login attempts and does not reveal whether an email exists', async () => {
    const doctor = await createDoctor(app);
    const wrong = randomBytes(24).toString('base64url');
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: WRITE_HEADERS,
      payload: { email: 'unknown@example.test', password: wrong },
    });
    const attempts = [];
    for (let i = 0; i < 11; i++)
      attempts.push(
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: WRITE_HEADERS,
          payload: { email: doctor.email, password: wrong },
        }),
      );
    expect(unknown.json().error.code).toBe('INVALID_CREDENTIALS');
    expect(attempts.slice(0, 10).map((item) => item.statusCode)).toEqual(
      Array.from({ length: 10 }, () => 401),
    );
    expect(attempts[10].statusCode).toBe(429);
    expect(attempts[10].payload).not.toContain(wrong);
  });

  it('does not spend the account limit on successful logins', async () => {
    const doctor = await createDoctor(app);
    const logins = [];
    for (let i = 0; i < 12; i++)
      logins.push(
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: WRITE_HEADERS,
          payload: { email: doctor.email, password: doctor.password },
        }),
      );
    expect(logins.map((item) => item.statusCode)).toEqual(
      Array.from({ length: 12 }, () => 200),
    );
  });

  it('limits unsafe auth requests per IP', async () => {
    let response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: WRITE_HEADERS,
    });
    expect(response.statusCode).toBe(204);
    for (let i = 0; i < 40; i++)
      response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: WRITE_HEADERS,
      });
    expect(response.statusCode).toBe(429);
    expect(response.json().error.code).toBe('RATE_LIMITED');
  });

  it('sends no-store on API responses without a handler', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
    });
    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
