import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import type { AppConfig } from '../../config/index.js';
import {
  ForbiddenException,
  UnauthorizedException,
} from '../../core/errors/index.js';
import {
  AllowPasswordChange,
  AuthenticatedOnly,
  PublicRoute,
  RequirePermission,
  UnsafeIpRateLimit,
} from './identity.context.js';
import { PasswordChangeRequiredException } from './identity.errors.js';
import { IdentityGuard } from './identity.guard.js';
import type { IdentityService } from './identity.service.js';
import type { SessionIdentity } from './persistence/identity.repository.js';

const SESSION_COOKIE = 'medved-session';
const APP_ORIGIN = 'http://localhost:5173';
const UNSAFE_HEADERS = { origin: APP_ORIGIN, 'x-medved-request': '1' };

const doctor: SessionIdentity = {
  userId: 'synthetic-user',
  email: 'synthetic@example.test',
  organizationId: 'synthetic-organization',
  membershipId: 'synthetic-membership',
  role: 'doctor',
  mustChangePassword: false,
};

@UnsafeIpRateLimit(40)
class AuthRoutes {
  @PublicRoute()
  login(): void {}

  @AuthenticatedOnly()
  @AllowPasswordChange()
  me(): void {}
}

class PatientRoutes {
  @RequirePermission('patients:read')
  list(): void {}

  /** Новый маршрут, забывший объявить право: должен быть закрыт. */
  undeclared(): void {}
}

function createGuard(identity?: SessionIdentity) {
  const service = {
    authenticate: vi.fn().mockResolvedValue(identity),
    rateLimit: vi.fn().mockResolvedValue(undefined),
  };
  const config = {
    appOrigin: APP_ORIGIN,
    sessionCookieName: SESSION_COOKIE,
  } as AppConfig;
  const guard = new IdentityGuard(
    new Reflector(),
    service as unknown as IdentityService,
    config,
  );
  return { guard, service };
}

function context(
  target: object,
  handler: (...args: never[]) => unknown,
  request: Record<string, unknown>,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => target.constructor,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
}

function get(cookie = 'a'.repeat(43)): Record<string, unknown> {
  return { method: 'GET', headers: {}, cookies: { [SESSION_COOKIE]: cookie } };
}

function post(headers: Record<string, string>): Record<string, unknown> {
  return { method: 'POST', headers, cookies: {}, ip: '203.0.113.7' };
}

const patients = new PatientRoutes();
const auth = new AuthRoutes();

describe('IdentityGuard', () => {
  it('denies a route that declares neither a permission nor AuthenticatedOnly', async () => {
    const { guard } = createGuard(doctor);
    const route = context(patients, patients.undeclared, get());
    await expect(guard.canActivate(route)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows a declared permission and an explicitly session-only route', async () => {
    const { guard } = createGuard(doctor);
    const list = context(patients, patients.list, get());
    const me = context(auth, auth.me, get());
    await expect(guard.canActivate(list)).resolves.toBe(true);
    await expect(guard.canActivate(me)).resolves.toBe(true);
  });

  it('requires a session on protected routes and skips it on public ones', async () => {
    const { guard, service } = createGuard(undefined);
    const list = context(patients, patients.list, get());
    const login = context(auth, auth.login, post(UNSAFE_HEADERS));
    await expect(guard.canActivate(list)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(guard.canActivate(login)).resolves.toBe(true);
    expect(service.authenticate).toHaveBeenCalledTimes(1);
  });

  it('blocks protected routes until the initial password is changed', async () => {
    const { guard } = createGuard({ ...doctor, mustChangePassword: true });
    const list = context(patients, patients.list, get());
    const me = context(auth, auth.me, get());
    await expect(guard.canActivate(list)).rejects.toBeInstanceOf(
      PasswordChangeRequiredException,
    );
    await expect(guard.canActivate(me)).resolves.toBe(true);
  });

  it.each([
    [{}],
    [{ origin: 'https://untrusted.example.test', 'x-medved-request': '1' }],
    [{ origin: APP_ORIGIN }],
  ])('rejects an unsafe request with headers %j', async (headers) => {
    const { guard, service } = createGuard(doctor);
    const login = context(auth, auth.login, post(headers));
    await expect(guard.canActivate(login)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(service.rateLimit).not.toHaveBeenCalled();
  });

  it('applies the declared per-IP limit only to unsafe requests that declare one', async () => {
    const { guard, service } = createGuard(doctor);
    await guard.canActivate(context(auth, auth.login, post(UNSAFE_HEADERS)));
    expect(service.rateLimit).toHaveBeenCalledWith('ip:203.0.113.7', 40);

    service.rateLimit.mockClear();
    await guard.canActivate(context(patients, patients.list, get()));
    expect(service.rateLimit).not.toHaveBeenCalled();
  });
});
