import 'server-only';
import { randomInt } from 'node:crypto';
import { and, eq, inArray, desc } from 'drizzle-orm';
import { getDb, schema as S, type DB } from '@/db';
import { effectivePrice } from './format';
import { ownedProductKeys } from './access';

export function newOrderCode() {
  const prefix = (process.env.ORDER_CODE_PREFIX || 'WYS').toUpperCase();
  return prefix + String(randomInt(0, 1e8)).padStart(8, '0'); // tiền tố + 8 chữ số cố định
}

export function productKey(p: { type: string; id: string; skillId: string | null; courseId: string | null; resourceId: string | null }) {
  switch (p.type) {
    case 'SKILL': return `SKILL:${p.skillId}`;
    case 'COURSE': return `COURSE:${p.courseId}`;
    case 'RESOURCE': return `RESOURCE:${p.resourceId}`;
    case 'COMBO': return `PACKAGE:${p.id}`;
    default: return `MEMBERSHIP:${p.id}`;
  }
}

/** Sản phẩm trong giỏ kèm giá hiện tại và cờ “đã sở hữu” */
export async function cartLines(productIds: string[], locale: string, userId?: string) {
  if (!productIds.length) return [];
  const db = await getDb();
  const rows = await db.select({ p: S.products, t: S.productTranslations }).from(S.products)
    .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
    .where(and(inArray(S.products.id, productIds), eq(S.products.isActive, true)));
  const owned = userId ? await ownedProductKeys(userId) : new Set<string>();
  return rows.map(({ p, t }) => ({
    productId: p.id, type: p.type, name: t.name, price: effectivePrice(p), listPrice: p.priceVnd,
    owned: p.type !== 'MEMBERSHIP' && owned.has(productKey(p)),
  }));
}

export async function createOrder(userId: string, productIds: string[], locale: string) {
  const db = await getDb();
  const lines = (await cartLines(productIds, locale, userId)).filter((l) => !l.owned);
  if (!lines.length) throw new Error('EMPTY');
  const subtotal = lines.reduce((a, l) => a + l.price, 0);
  const ttl = Number(process.env.ORDER_TTL_MINUTES || 30);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newOrderCode();
    try {
      return await db.transaction(async (tx) => {
        const [order] = await tx.insert(S.orders).values({
          code, userId, subtotalVnd: subtotal, totalVnd: subtotal, locale,
          status: subtotal === 0 ? 'PAID' : 'PENDING', paidAt: subtotal === 0 ? new Date() : null,
          expiresAt: new Date(Date.now() + ttl * 60_000),
        }).returning();
        await tx.insert(S.orderItems).values(lines.map((l) => ({ orderId: order.id, productId: l.productId, productType: l.type, nameSnapshot: l.name, unitPriceVnd: l.price })));
        if (subtotal === 0) await grantForOrder(tx as unknown as DB, order.id, userId);
        return order;
      });
    } catch (e) {
      if (String(e).includes('unique') || String(e).includes('duplicate')) continue; // trùng mã đơn → thử mã khác
      throw e;
    }
  }
  throw new Error('ORDER_CODE');
}

/** Cấp quyền cho mọi dòng của đơn (gọi trong cùng transaction với việc chuyển PAID) */
export async function grantForOrder(tx: DB, orderId: string, userId: string) {
  const items = await tx.select({ i: S.orderItems, p: S.products }).from(S.orderItems)
    .innerJoin(S.products, eq(S.products.id, S.orderItems.productId)).where(eq(S.orderItems.orderId, orderId));
  for (const { i, p } of items) {
    const [type, rid] = productKey(p).split(':') as ['SKILL' | 'COURSE' | 'RESOURCE' | 'PACKAGE' | 'MEMBERSHIP', string];
    let expiresAt: Date | null = p.accessDays ? new Date(Date.now() + p.accessDays * 86400_000) : null;
    if (type === 'MEMBERSHIP' && p.accessDays) {
      // Gia hạn cộng dồn: hạn mới = max(hạn cũ, hôm nay) + thời hạn gói
      const current = await tx.select().from(S.entitlements)
        .where(and(eq(S.entitlements.userId, userId), eq(S.entitlements.resourceType, 'MEMBERSHIP'))).orderBy(desc(S.entitlements.expiresAt));
      const latest = current.find((e) => !e.revokedAt && e.expiresAt && e.expiresAt > new Date());
      const base = latest?.expiresAt ?? new Date();
      expiresAt = new Date(base.getTime() + p.accessDays * 86400_000);
    }
    await tx.insert(S.entitlements).values({ userId, resourceType: type, resourceId: rid, orderItemId: i.id, expiresAt, source: 'ORDER' });
  }
}

/** Chuyển đơn sang PAID có điều kiện + cấp quyền; trả true nếu chính lần gọi này làm đơn thành PAID */
export async function markPaid(tx: DB, orderId: string, paidVnd: number): Promise<boolean> {
  const updated = await tx.update(S.orders).set({ status: 'PAID', paidVnd, paidAt: new Date() })
    .where(and(eq(S.orders.id, orderId), inArray(S.orders.status, ['PENDING', 'PARTIAL', 'EXPIRED']))).returning({ id: S.orders.id, userId: S.orders.userId });
  if (!updated[0]) return false;
  await grantForOrder(tx, orderId, updated[0].userId);
  return true;
}

/** Hết hạn các đơn PENDING quá giờ (gọi khi xem đơn hoặc theo lịch) */
export async function expireIfNeeded(order: { id: string; status: string; expiresAt: Date }) {
  if (order.status === 'PENDING' && order.expiresAt < new Date()) {
    const db = await getDb();
    await db.update(S.orders).set({ status: 'EXPIRED' }).where(and(eq(S.orders.id, order.id), eq(S.orders.status, 'PENDING')));
    return 'EXPIRED';
  }
  return order.status;
}
