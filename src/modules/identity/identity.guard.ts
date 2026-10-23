import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppConfig } from '../../config/index.js';
import {
  ForbiddenException,
  UnauthorizedException,
} from '../../core/errors/index.js';
import {
  ALLOW_PASSWORD_CHANGE,
  type AuthenticatedRequest,
  PUBLIC_ROUTE,
  type Permission,
  REQUIRED_PERMISSION,
  SESSION_ONLY_ROUTE,
  UNSAFE_IP_LIMIT,
} from './identity.context.js';
import { PasswordChangeRequiredException } from './identity.errors.js';
import { IdentityService } from './identity.service.js';
import type { Role } from './persistence/identity.repository.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Права фиксированы в коде (ADR-0010). Карта по ролям, а не один общий набор:
 * новая роль не получит права доктора молча, её придётся описать здесь.
 */
const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  doctor: new Set<Permission>(['patients:read', 'patients:write']),
};

@Injectable()
export class IdentityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: IdentityService,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const targets = [context.getHandler(), context.getClass()];

    if (!SAFE_METHODS.has(request.method)) {
      // Также закрывает CSRF для login/logout. HTML-форма не может выставить
      // собственный заголовок, а cross-origin JavaScript требует preflight,
      // который этот API не разрешает.
      if (
        request.headers.origin !== this.config.appOrigin ||
        request.headers['x-medved-request'] !== '1'
      )
        throw new ForbiddenException();
      const ipLimit = this.reflector.getAllAndOverride<number>(
        UNSAFE_IP_LIMIT,
        targets,
      );
      if (ipLimit !== undefined)
        await this.identity.rateLimit(`ip:${request.ip}`, ipLimit);
    }

    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;

    const identity = await this.identity.authenticate(
      request.cookies[this.config.sessionCookieName],
    );
    if (!identity) throw new UnauthorizedException();
    request.identity = identity;

    if (
      identity.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE, targets)
    )
      throw new PasswordChangeRequiredException();

    const permission = this.reflector.getAllAndOverride<Permission>(
      REQUIRED_PERMISSION,
      targets,
    );
    if (permission === undefined) {
      // Deny by default: маршрут без объявленного права проходит только если
      // помечен `@AuthenticatedOnly`. Иначе новый контроллер с tenant-owned
      // данными открылся бы любому вошедшему пользователю.
      const sessionOnly = this.reflector.getAllAndOverride<boolean>(
        SESSION_ONLY_ROUTE,
        targets,
      );
      if (!sessionOnly) throw new ForbiddenException();
      return true;
    }
    if (!ROLE_PERMISSIONS[identity.role].has(permission))
      throw new ForbiddenException();
    return true;
  }
}
