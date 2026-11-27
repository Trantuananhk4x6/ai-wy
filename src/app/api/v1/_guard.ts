import { NextResponse } from 'next/server';
import { apiTokenService } from '@/modules/backoffice';
import type { ApiScope, Actor } from '@/modules/backoffice';
import { isDomainError } from '@/shared/lib/errors';
import { logger } from '@/shared/lib/logger';

/**
 * Lớp bảo vệ dùng chung cho mọi endpoint `/api/v1/*`.
 *
 * Nguyên tắc trả lỗi: KHÔNG nói token sai ở chỗ nào (không tồn tại? hết hạn?
 * thiếu quyền?). Nói ra là giúp người đang dò token thu hẹp phạm vi đoán.
 * Chi tiết chỉ ghi vào log phía máy chủ.
 */

export type ApiContext = { tokenId: string; actor: Actor; scopes: string[] };

const json = (body: unknown, status: number) => NextResponse.json(body, { status });

/** Giới hạn tần suất đơn giản theo token, trong bộ nhớ tiến trình. */
const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;

function rateLimited(key: string): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(key, arr);
  // Dọn định kỳ để Map không phình mãi
  if (hits.size > 500) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  return arr.length > MAX_PER_WINDOW;
}

const clientIp = (req: Request): string | null =>
  req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null;

/**
 * Xác thực + kiểm phạm vi. Trả `NextResponse` khi bị từ chối, hoặc `ApiContext`
 * khi hợp lệ. Mẫu dùng:
 *
 *   const ctx = await requireScope(req, 'content:write');
 *   if (ctx instanceof NextResponse) return ctx;
 */
export async function requireScope(req: Request, scope: ApiScope): Promise<ApiContext | NextResponse> {
  const raw = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!raw) return json({ error: 'unauthorized' }, 401);

  const ip = clientIp(req);
  const auth = await apiTokenService.authenticate(raw, scope, ip);
  if (!auth) {
    logger.warn('api_v1_denied', { scope, ip, path: new URL(req.url).pathname });
    return json({ error: 'unauthorized' }, 401);
  }

  if (rateLimited(auth.tokenId)) {
    logger.warn('api_v1_rate_limited', { tokenId: auth.tokenId, ip });
    return json({ error: 'rate_limited', retryAfterSeconds: 60 }, 429);
  }

  return { tokenId: auth.tokenId, actor: auth.actor, scopes: auth.scopes };
}

/** Đọc JSON an toàn: body hỏng trả 400 chứ không để route văng 500 */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | NextResponse> {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'invalid_body' }, 400);
    return body as T;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
}

/**
 * Bọc phần thân route: lỗi nghiệp vụ → 422 kèm mã, lỗi khác → 500 không lộ chi tiết.
 * Mã lỗi nghiệp vụ trả ra được vì nó nói về DỮ LIỆU người gọi gửi, không phải về token.
 */
export async function run(ctx: ApiContext, path: string, fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const data = await fn();
    return json({ ok: true, data }, 200);
  } catch (e) {
    if (isDomainError(e)) return json({ ok: false, error: e.code }, 422);
    logger.error('api_v1_error', { path, tokenId: ctx.tokenId, error: String(e) });
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}
