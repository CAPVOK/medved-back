import { Injectable } from '@nestjs/common';
import { and, eq, gt, lte, or, sql } from 'drizzle-orm';
import {
  type Database,
  InjectDatabase,
  authRateLimits,
  memberships,
  organizations,
  passwordCredentials,
  sessions,
  users,
} from '../../../database/index.js';

const identityColumns = {
  userId: users.id,
  email: users.email,
  organizationId: memberships.organizationId,
  membershipId: memberships.id,
  role: memberships.role,
  mustChangePassword: passwordCredentials.mustChangePassword,
};

export const ROLES = ['doctor'] as const;
export type Role = (typeof ROLES)[number];

export type SessionIdentity = {
  userId: string;
  email: string;
  organizationId: string;
  membershipId: string;
  role: Role;
  mustChangePassword: boolean;
};

type IdentityRow = Omit<SessionIdentity, 'role'> & { role: string };

/**
 * `memberships.role` — text-колонка: CHECK ограничивает значения в БД, но тип
 * остаётся `string`. Неизвестная роль означает отсутствие доступа, а не роль
 * по умолчанию, поэтому такая строка не превращается в identity.
 */
function toIdentity(row: IdentityRow | undefined): SessionIdentity | undefined {
  return row && (ROLES as readonly string[]).includes(row.role)
    ? { ...row, role: row.role as Role }
    : undefined;
}

@Injectable()
export class IdentityRepository {
  constructor(@InjectDatabase() private readonly db: Database) {}

