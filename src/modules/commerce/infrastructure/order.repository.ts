import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { effectivePrice } from '../domain/pricing';
import type { EntitlementWriter, MembershipReader, NotificationLog, OrderMailReader, OrderRepository } from '../application/ports';

export function makeOrderRepository(db: DbProvider): OrderRepository {
  return {
    async productsForCart(ids, locale) {
      if (!ids.length) return [];
      const rows = await (await db()).select({ p: S.products, t: S.productTranslations }).from(S.products)
        .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
        .where(and(inArray(S.products.id, ids), eq(S.products.isActive, true)));
      return rows.map(({ p, t }) => ({ productId: p.id, type: p.type, name: t.name, price: effectivePrice(p), listPrice: p.priceVnd, ref: p }));
    },
    async create(order, items) {
      const d = await db();
      const [o] = await d.insert(S.orders).values(order).returning();
      await d.insert(S.orderItems).values(items.map((i) => ({ ...i, orderId: o.id })));
      return o;
    },
    async findByCode(code) {
      const [o] = await (await db()).select().from(S.orders).where(sql`upper(${S.orders.code}) = ${code.trim().toUpperCase()}`).limit(1);
      return o ?? null;
    },
    async findById(id) {
      const [o] = await (await db()).select().from(S.orders).where(eq(S.orders.id, id)).limit(1);
      return o ?? null;
    },
    async listForUser(userId, limit) {
      return (await db()).select().from(S.orders).where(eq(S.orders.userId, userId)).orderBy(desc(S.orders.createdAt)).limit(limit);
    },
    async items(orderId) {
      const rows = await (await db()).select({ i: S.orderItems, p: S.products }).from(S.orderItems)
        .innerJoin(S.products, eq(S.products.id, S.orderItems.productId)).where(eq(S.orderItems.orderId, orderId));
      return rows.map(({ i, p }) => ({ id: i.id, productId: i.productId, nameSnapshot: i.nameSnapshot, unitPriceVnd: i.unitPriceVnd, product: p }));
    },
    async markPaidIfPayable(orderId, paidVnd) {
      const [row] = await (await db()).update(S.orders).set({ status: 'PAID', paidVnd, paidAt: new Date() })
        .where(and(eq(S.orders.id, orderId), inArray(S.orders.status, ['PENDING', 'PARTIAL', 'EXPIRED'])))
        .returning({ userId: S.orders.userId, organizationId: S.orders.organizationId });
      return row ?? null;
    },
    async setPartial(orderId, paidVnd) {
      await (await db()).update(S.orders).set({ status: 'PARTIAL', paidVnd }).where(eq(S.orders.id, orderId));
    },
    async expire(orderId) {
      await (await db()).update(S.orders).set({ status: 'EXPIRED' }).where(and(eq(S.orders.id, orderId), eq(S.orders.status, 'PENDING')));
    },
    async expireStale(now) {
      const rows = await (await db()).update(S.orders).set({ status: 'EXPIRED' })
        .where(and(eq(S.orders.status, 'PENDING'), lt(S.orders.expiresAt, now))).returning({ id: S.orders.id });
      return rows.length;
    },
    async setNote(orderId, note) {
      await (await db()).update(S.orders).set({ note }).where(eq(S.orders.id, orderId));
    },
  };
}

export function makeEntitlementWriter(db: DbProvider): EntitlementWriter {
  return {
    async currentMembershipEnd(userId) {
      const rows = await (await db()).select().from(S.entitlements)
        .where(and(eq(S.entitlements.userId, userId), eq(S.entitlements.resourceType, 'MEMBERSHIP'))).orderBy(desc(S.entitlements.expiresAt));
      const now = new Date();
      return rows.find((e) => !e.revokedAt && e.expiresAt && e.expiresAt > now)?.expiresAt ?? null;
    },
    async grant(i) {
      await (await db()).insert(S.entitlements).values({ userId: i.userId, resourceType: i.type, resourceId: i.resourceId, orderItemId: i.orderItemId, expiresAt: i.expiresAt, source: 'ORDER' });
    },
  };
}

export function makeOrderMailReader(db: DbProvider): OrderMailReader {
  return {
    async orderForMail(orderId) {
      const d = await db();
      const [row] = await d.select({ o: S.orders, email: S.users.email, name: S.users.name }).from(S.orders)
        .innerJoin(S.users, eq(S.users.id, S.orders.userId)).where(eq(S.orders.id, orderId)).limit(1);
      if (!row) return null;
      const items = await d.select({ name: S.orderItems.nameSnapshot, price: S.orderItems.unitPriceVnd }).from(S.orderItems).where(eq(S.orderItems.orderId, orderId));
      return { code: row.o.code, email: row.email, name: row.name, locale: row.o.locale, totalVnd: row.o.totalVnd, expiresAt: row.o.expiresAt, items };
    },
  };
}

export function makeMembershipReader(db: DbProvider): MembershipReader {
  return {
    async expiringBetween(from, to) {
      const rows = await (await db()).select({ e: S.entitlements, email: S.users.email, name: S.users.name, locale: S.users.preferredLocale })
        .from(S.entitlements).innerJoin(S.users, eq(S.users.id, S.entitlements.userId))
        .where(and(eq(S.entitlements.resourceType, 'MEMBERSHIP'), isNull(S.entitlements.revokedAt), gte(S.entitlements.expiresAt, from), lt(S.entitlements.expiresAt, to)));
      return rows.map((r) => ({ entitlementId: r.e.id, email: r.email, name: r.name, locale: r.locale, expiresAt: r.e.expiresAt! }));
    },
  };
}

export function makeNotificationLog(db: DbProvider): NotificationLog {
  return {
    async tryMark(key) {
      const rows = await (await db()).insert(S.sentNotifications).values({ key }).onConflictDoNothing().returning({ key: S.sentNotifications.key });
      return rows.length > 0;
    },
  };
}
