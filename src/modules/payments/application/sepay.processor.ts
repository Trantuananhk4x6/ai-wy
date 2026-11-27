import { paymentVerdict } from '@/modules/commerce/domain/order';
import { maskAccount, preCheck, type SepayPayload } from '../domain/sepay';
import type { Notifier, PaymentRepository, PaymentUow } from './ports';

/** Kết quả xử lý một giao dịch; `duplicate` = đã xử lý ở lần trước (webhook hoặc đối soát) */
export interface SepayOutcome { verdict: boolean; note: string; orderId: string | null; duplicate: boolean }

export interface SepayApplyDeps { events: PaymentRepository; uow: PaymentUow; expectedAccount: () => string }

/**
 * Ghi nhận một giao dịch SePay và thanh toán đơn nếu khớp – đường duy nhất trong hệ thống.
 * Webhook và đối soát định kỳ (FR-COM-14) đều đi qua đây, nên:
 * - idempotent theo id giao dịch (`webhook_events` + unique `payments.provider_txn_id`);
 * - việc cấp quyền luôn là `fulfill` (markPaidIfPayable + fulfillOrder) của commerce.
 * Không khớp → lưu dòng `payments` UNMATCHED để người xử lý, tuyệt đối không tự cấp quyền.
 */
export async function applySepayTransaction(d: SepayApplyDeps, payload: SepayPayload): Promise<SepayOutcome> {
  const externalId = String(payload.id);
  const seen = await d.events.findEvent('SEPAY', externalId);
  if (seen) return { verdict: seen.verdict, note: 'DUPLICATE', orderId: null, duplicate: true };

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

  return { verdict: result.ok, note: result.note, orderId: result.orderId, duplicate: false };
}

/**
 * Use case xử lý một giao dịch SePay từ webhook – idempotent theo payload.id:
 * gửi lại cùng giao dịch → trả đúng kết quả lần đầu, không cấp quyền 2 lần.
 * Trả về verdict: true = giao dịch này thanh toán xong một đơn.
 */
export function makeSepayProcessor(d: SepayApplyDeps & { notifier: Notifier; onPaid?: (orderId: string) => Promise<void> }) {
  return async function process(payload: SepayPayload): Promise<boolean> {
    const result = await applySepayTransaction(d, payload);
    if (result.duplicate) return result.verdict;

    const code = (payload.code || '').trim().toUpperCase();
    const amount = Math.round(Number(payload.transferAmount) || 0);
    if (result.verdict && result.orderId) await d.onPaid?.(result.orderId);
    if (result.verdict) await d.notifier.notify(`✅ Đơn ${code} đã thanh toán ${amount.toLocaleString('vi-VN')}đ`);
    else if (result.note !== 'NOT_INCOMING') await d.notifier.notify(`⚠️ Giao dịch chưa khớp: ${amount.toLocaleString('vi-VN')}đ, mã "${code || '—'}", lý do ${result.note}`);
    return result.verdict;
  };
}
