import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '@/shared/config/env';
import type { PasswordHasher, RateLimiter, TokenSigner } from '../application/ports';

export const bcryptHasher: PasswordHasher = {
  hash: (p) => bcrypt.hash(p, 12),
  verify: (p, h) => bcrypt.compare(p, h),
};

function key() {
  const s = env().AUTH_SECRET;
  return new TextEncoder().encode(s.length >= 16 ? s : 'dev-only-secret-change-me-please');
}

export const jwtSigner: TokenSigner = {
  async sign(sessionId, userId, maxAgeSec) {
    return new SignJWT({ sid: sessionId }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime(`${maxAgeSec}s`).sign(key());
  },
  async verify(token) {
    try {
      const { payload } = await jwtVerify(token, key());
      return typeof payload.sid === 'string' ? { sessionId: payload.sid } : null;
    } catch { return null; }
  },
};

/** Giới hạn đăng nhập sai trong bộ nhớ (1 máy chủ). Chạy nhiều máy chủ → thay bằng Redis (Upstash) cùng interface. */
export function makeMemoryRateLimiter(max = 5, windowMs = 15 * 60_000): RateLimiter {
  const hits = new Map<string, { n: number; until: number }>();
  return {
    isBlocked(k) { const h = hits.get(k); return !!h && h.n >= max && h.until > Date.now(); },
    hit(k) { const h = hits.get(k); const fresh = !h || h.until < Date.now(); hits.set(k, { n: fresh ? 1 : h!.n + 1, until: Date.now() + windowMs }); },
    reset(k) { hits.delete(k); },
  };
}
