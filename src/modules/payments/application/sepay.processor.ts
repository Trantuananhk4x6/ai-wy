import { paymentVerdict } from '@/modules/commerce/domain/order';
import { maskAccount, preCheck, type SepayPayload } from '../domain/sepay';
import type { Notifier, PaymentRepository, PaymentUow } from './ports';

/**
 * Use case xử lý một giao dịch SePay – idempotent theo payload.id:
 * gửi lại cùng giao dịch → trả đúng kết quả lần đầu, không cấp quyền 2 lần.
 * Trả về verdict: true = giao dịch này thanh toán xong một đơn.
 */
export function makeSepayProcessor(d: { events: PaymentRepository; uow: PaymentUow; notifier: Notifier; expectedAccount: () => string; onPaid?: (orderId: string) => Promise<void> }) {
  return async function process(payload: SepayPayload): Promise<boolean> {
    const externalId = String(payload.id);
    const seen = await d.events.findEvent('SEPAY', externalId);
    if (seen) return seen.verdict;

    const code = (payload.code || '').trim().toUpperCase();
    const amount = Math.round(Number(payload.transferAmount) || 0);

    const result = await d.uow(async (r) => {
      let ok = false;
      let orderId: string | null = null;
      let note: string = preCheck(payload, d.expectedAccount());
      if (note === 'OK') {
        const order = await r.orders.findByCode(code);
        orderId = order?.id ?? null;
        const v = paymentVerdict(order, amount);
        if (v.ok && order) { ok = await r.fulfill(order.id, v.paid); note = ok ? 'PAID' : 'RACE'; }
        else if (!v.ok && v.reason === 'PARTIAL' && order) { await r.orders.setPartial(order.id, v.paid!); note = 'PARTIAL'; }
        else if (!v.ok) note = v.reason;
      }
      await r.payments.savePayment({
        orderId, providerTxnId: `SEPAY:${externalId}`, amountVnd: amount, code: code || null, accountNumber: maskAccount(payload.accountNumber),
        referenceCode: payload.referenceCode || null, content: (payload.content || '').slice(0, 500), transactionDate: payload.transactionDate, matched: ok, note,
      });
      await r.payments.recordEvent('SEPAY', externalId, ok);
      return { ok, note, orderId };
    });

    if (result.ok && result.orderId) await d.onPaid?.(result.orderId);
    if (result.ok) await d.notifier.notify(`✅ Đơn ${code} đã thanh toán ${amount.toLocaleString('vi-VN')}đ`);
    else if (result.note !== 'NOT_INCOMING') await d.notifier.notify(`⚠️ Giao dịch chưa khớp: ${amount.toLocaleString('vi-VN')}đ, mã "${code || '—'}", lý do ${result.note}`);
    return result.ok;
  };
}
