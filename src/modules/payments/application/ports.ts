import type { OrderStatus } from '@/modules/commerce/domain/order';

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
