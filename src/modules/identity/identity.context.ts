import {
  type ExecutionContext,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { SessionIdentity } from './persistence/identity.repository.js';

export const PUBLIC_ROUTE = 'identity:public';
export const ALLOW_PASSWORD_CHANGE = 'identity:allow-password-change';
export const REQUIRED_PERMISSION = 'identity:permission';
export const SESSION_ONLY_ROUTE = 'identity:session-only';
export const UNSAFE_IP_LIMIT = 'identity:unsafe-ip-limit';

/** Маршрут доступен без сессии. CSRF-проверка unsafe-методов сохраняется. */
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE, true);

/** Маршрут доступен с начальным паролем, до обязательной смены. */
export const AllowPasswordChange = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE, true);

export type Permission = 'patients:read' | 'patients:write';
export const RequirePermission = (permission: Permission) =>
  SetMetadata(REQUIRED_PERMISSION, permission);

/**
 * Проверенной сессии достаточно: у маршрута нет tenant-owned данных, которые
 * нужно закрывать правом. Отмечается явно, потому что guard отказывает
 * маршруту, не объявившему ни `@RequirePermission`, ни этот декоратор.
 */
export const AuthenticatedOnly = () => SetMetadata(SESSION_ONLY_ROUTE, true);

/**
 * Лимит изменяющих запросов с одного IP в окне rate limiter. Объявляется
 * декоратором, а не сопоставлением пути: сравнение строк молча перестаёт
 * работать при смене глобального префикса или адреса маршрута.
 */
export const UnsafeIpRateLimit = (limit: number) =>
  SetMetadata(UNSAFE_IP_LIMIT, limit);

export type AuthenticatedRequest = FastifyRequest & {
  identity: SessionIdentity;
};
export const CurrentIdentity = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionIdentity =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().identity,
);
