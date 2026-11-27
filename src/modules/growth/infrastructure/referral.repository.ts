import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { effectivePrice } from '@/modules/commerce/domain/pricing';
import type {
  AssignedCouponRepository, OrderReader, ReferralCodeRepository, ReferralEntitlementWriter,
  ReferralRepository, ReferralRewardRepository, SkillRewardReader,
} from '../application/ports';

/** Mã luôn lưu IN HOA; so sánh bằng upper() để không phụ thuộc cách người dùng gõ */
const upperEq = (col: typeof S.referralCodes.code, value: string) => sql`upper(${col}) = ${value.toUpperCase()}`;

export function makeReferralCodeRepository(db: DbProvider): ReferralCodeRepository {
  return {
    async findByUser(userId) {
      const [c] = await (await db()).select().from(S.referralCodes).where(eq(S.referralCodes.userId, userId)).limit(1);
      return c ?? null;
    },
    async findByCode(code) {
      const [c] = await (await db()).select().from(S.referralCodes).where(upperEq(S.referralCodes.code, code)).limit(1);
      return c ?? null;
    },
    async insert(userId, code) {
      // unique (user_id) và unique (code) → trùng thì không ghi, trả null để tầng trên thử mã khác
      const [c] = await (await db()).insert(S.referralCodes).values({ userId, code: code.toUpperCase() }).onConflictDoNothing().returning();
      return c ?? null;
    },
  };
}

export function makeReferralRepository(db: DbProvider): ReferralRepository {
  return {
    async findById(id) {
      const [r] = await (await db()).select().from(S.referrals).where(eq(S.referrals.id, id)).limit(1);
      return r ?? null;
    },
    async findByInvited(invitedUserId) {
      const [r] = await (await db()).select().from(S.referrals).where(eq(S.referrals.invitedUserId, invitedUserId)).limit(1);
      return r ?? null;
    },
    async findByFirstOrder(orderId) {
      const [r] = await (await db()).select().from(S.referrals).where(eq(S.referrals.firstOrderId, orderId)).limit(1);
      return r ?? null;
    },
    async listByReferrer(referrerUserId, limit) {
      return (await db()).select().from(S.referrals)
        .where(eq(S.referrals.referrerUserId, referrerUserId)).orderBy(desc(S.referrals.createdAt)).limit(limit);
    },
    async insertPending(i) {
      // unique (invited_user_id) → bạn mới đã có người giới thiệu thì bỏ qua, không ném lỗi
      const [r] = await (await db()).insert(S.referrals).values({ ...i, status: 'PENDING' }).onConflictDoNothing().returning();
      return r ?? null;
    },
    async qualify(referralId, i) {
      // Cập nhật có điều kiện: chỉ lượt còn PENDING mới mở thưởng (chống chạy đua webhook/đối soát)
      const [r] = await (await db()).update(S.referrals)
        .set({ status: 'QUALIFIED', firstOrderId: i.firstOrderId, qualifiedAt: i.at })
        .where(and(eq(S.referrals.id, referralId), eq(S.referrals.status, 'PENDING'))).returning();
      return r ?? null;
    },
    async markRewarded(referralId, at) {
      const rows = await (await db()).update(S.referrals).set({ status: 'REWARDED', rewardedAt: at })
        .where(and(eq(S.referrals.id, referralId), eq(S.referrals.status, 'QUALIFIED'))).returning({ id: S.referrals.id });
      return rows.length > 0;
    },
    async markVoid(referralId, reason, from) {
      const rows = await (await db()).update(S.referrals).set({ status: 'VOID', voidReason: reason })
        .where(and(eq(S.referrals.id, referralId), inArray(S.referrals.status, from))).returning({ id: S.referrals.id });
      return rows.length > 0;
    },
  };
}

export function makeReferralRewardRepository(db: DbProvider): ReferralRewardRepository {
  return {
    async findById(id) {
      const [r] = await (await db()).select().from(S.referralRewards).where(eq(S.referralRewards.id, id)).limit(1);
      return r ?? null;
    },
    async findByReferral(referralId) {
      const [r] = await (await db()).select().from(S.referralRewards).where(eq(S.referralRewards.referralId, referralId)).limit(1);
      return r ?? null;
    },
    async listForUser(userId, limit) {
      return (await db()).select().from(S.referralRewards)
        .where(eq(S.referralRewards.userId, userId)).orderBy(desc(S.referralRewards.createdAt)).limit(limit);
    },
    async issue(i) {
      // unique (referral_id) → một lượt giới thiệu chỉ thưởng được một lần
      const [r] = await (await db()).insert(S.referralRewards).values(i).onConflictDoNothing().returning();
      return r ?? null;
    },
    async claimSkill(rewardId, i, from) {
      const rows = await (await db()).update(S.referralRewards)
        .set({ status: 'CLAIMED', skillId: i.skillId, entitlementId: i.entitlementId, claimedAt: i.at })
        .where(and(eq(S.referralRewards.id, rewardId), inArray(S.referralRewards.status, from))).returning({ id: S.referralRewards.id });
      return rows.length > 0;
    },
    async markVoid(rewardId, from) {
      const rows = await (await db()).update(S.referralRewards).set({ status: 'VOID' })
        .where(and(eq(S.referralRewards.id, rewardId), inArray(S.referralRewards.status, from))).returning({ id: S.referralRewards.id });
      return rows.length > 0;
    },
  };
}

