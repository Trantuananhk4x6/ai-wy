import type { OrderStatus } from '@/modules/commerce/domain/order';
import type { SepayApiTransaction } from '../domain/reconciliation';

export interface PayableOrder { id: string; code: string; status: OrderStatus; totalVnd: number; paidVnd: number; expiresAt: Date }
export interface OrderPort {
  findByCode(code: string): Promise<PayableOrder | null>;
  setPartial(orderId: string, paidVnd: number): Promise<void>;
}
export interface PaymentRecordInput {
  orderId: string | null; providerTxnId: string; amountVnd: number; code: string | null; accountNumber: string | null;
  referenceCode: string | null; content: string; transactionDate: string; matched: boolean; note: string;
}
export interface PaymentRepository {
  findEvent(provider: string, externalId: string): Promise<{ verdict: boolean } | null>;
  recordEvent(provider: string, externalId: string, verdict: boolean): Promise<void>;
  savePayment(p: PaymentRecordInput): Promise<void>;
}
export interface PaymentRepos {
  orders: OrderPort;
  payments: PaymentRepository;
  /** Chuyển đơn PAID + cấp quyền (do module commerce cung cấp) */
  fulfill(orderId: string, paidVnd: number): Promise<boolean>;
}
export type PaymentUow = <T>(fn: (r: PaymentRepos) => Promise<T>) => Promise<T>;
export interface Notifier { notify(text: string): Promise<void> }

// ---------- Đối soát định kỳ qua API SePay (FR-COM-14) ----------

/** Cổng gọi API SePay – adapter thật dùng fetch, test dùng bản giả trong bộ nhớ */
export interface SepayApiClient {
  /** Giao dịch có id lớn hơn `sinceId` (null = lần chạy đầu). Gọi mạng → luôn ngoài transaction. */
  listTransactions(q: { sinceId: string | null; limit: number }): Promise<SepayApiTransaction[]>;
}

export interface ReconciliationCounters {
  /** Số giao dịch API trả về */
  fetched: number;
  /** Số dòng `payments` mới ghi được (giao dịch đã xử lý trước đó không tính) */
  inserted: number;
  matched: number;
  unmatched: number;
}

export interface ReconciliationFinishInput extends ReconciliationCounters {
  status: 'OK' | 'FAILED';
  toCursor: string | null;
  error: string | null;
}

export interface ReconciliationRunRepository {
  /** Con trỏ của lần chạy gần nhất có kết quả */
  lastCursor(): Promise<string | null>;
  start(fromCursor: string | null): Promise<string>;
  finish(runId: string, result: ReconciliationFinishInput): Promise<void>;
}

export interface ReconciliationSummary extends ReconciliationCounters {
  runId: string;
  status: 'OK' | 'FAILED';
  fromCursor: string | null;
  toCursor: string | null;
  error: string | null;
  /** Đơn vừa chuyển sang PAID trong lần đối soát này */
  paidOrders: string[];
}
