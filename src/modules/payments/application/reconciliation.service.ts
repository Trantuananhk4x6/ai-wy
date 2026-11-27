import { isIncoming, nextCursor, sortByIdAsc, toSepayPayload } from '../domain/reconciliation';
import type { SepayPayload } from '../domain/sepay';
import type { SepayOutcome } from './sepay.processor';
import type { Notifier, ReconciliationRunRepository, ReconciliationSummary, SepayApiClient } from './ports';

/**
 * Đối soát định kỳ qua API SePay (FR-COM-14) – cron 15–30 phút một lần.
 * Mục đích duy nhất: bắt khoản tiền mà webhook bị lỡ.
 *
 * - Lấy giao dịch mới kể từ con trỏ của lần chạy trước (`reconciliation_runs.to_cursor`).
 * - Mỗi giao dịch đi qua `apply` = đúng đường webhook đang dùng (markPaidIfPayable → fulfillOrder),
 *   nên chạy lại không nhân đôi (unique `payments.provider_txn_id`) và không có logic cấp quyền thứ hai.
 * - Gọi mạng (API SePay) nằm ngoài transaction; `apply` tự mở transaction cho riêng một giao dịch.
 * - Không khớp → dòng `payments` UNMATCHED, để người xử lý.
 */
export function makeReconciliationService(d: {
  api: SepayApiClient;
  runs: ReconciliationRunRepository;
  apply: (p: SepayPayload) => Promise<SepayOutcome>;
  notifier?: Notifier;
  onPaid?: (orderId: string) => Promise<void>;
  pageSize?: number;
  maxPages?: number;
}) {
  const pageSize = d.pageSize ?? 200;
  const maxPages = d.maxPages ?? 5;

  return {
    async run(): Promise<ReconciliationSummary> {
      const fromCursor = await d.runs.lastCursor();
      const runId = await d.runs.start(fromCursor);
      const counters = { fetched: 0, inserted: 0, matched: 0, unmatched: 0 };
      const paidOrders: string[] = [];
      let cursor = fromCursor;
      let error: string | null = null;

      try {
        for (let page = 0; page < maxPages; page++) {
          // Gọi mạng – ngoài transaction
          const batch = await d.api.listTransactions({ sinceId: cursor, limit: pageSize });
          if (batch.length === 0) break;
          counters.fetched += batch.length;

          for (const t of sortByIdAsc(batch)) {
            const payload = isIncoming(t) ? toSepayPayload(t) : null;
            if (!payload) continue; // tiền ra hoặc id không dùng được → bỏ qua, không ghi gì
            const outcome = await d.apply(payload);
            if (outcome.duplicate) continue; // webhook đã xử lý trước đó
            counters.inserted++;
            if (outcome.verdict) {
              counters.matched++;
              if (outcome.orderId) paidOrders.push(outcome.orderId);
            } else {
              counters.unmatched++;
            }
          }

          // Chỉ tiến con trỏ khi cả trang đã xử lý xong: lỗi giữa trang → lần sau làm lại (idempotent)
          cursor = nextCursor(cursor, batch);
          if (batch.length < pageSize) break;
        }
      } catch (e) {
        error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      }

      const status = error ? ('FAILED' as const) : ('OK' as const);
      await d.runs.finish(runId, { status, toCursor: cursor, error, ...counters });

      // Sau khi transaction của từng giao dịch đã commit: cấp quyền Drive + gửi email
      for (const orderId of paidOrders) await d.onPaid?.(orderId);

      if (error) await d.notifier?.notify(`⚠️ Đối soát SePay lỗi: ${error}`);
      else if (counters.matched > 0 || counters.unmatched > 0) {
        await d.notifier?.notify(
          `🧾 Đối soát SePay: ${counters.matched} đơn được thanh toán bù, ${counters.unmatched} giao dịch chưa khớp (xem ${counters.fetched} giao dịch)`,
        );
      }

      return { runId, status, fromCursor, toCursor: cursor, error, ...counters, paidOrders };
    },
  };
}
export type ReconciliationService = ReturnType<typeof makeReconciliationService>;
