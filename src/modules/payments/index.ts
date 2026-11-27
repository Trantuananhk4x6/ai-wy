import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { telegramNotifier } from '@/shared/infrastructure/telegram-notifier';
import { commerceRepos, fulfillOrder, orderEvents } from '@/modules/commerce';
import { applySepayTransaction, makeSepayProcessor } from './application/sepay.processor';
import { makeReconciliationService } from './application/reconciliation.service';
import type { PaymentUow } from './application/ports';
import { makePaymentRepository } from './infrastructure/payment.repository';
import { makeReconciliationRunRepository } from './infrastructure/reconciliation.repository';
import { makeSepayApiClient } from './infrastructure/sepay-api.client';
import { verifySepayApiKey, verifySepayHmac } from './domain/sepay';

export const paymentRepository = makePaymentRepository(getDb);
/** Repository giao dịch gắn với kết nối/transaction – cho module khác dùng trong UoW */
export const paymentRepositoryFor = makePaymentRepository;

/** Unit of Work của payments: đơn + cấp quyền + giao dịch cùng commit */
const paymentUow: PaymentUow = (fn) => transaction((tx) => {
  const db = () => Promise.resolve(tx);
  const c = commerceRepos(db);
  return fn({ orders: c.orders, payments: makePaymentRepository(db), fulfill: (id, paid) => fulfillOrder(c, id, paid) });
});

const sepayDeps = { events: paymentRepository, uow: paymentUow, expectedAccount: () => env().BANK_ACCOUNT_NO };

export const processSepay = makeSepayProcessor({ ...sepayDeps, notifier: telegramNotifier, onPaid: orderEvents.paid });

/** Lịch sử đối soát – trang quản trị đọc qua đây */
export const reconciliationRuns = makeReconciliationRunRepository(getDb);

/** FR-COM-14: đối soát định kỳ, bắt khoản tiền mà webhook SePay bị lỡ */
export const sepayReconciliation = makeReconciliationService({
  api: makeSepayApiClient(),
  runs: reconciliationRuns,
  apply: (payload) => applySepayTransaction(sepayDeps, payload),
  notifier: telegramNotifier,
  onPaid: orderEvents.paid,
});

/** Tác vụ định kỳ của payments (gọi từ /api/cron, 15–30 phút một lần) */
export const paymentJobs = {
  reconcileSepay: () => sepayReconciliation.run(),
};

/** Xác thực request webhook theo cấu hình (HMAC khuyến nghị) */
export function verifySepayRequest(raw: string, h: Headers): boolean {
  const e = env();
  return e.SEPAY_WEBHOOK_AUTH === 'apikey'
    ? verifySepayApiKey(h.get('authorization'), e.SEPAY_WEBHOOK_APIKEY)
    : verifySepayHmac({ rawBody: raw, timestamp: h.get('x-sepay-timestamp'), signature: h.get('x-sepay-signature'), secret: e.SEPAY_WEBHOOK_SECRET });
}

export { qrImage, bankInfo } from './infrastructure/qr-image';
export type { SepayPayload } from './domain/sepay';
export type { ReconciliationSummary } from './application/ports';
export type { ReconciliationRunRow } from './infrastructure/reconciliation.repository';
