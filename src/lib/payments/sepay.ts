import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { getDb, schema as S, type DB } from '@/db';
import { markPaid } from '../orders';
import { paymentVerdict, type SepayPayload } from './sepay-verify';
import { notifyAdmin } from '../notify';

/**
 * Xử lý một giao dịch SePay. Idempotent theo payload.id:
 * gửi lại cùng giao dịch → trả lại đúng kết quả lần đầu, không cấp quyền 2 lần.
 * Trả về verdict: true = giao dịch này thanh toán xong một đơn.
 */
export async function processSepay(payload: SepayPayload): Promise<boolean> {
  const db = await getDb();
  const externalId = String(payload.id);

  const existing = await db.select().from(S.webhookEvents)
    .where(sql`${S.webhookEvents.provider} = 'SEPAY' and ${S.webhookEvents.externalId} = ${externalId}`).limit(1);
  if (existing[0]) return existing[0].verdict;

  const verdict = await db.transaction(async (txRaw) => {
    const tx = txRaw as unknown as DB;
    let ok = false;
    let orderId: string | null = null;
    let note = '';
    const code = (payload.code || '').trim().toUpperCase();
    const amount = Math.round(Number(payload.transferAmount) || 0);

    if (payload.transferType !== 'in') note = 'NOT_INCOMING';
    else if (!code) note = 'NO_CODE';
    else if (process.env.BANK_ACCOUNT_NO && payload.accountNumber && payload.accountNumber !== process.env.BANK_ACCOUNT_NO && !payload.subAccount) note = 'WRONG_ACCOUNT';
    else {
      const [order] = await tx.select().from(S.orders).where(sql`upper(${S.orders.code}) = ${code}`).limit(1);
      const v = paymentVerdict(order ?? null, amount);
      orderId = order?.id ?? null;
      if (v.ok && order) {
        ok = await markPaid(tx, order.id, v.paid);
        note = ok ? 'PAID' : 'RACE';
      } else if (order && v.reason === 'PARTIAL') {
        await tx.update(S.orders).set({ status: 'PARTIAL', paidVnd: v.paid }).where(eq(S.orders.id, order.id));
        note = 'PARTIAL';
      } else note = v.reason ?? 'UNKNOWN';
    }

    await tx.insert(S.payments).values({
      orderId, providerTxnId: `SEPAY:${externalId}`, amountVnd: amount, code: code || null,
      accountNumber: payload.accountNumber ? '****' + String(payload.accountNumber).slice(-4) : null,
      referenceCode: payload.referenceCode || null, content: (payload.content || '').slice(0, 500),
      transactionDate: payload.transactionDate, matchStatus: ok ? 'MATCHED' : 'UNMATCHED', matchNote: note,
    }).onConflictDoNothing();
    await tx.insert(S.webhookEvents).values({ provider: 'SEPAY', externalId, verdict: ok });
    return { ok, note, code, amount };
  });

  if (!verdict.ok && verdict.note !== 'NOT_INCOMING') {
    await notifyAdmin(`⚠️ Giao dịch chưa khớp: ${verdict.amount.toLocaleString('vi-VN')}đ, mã "${verdict.code || '—'}", lý do ${verdict.note}`);
  } else if (verdict.ok) {
    await notifyAdmin(`✅ Đơn ${verdict.code} đã thanh toán ${verdict.amount.toLocaleString('vi-VN')}đ`);
  }
  return verdict.ok;
}
