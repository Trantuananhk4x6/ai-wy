import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { telegramNotifier } from '@/shared/infrastructure/telegram-notifier';
import { commerceRepos, fulfillOrder, orderEvents } from '@/modules/commerce';
import { makeSepayProcessor } from './application/sepay.processor';
import { makePaymentRepository } from './infrastructure/payment.repository';
import { verifySepayApiKey, verifySepayHmac } from './domain/sepay';

export const paymentRepository = makePaymentRepository(getDb);
/** Repository giao dịch gắn với kết nối/transaction – cho module khác dùng trong UoW */
export const paymentRepositoryFor = makePaymentRepository;

export const processSepay = makeSepayProcessor({
  events: paymentRepository,
  notifier: telegramNotifier,
  expectedAccount: () => env().BANK_ACCOUNT_NO,
  onPaid: orderEvents.paid,
  uow: (fn) => transaction((tx) => {
    const db = () => Promise.resolve(tx);
    const c = commerceRepos(db);
    return fn({ orders: c.orders, payments: makePaymentRepository(db), fulfill: (id, paid) => fulfillOrder(c, id, paid) });
  }),
});

/** Xác thực request webhook theo cấu hình (HMAC khuyến nghị) */
export function verifySepayRequest(raw: string, h: Headers): boolean {
  const e = env();
  return e.SEPAY_WEBHOOK_AUTH === 'apikey'
    ? verifySepayApiKey(h.get('authorization'), e.SEPAY_WEBHOOK_APIKEY)
    : verifySepayHmac({ rawBody: raw, timestamp: h.get('x-sepay-timestamp'), signature: h.get('x-sepay-signature'), secret: e.SEPAY_WEBHOOK_SECRET });
}

export { qrImage, bankInfo } from './infrastructure/qr-image';
export type { SepayPayload } from './domain/sepay';
