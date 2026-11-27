import { DomainError } from '@/shared/lib/errors';
import {
  DEFAULT_TOKEN_DAYS, checkToken, expiryFromDays, isPlausibleToken, normalizeScopes,
  tokenPrefixOf, validateTokenName, type ApiScope,
} from '../domain/api-token';
import { can } from '../domain/permissions';
import type { Actor, ApiTokenRecord, ApiTokenRepository, BackofficeRepository } from './ports';

/** Sinh chuỗi bí mật và băm – tách ra port để test không cần crypto thật */
export interface TokenCrypto {
  /** Token thô, đã kèm tiền tố */
  generate(): string;
  hash(raw: string): string;
}

export interface IssuedToken {
  id: string;
  name: string;
  /** Token thô – chỉ tồn tại trong lần trả về này, không bao giờ đọc lại được */
  token: string;
  prefix: string;
  scopes: ApiScope[];
  expiresAt: Date;
}

/**
 * Token cho máy gọi vào API (AI tự thêm bài, thêm gói, tải ảnh).
 *
 * Chỉ ADMIN được tạo và thu hồi: token này ghi thẳng vào production.
 */
export function makeApiTokenService(d: {
  repo: ApiTokenRepository;
  crypto: TokenCrypto;
  audit: BackofficeRepository['audit'];
  now?: () => Date;
}) {
  const now = () => d.now?.() ?? new Date();
  const assertAdmin = (a: Actor) => { if (!can(a.role, 'audit.view') || a.role !== 'ADMIN') throw new DomainError('FORBIDDEN'); };

  return {
    async list(a: Actor): Promise<ApiTokenRecord[]> {
      assertAdmin(a);
      return d.repo.list();
    },

    /** Token thô trả về ĐÚNG MỘT LẦN ở đây. Không có đường nào đọc lại. */
    async issue(a: Actor, input: { name: string; scopes: string[]; days?: unknown }): Promise<IssuedToken> {
      assertAdmin(a);

      const nameErr = validateTokenName(input.name);
      if (nameErr) throw new DomainError(nameErr);

      const scopes = normalizeScopes(input.scopes);
      if (scopes.length === 0) throw new DomainError('SCOPES_REQUIRED');

      const expiresAt = expiryFromDays(input.days ?? DEFAULT_TOKEN_DAYS, now());
      if (!expiresAt) throw new DomainError('EXPIRY_INVALID');

      const token = d.crypto.generate();
      const id = await d.repo.create({
        name: input.name.trim(),
        tokenHash: d.crypto.hash(token),
        prefix: tokenPrefixOf(token),
        scopes,
        createdBy: a.id,
        expiresAt,
      });

      // Ghi phạm vi và hạn dùng vào nhật ký, KHÔNG ghi token
      await d.audit(a.id, 'API_TOKEN_ISSUE', 'api_token', id, { name: input.name.trim(), scopes, expiresAt });
      return { id, name: input.name.trim(), token, prefix: tokenPrefixOf(token), scopes, expiresAt };
    },

    async revoke(a: Actor, id: string, reason: string) {
      assertAdmin(a);
      const r = (reason || '').trim();
      if (r.length < 3) throw new DomainError('NOTE_REQUIRED');
      if (!(await d.repo.revoke(id, r, now()))) throw new DomainError('NOT_FOUND');
      await d.audit(a.id, 'API_TOKEN_REVOKE', 'api_token', id, { reason: r });
    },

    /**
     * Xác thực một lượt gọi API. Trả null khi không hợp lệ – người gọi chỉ nhận
     * 401/403, KHÔNG được biết token sai ở chỗ nào (tồn tại? hết hạn? thiếu quyền?),
     * tránh giúp người dò token thu hẹp phạm vi đoán.
     */
    async authenticate(rawToken: string, required: ApiScope, ip?: string | null): Promise<{ tokenId: string; scopes: string[]; actor: Actor } | null> {
      if (!isPlausibleToken(rawToken)) return null; // chặn sớm, không đụng database

      const found = await d.repo.findByHash(d.crypto.hash(rawToken));
      const verdict = checkToken(found, required, now());
      if (!verdict.ok) {
        if (found) await d.repo.markUsed(found.id, now(), ip ?? null, false);
        return null;
      }
      // Chủ token bị xoá tài khoản hoặc hạ quyền → token mất hiệu lực theo.
      // Không có đường nào để token sống lâu hơn quyền của người tạo ra nó.
      if (!found!.owner || found!.owner.role !== 'ADMIN') {
        await d.repo.markUsed(found!.id, now(), ip ?? null, false);
        return null;
      }
      await d.repo.markUsed(found!.id, now(), ip ?? null, true);
      return { tokenId: found!.id, scopes: [...found!.scopes], actor: found!.owner };
    },
  };
}

export type ApiTokenService = ReturnType<typeof makeApiTokenService>;
