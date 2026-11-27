import { env } from '@/shared/config/env';
import { parseSepayApiTransactions } from '../domain/reconciliation';
import type { SepayApiClient } from '../application/ports';

export interface SepayApiConfig { token: string; baseUrl: string; accountNumber: string }

/** Cấu hình API SePay cho việc đối soát – đọc qua `shared/config/env.ts` (đã kiểm tra bằng zod). */
export function sepayApiConfig(): SepayApiConfig {
  const e = env();
  return {
    token: e.SEPAY_API_TOKEN.trim(),
    baseUrl: e.SEPAY_API_BASE.trim(),
    accountNumber: e.BANK_ACCOUNT_NO,
  };
}

/**
 * Đọc giao dịch từ `GET /userapi/transactions/list` của SePay (Authorization: Bearer <API token>).
 * Chỉ đọc, không bao giờ ghi; lỗi mạng/HTTP ném ra để lần đối soát ghi `status = FAILED`
 * và con trỏ không bị tiến quá khoản chưa xử lý.
 */
export function makeSepayApiClient(cfg: () => SepayApiConfig = sepayApiConfig): SepayApiClient {
  return {
    async listTransactions({ sinceId, limit }) {
      const c = cfg();
      if (!c.token) throw new Error('SEPAY_API_TOKEN chưa cấu hình');
      const url = new URL('/userapi/transactions/list', c.baseUrl);
      if (c.accountNumber) url.searchParams.set('account_number', c.accountNumber);
      if (sinceId) url.searchParams.set('since_id', sinceId);
      url.searchParams.set('limit', String(limit));

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`API SePay trả về HTTP ${res.status}`);
      return parseSepayApiTransactions(await res.json());
    },
  };
}
