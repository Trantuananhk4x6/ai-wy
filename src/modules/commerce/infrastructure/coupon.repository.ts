import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { CouponRepository } from '../application/ports';

export function makeCouponRepository(db: DbProvider): CouponRepository {
  return {
    async findByCode(code) {
      const [c] = await (await db()).select().from(S.coupons).where(eq(S.coupons.code, code)).limit(1);
      return c ?? null;
    },
    async usedByUser(couponId, userId) {
      const [r] = await (await db()).select({ id: S.couponRedemptions.id }).from(S.couponRedemptions)
        .where(and(eq(S.couponRedemptions.couponId, couponId), eq(S.couponRedemptions.userId, userId))).limit(1);
      return !!r;
    },
    async redeem(couponId, userId, orderId) {
      const d = await db();
      const updated = await d.update(S.coupons).set({ used: sql`${S.coupons.used} + 1` })
        .where(and(eq(S.coupons.id, couponId), or(isNull(S.coupons.maxUses), lt(S.coupons.used, S.coupons.maxUses)))).returning({ id: S.coupons.id });
      if (!updated[0]) return false;
      await d.insert(S.couponRedemptions).values({ couponId, userId, orderId });
      return true;
    },
  };
}
