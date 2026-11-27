import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { TOKEN_PREFIX } from '../domain/api-token';
import type { TokenCrypto } from '../application/api-token.service';
import type { ApiTokenAuthState, ApiTokenRecord, ApiTokenRepository } from '../application/ports';

/**
 * Sinh và băm token.
 * - 32 byte ngẫu nhiên từ `crypto.randomBytes` (KHÔNG dùng Math.random).
 * - Băm SHA-256: token là chuỗi ngẫu nhiên entropy cao nên không cần bcrypt;
 *   bcrypt ở đây chỉ làm mỗi lượt gọi API chậm thêm vô ích.
 */
export const tokenCrypto: TokenCrypto = {
  generate: () => TOKEN_PREFIX + randomBytes(32).toString('base64url'),
  hash: (raw) => createHash('sha256').update(raw).digest('hex'),
};

export function makeApiTokenRepository(db: DbProvider): ApiTokenRepository {
  return {
    async list() {
      const rows = await (await db())
        .select({ t: S.apiTokens, email: S.users.email })
        .from(S.apiTokens)
        .leftJoin(S.users, eq(S.users.id, S.apiTokens.createdBy))
        .orderBy(desc(S.apiTokens.createdAt));
      // Cố ý KHÔNG chọn `token_hash`: băm không có việc gì ở tầng trình bày
      return rows.map<ApiTokenRecord>(({ t, email }) => ({
        id: t.id, name: t.name, prefix: t.prefix, scopes: t.scopes ?? [],
        createdByEmail: email ?? null,
        lastUsedAt: t.lastUsedAt, lastUsedIp: t.lastUsedIp, useCount: t.useCount,
        expiresAt: t.expiresAt, revokedAt: t.revokedAt, revokedReason: t.revokedReason,
        createdAt: t.createdAt,
      }));
    },

    async create(i) {
      const [row] = await (await db()).insert(S.apiTokens).values({
        name: i.name, tokenHash: i.tokenHash, prefix: i.prefix, scopes: i.scopes,
        createdBy: i.createdBy, expiresAt: i.expiresAt,
      }).returning({ id: S.apiTokens.id });
      return row.id;
    },

    async findByHash(tokenHash) {
      // Lấy luôn chủ token trong cùng truy vấn: mỗi lượt gọi API chỉ tốn một lượt mạng
      const [r] = await (await db())
        .select({
          id: S.apiTokens.id, scopes: S.apiTokens.scopes, expiresAt: S.apiTokens.expiresAt, revokedAt: S.apiTokens.revokedAt,
          ownerId: S.users.id, ownerEmail: S.users.email, ownerRole: S.users.role,
        })
        .from(S.apiTokens)
        .leftJoin(S.users, eq(S.users.id, S.apiTokens.createdBy))
        .where(eq(S.apiTokens.tokenHash, tokenHash)).limit(1);
      if (!r) return null;
      const out: ApiTokenAuthState = {
        id: r.id, scopes: r.scopes ?? [], expiresAt: r.expiresAt, revokedAt: r.revokedAt,
        owner: r.ownerId && r.ownerEmail && r.ownerRole ? { id: r.ownerId, email: r.ownerEmail, role: r.ownerRole } : null,
      };
      return out;
    },

    async markUsed(id, at, ip, ok) {
      // Lượt bị từ chối cũng tăng đếm: đó là tín hiệu có người đang dò token
      await (await db()).update(S.apiTokens)
        .set({ lastUsedAt: at, lastUsedIp: ip, useCount: sql`${S.apiTokens.useCount} + 1` })
        .where(eq(S.apiTokens.id, id));
      void ok;
    },

    async revoke(id, reason, at) {
      // Cập nhật có điều kiện: thu hồi lần hai không được tính là thành công
      const rows = await (await db()).update(S.apiTokens)
        .set({ revokedAt: at, revokedReason: reason })
        .where(and(eq(S.apiTokens.id, id), isNull(S.apiTokens.revokedAt)))
        .returning({ id: S.apiTokens.id });
      return rows.length === 1;
    },
  };
}
