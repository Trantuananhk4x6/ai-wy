/**
 * Quy tắc token cho máy gọi vào API – thuần, không IO.
 *
 * Nguyên tắc: hệ thống KHÔNG BAO GIỜ giữ được token thô. Nó sinh ra một lần,
 * trả cho người tạo, rồi chỉ còn lại băm. Mất thì tạo cái mới.
 */

export const API_SCOPE_LIST = [
  'content:read',
  'content:write',
  'catalog:write',
  'media:write',
  'orders:read',
] as const;

export type ApiScope = (typeof API_SCOPE_LIST)[number];

export const isApiScope = (v: string): v is ApiScope => (API_SCOPE_LIST as readonly string[]).includes(v);

/** Tiền tố để nhận ra token của Wyskil khi nó lọt ra ngoài (log, repo, ảnh chụp màn hình) */
export const TOKEN_PREFIX = 'wys_';

/** Dài tối thiểu phần ngẫu nhiên (base64url của 32 byte ≈ 43 ký tự) */
const MIN_SECRET_LEN = 32;

export const MAX_TOKEN_DAYS = 365;
export const DEFAULT_TOKEN_DAYS = 90;

/** Hình dạng token hợp lệ – kiểm trước khi đụng tới database */
export function isPlausibleToken(raw: string): boolean {
  if (!raw.startsWith(TOKEN_PREFIX)) return false;
  const secret = raw.slice(TOKEN_PREFIX.length);
  return secret.length >= MIN_SECRET_LEN && /^[A-Za-z0-9_-]+$/.test(secret);
}

/** 8 ký tự đầu, chỉ để người quản trị nhận ra token nào trong danh sách */
export const tokenPrefixOf = (raw: string): string => raw.slice(0, TOKEN_PREFIX.length + 4);

export function normalizeScopes(input: readonly string[]): ApiScope[] {
  const out = new Set<ApiScope>();
  for (const s of input) {
    const v = s.trim().toLowerCase();
    if (isApiScope(v)) out.add(v);
  }
  // Viết được thì đương nhiên đọc được – thêm cho đỡ phải tích hai ô
  if (out.has('content:write')) out.add('content:read');
  return [...out].sort();
}

export type TokenCheck =
  | { ok: true }
  | { ok: false; reason: 'NOT_FOUND' | 'REVOKED' | 'EXPIRED' | 'MISSING_SCOPE' };

export interface TokenState {
  scopes: readonly string[];
  expiresAt: Date;
  revokedAt: Date | null;
}

/**
 * Token dùng được cho việc đang xin hay không.
 *
 * Thứ tự kiểm cố ý: thu hồi trước hạn dùng trước phạm vi. Token đã thu hồi mà báo
 * "thiếu quyền" thì người đọc log tưởng chỉ cần cấp thêm quyền là xong.
 */
export function checkToken(state: TokenState | null, required: ApiScope, now: Date): TokenCheck {
  if (!state) return { ok: false, reason: 'NOT_FOUND' };
  if (state.revokedAt) return { ok: false, reason: 'REVOKED' };
  if (state.expiresAt <= now) return { ok: false, reason: 'EXPIRED' };
  if (!state.scopes.includes(required)) return { ok: false, reason: 'MISSING_SCOPE' };
  return { ok: true };
}

/** Hạn dùng hợp lệ: 1 → 365 ngày. Không cho token vĩnh viễn. */
export function expiryFromDays(days: unknown, now: Date): Date | null {
  const n = typeof days === 'string' ? Number(days.trim()) : days;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_TOKEN_DAYS) return null;
  return new Date(now.getTime() + n * 86_400_000);
}

export function validateTokenName(name: string): string | null {
  const v = name.trim();
  if (v.length < 3) return 'TOKEN_NAME_TOO_SHORT';
  if (v.length > 60) return 'TOKEN_NAME_TOO_LONG';
  return null;
}