  async findCredentials(email: string) {
    try {
      const [row] = await this.db
        .select({
          userId: users.id,
          passwordHash: passwordCredentials.passwordHash,
        })
        .from(users)
        .innerJoin(
          passwordCredentials,
          eq(passwordCredentials.userId, users.id),
        )
        .where(eq(users.email, email))
        .limit(1);
      return row;
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  /**
   * Смена пароля идёт от уже проверенной сессии, поэтому credentials берутся
   * по стабильному `users.id`, а не по email: email — изменяемый login
   * identifier, и поиск по нему связал бы проверку пароля с чужой записью.
   */
  async findCredentialsByUserId(userId: string) {
    try {
      const [row] = await this.db
        .select({
          userId: passwordCredentials.userId,
          passwordHash: passwordCredentials.passwordHash,
        })
        .from(passwordCredentials)
        .where(eq(passwordCredentials.userId, userId))
        .limit(1);
      return row;
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async createSession(
    userId: string,
    expectedHash: string,
    tokenHash: string,
    hours: number,
    idleMinutes: number,
  ) {
    try {
      return await this.db.transaction(async (tx) => {
        // Same lock order as password reset/change: a verified old password cannot
        // issue a new session after the reset commits.
        await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');
        const [row] = await tx
          .select(identityColumns)
          .from(users)
          .innerJoin(
            passwordCredentials,
            eq(passwordCredentials.userId, users.id),
          )
          .innerJoin(memberships, eq(memberships.userId, users.id))
          .innerJoin(
            organizations,
            eq(organizations.id, memberships.organizationId),
          )
          .where(
            and(
              eq(users.id, userId),
              eq(users.active, true),
              eq(memberships.active, true),
              eq(organizations.active, true),
              eq(passwordCredentials.passwordHash, expectedHash),
            ),
          )
          .limit(1);
        const identity = toIdentity(row);
        if (!identity) return;
        await tx
          .insert(sessions)
          .values({
            tokenHash,
            userId,
            membershipId: identity.membershipId,
            expiresAt: sql`now() + ${hours} * interval '1 hour'`,
            idleExpiresAt: sql`now() + ${idleMinutes} * interval '1 minute'`,
          });
        return identity;
      });
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async authenticate(
    tokenHash: string,
    idleMinutes: number,
  ): Promise<SessionIdentity | undefined> {
    try {
      // UPDATE predicate prevents parallel requests from reviving an expired session.
      const [session] = await this.db
        .update(sessions)
        .set({
          idleExpiresAt: sql`least(${sessions.expiresAt}, now() + ${idleMinutes} * interval '1 minute')`,
        })
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            gt(sessions.expiresAt, sql`now()`),
            gt(sessions.idleExpiresAt, sql`now()`),
          ),
        )
        .returning({
          userId: sessions.userId,
          membershipId: sessions.membershipId,
        });
      if (!session) return;
      const [row] = await this.db
        .select(identityColumns)
        .from(users)
        .innerJoin(
          passwordCredentials,
          eq(passwordCredentials.userId, users.id),
        )
        .innerJoin(
          memberships,
          and(
            eq(memberships.userId, users.id),
            eq(memberships.id, session.membershipId),
          ),
        )
        .innerJoin(
          organizations,
          eq(organizations.id, memberships.organizationId),
        )
        .where(
          and(
            eq(users.id, session.userId),
            eq(users.active, true),
            eq(memberships.active, true),
            eq(organizations.active, true),
          ),
        )
        .limit(1);
      return toIdentity(row);
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async revokeSession(tokenHash: string): Promise<void> {
    try {
      await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async changePassword(
    userId: string,
    expectedHash: string,
    passwordHash: string,
  ): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const [user] = await tx
          .select({ active: users.active })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');
        if (!user?.active) return false;
        const changed = await tx
          .update(passwordCredentials)
          .set({
            passwordHash,
            mustChangePassword: false,
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(passwordCredentials.userId, userId),
              eq(passwordCredentials.passwordHash, expectedHash),
            ),
          )
          .returning({ id: passwordCredentials.userId });
        if (changed.length === 0) return false;
        await tx.delete(sessions).where(eq(sessions.userId, userId));
        return true;
      });
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async provision(email: string, passwordHash: string): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ email })
          .returning({ id: users.id });
        const [organization] = await tx
          .insert(organizations)
          .values({})
          .returning({ id: organizations.id });
        await tx
          .insert(memberships)
          .values({ userId: user.id, organizationId: organization.id });
        await tx
          .insert(passwordCredentials)
          .values({ userId: user.id, passwordHash });
      });
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async resetPassword(email: string, passwordHash: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const [user] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .for('update');
        if (!user) return false;
        const changed = await tx
          .update(passwordCredentials)
          .set({
            passwordHash,
            mustChangePassword: true,
            updatedAt: sql`now()`,
          })
          .where(eq(passwordCredentials.userId, user.id))
          .returning({ id: passwordCredentials.userId });
        if (changed.length === 0) return false;
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        return true;
      });
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async disableUser(email: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        const [user] = await tx
          .update(users)
          .set({ active: false })
          .where(eq(users.email, email))
          .returning({ id: users.id });
        if (!user) return false;
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        return true;
      });
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async consumeAttempt(key: string): Promise<number> {
    try {
      const [bucket] = await this.db
        .insert(authRateLimits)
        .values({
          key,
          count: 1,
          expiresAt: sql`now() + interval '15 minutes'`,
        })
        .onConflictDoUpdate({
          target: authRateLimits.key,
          set: {
            count: sql`case when ${authRateLimits.expiresAt} <= now() then 1 else ${authRateLimits.count} + 1 end`,
            expiresAt: sql`case when ${authRateLimits.expiresAt} <= now() then now() + interval '15 minutes' else ${authRateLimits.expiresAt} end`,
          },
        })
        .returning({ count: authRateLimits.count });
      return bucket.count;
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  /**
   * Удаляет bucket после успешной операции: лимит ограничивает неудачные
   * попытки, иначе знающий email мог бы держать аккаунт заблокированным,
   * а обычная работа врача упиралась бы в тот же счётчик.
   */
  async releaseAttempts(key: string): Promise<void> {
    try {
      await this.db.delete(authRateLimits).where(eq(authRateLimits.key, key));
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }

  async cleanup(): Promise<void> {
    try {
      await this.db
        .delete(sessions)
        .where(
          or(
            lte(sessions.expiresAt, sql`now()`),
            lte(sessions.idleExpiresAt, sql`now()`),
          ),
        );
      await this.db
        .delete(authRateLimits)
        .where(lte(authRateLimits.expiresAt, sql`now()`));
    } catch {
      throw new Error('Identity storage operation failed');
    }
  }
}