export function makeAssignedCouponRepository(db: DbProvider): AssignedCouponRepository {
  const cols = { id: S.coupons.id, code: S.coupons.code, assignedUserId: S.coupons.assignedUserId, validTo: S.coupons.validTo };
  return {
    async create(i) {
      // unique coupons.code → trùng thì trả null để tầng trên sinh mã khác
      const [c] = await (await db()).insert(S.coupons).values({
        code: i.code, percentOff: i.percentOff, minSubtotalVnd: i.minSubtotalVnd, maxUses: i.maxUses,
        onePerUser: i.onePerUser, assignedUserId: i.assignedUserId, validFrom: i.validFrom, validTo: i.validTo,
        isActive: true, note: i.note,
      }).onConflictDoNothing().returning(cols);
      return c ?? null;
    },
    async findForUser(userId, note) {
      const [c] = await (await db()).select(cols).from(S.coupons)
        .where(and(eq(S.coupons.assignedUserId, userId), eq(S.coupons.note, note)))
        .orderBy(desc(S.coupons.createdAt)).limit(1);
      return c ?? null;
    },
  };
}

export function makeSkillRewardReader(db: DbProvider): SkillRewardReader {
  return {
    async priceOf(skillId) {
      if (!skillId) return null;
      const [p] = await (await db()).select().from(S.products)
        .where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, skillId), eq(S.products.isActive, true))).limit(1);
      return p ? effectivePrice(p) : null;
    },
    async withinBudget(maxValueVnd, locale, limit) {
      // Một truy vấn gộp (join) – mỗi lượt gọi Turso là một lượt gọi mạng
      const rows = await (await db()).select({ p: S.products, t: S.skillTranslations }).from(S.products)
        .innerJoin(S.skills, eq(S.skills.id, S.products.skillId))
        .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, locale)))
        .where(and(eq(S.products.type, 'SKILL'), eq(S.products.isActive, true), eq(S.skills.status, 'PUBLISHED')));
      return rows
        .map(({ p, t }) => ({ skillId: p.skillId!, title: t.title, slug: t.slug, priceVnd: effectivePrice(p) }))
        .filter((s) => s.priceVnd <= maxValueVnd)
        .sort((a, b) => b.priceVnd - a.priceVnd || a.title.localeCompare(b.title))
        .slice(0, limit);
    },
  };
}

export function makeReferralEntitlementWriter(db: DbProvider): ReferralEntitlementWriter {
  return {
    async hasSkill(userId, skillId) {
      const [e] = await (await db()).select({ id: S.entitlements.id }).from(S.entitlements)
        .where(and(
          eq(S.entitlements.userId, userId), eq(S.entitlements.resourceType, 'SKILL'), eq(S.entitlements.resourceId, skillId),
          isNull(S.entitlements.revokedAt), or(isNull(S.entitlements.expiresAt), gt(S.entitlements.expiresAt, new Date())),
        )).limit(1);
      return !!e;
    },
    async grantSkill(i) {
      const [e] = await (await db()).insert(S.entitlements).values({
        userId: i.userId, resourceType: 'SKILL', resourceId: i.skillId, source: 'REFERRAL', expiresAt: null, note: i.note,
      }).returning({ id: S.entitlements.id });
      return e.id;
    },
  };
}

export function makeOrderReader(db: DbProvider): OrderReader {
  return {
    async find(orderId) {
      if (!orderId) return null;
      const [o] = await (await db()).select({ id: S.orders.id, userId: S.orders.userId, status: S.orders.status, paidAt: S.orders.paidAt })
        .from(S.orders).where(eq(S.orders.id, orderId)).limit(1);
      return o ?? null;
    },
    async firstPaidOrderId(userId) {
      const [o] = await (await db()).select({ id: S.orders.id }).from(S.orders)
        .where(and(eq(S.orders.userId, userId), eq(S.orders.status, 'PAID')))
        .orderBy(asc(S.orders.paidAt), asc(S.orders.createdAt)).limit(1);
      return o?.id ?? null;
    },
  };
}
