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

/** Nhận diện ban đầu một giao dịch trước khi tìm đơn (thuần) */
export function preCheck(p: SepayPayload, expectedAccount?: string): 'OK' | 'NOT_INCOMING' | 'NO_CODE' | 'WRONG_ACCOUNT' {
  if (p.transferType !== 'in') return 'NOT_INCOMING';
  if (!(p.code || '').trim()) return 'NO_CODE';
  if (expectedAccount && p.accountNumber && p.accountNumber !== expectedAccount && !p.subAccount) return 'WRONG_ACCOUNT';
  return 'OK';
}

/** Che số tài khoản khi lưu/log: chỉ giữ 4 số cuối */
export const maskAccount = (acc?: string | null) => (acc ? '****' + String(acc).slice(-4) : null);
