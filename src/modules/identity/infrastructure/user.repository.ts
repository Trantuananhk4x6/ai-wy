import { and, eq, gt } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { SessionRepository, UserRepository } from '../application/ports';

export function makeUserRepository(db: DbProvider): UserRepository {
  return {
    async findById(id) {
      const [u] = await (await db()).select().from(S.users).where(eq(S.users.id, id)).limit(1);
      return u ?? null;
    },
    async findByEmail(email) {
      const [u] = await (await db()).select().from(S.users).where(eq(S.users.email, email)).limit(1);
      return u ?? null;
    },
    async create(input) {
      const [u] = await (await db()).insert(S.users).values(input).returning();
      return u;
    },
    async recordConsents(userId, types, version) {
      await (await db()).insert(S.consents).values(types.map((type) => ({ userId, type, version })));
    },
    async updateProfile(userId, data) {
      await (await db()).update(S.users).set({ name: data.name, profession: data.profession }).where(eq(S.users.id, userId));
    },
    async updatePassword(userId, passwordHash) {
      await (await db()).update(S.users).set({ passwordHash }).where(eq(S.users.id, userId));
    },
  };
}

export function makeSessionRepository(db: DbProvider): SessionRepository {
  return {
    async listActive(userId) {
      return (await db()).select().from(S.sessions).where(and(eq(S.sessions.userId, userId), gt(S.sessions.expiresAt, new Date())));
    },
    async create(input) {
      const [s] = await (await db()).insert(S.sessions).values(input).returning();
      return s;
    },
    async delete(id) {
      await (await db()).delete(S.sessions).where(eq(S.sessions.id, id));
    },
    async findUserBySession(sessionId) {
      const rows = await (await db()).select({ u: S.users }).from(S.sessions)
        .innerJoin(S.users, eq(S.users.id, S.sessions.userId))
        .where(and(eq(S.sessions.id, sessionId), gt(S.sessions.expiresAt, new Date()))).limit(1);
      return rows[0]?.u ?? null;
    },
  };
}
