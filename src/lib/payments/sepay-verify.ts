import { createHmac, timingSafeEqual } from 'node:crypto';

// Payload webhook SePay (12 trường) – developer.sepay.vn
export interface SepayPayload {
  id: number;
  gateway: string;
  transactionDate: string;
  accountNumber: string;
  subAccount?: string | null;
  code: string | null;
  content: string;
  transferType: 'in' | 'out';
  description?: string;
  transferAmount: number;
  accumulated?: number;
  referenceCode?: string;
}

/** HMAC-SHA256 của "{timestamp}.{rawBody}", header X-SePay-Signature: sha256=<hex>. Từ chối nếu lệch > 5 phút. */
export function verifySepayHmac(opts: { rawBody: string; timestamp: string | null; signature: string | null; secret: string; nowMs?: number }): boolean {
  const { rawBody, timestamp, signature, secret } = opts;
  if (!timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsMs = ts > 1e12 ? ts : ts * 1000;
  if (Math.abs((opts.nowMs ?? Date.now()) - tsMs) > 5 * 60 * 1000) return false;
  const expected = 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Xác thực kiểu API key: header "Authorization: Apikey <key>" */
export function verifySepayApiKey(authHeader: string | null, key: string): boolean {
  if (!authHeader || !key) return false;
  const got = authHeader.replace(/^Apikey\s+/i, '').trim();
  const a = Buffer.from(got);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Số tiền đơn nhận được có đủ không */
export function paymentVerdict(order: { status: string; totalVnd: number; paidVnd: number; expiresAt: Date } | null, amount: number, now = new Date()) {
  if (!order) return { ok: false as const, reason: 'NO_ORDER' };
  if (order.status === 'PAID') return { ok: false as const, reason: 'ALREADY_PAID' };
  if (!['PENDING', 'PARTIAL'].includes(order.status)) return { ok: false as const, reason: 'NOT_PAYABLE' };
  if (order.status === 'PENDING' && order.expiresAt < now) return { ok: false as const, reason: 'EXPIRED' };
  const paid = order.paidVnd + amount;
  if (paid < order.totalVnd) return { ok: false as const, reason: 'PARTIAL', paid };
  return { ok: true as const, paid };
}
