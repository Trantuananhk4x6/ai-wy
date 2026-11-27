import { DomainError } from '@/shared/lib/errors';
import { INVITED_COUPON_NOTE, invitedCouponInput } from '../domain/assigned-coupon';
import {
  REFERRAL_REWARD_MAX_VALUE_VND, VOIDABLE_REFERRAL_STATUSES, VOIDABLE_REWARD_STATUSES,
  checkReferral, checkSkillClaim, planVoid, qualifies, summarizeReferrals,
} from '../domain/referral';
import { generateInvitedCouponCode, generateReferralCode, isValidReferralCode, normalizeReferralCode, referralInvitePath } from '../domain/referral-code';
import type {
  AssignedCouponRecord, GrowthRepos, GrowthUow, OrderReader, ReferralCodeRecord, ReferralRecord,
  ReferralRewardRecord, SkillRewardReader,
} from './ports';

export type Deps = {
  repos: GrowthRepos;
  uow: GrowthUow;
  orders: OrderReader;
  skills: SkillRewardReader;
  /** Tiêm vào để test tiền định */
  random?: () => number;
  now?: () => Date;
};

/** Số lần thử sinh mã khác khi trùng (31^8 tổ hợp nên thực tế không bao giờ hết) */
const CODE_ATTEMPTS = 6;

export type RecordedReferral =
  | { recorded: true; referralId: string; referrerUserId: string; couponCode: string | null }
  | { recorded: false; reason: 'NO_CODE' | 'ALREADY_RECORDED' };

export function makeReferralService(d: Deps) {
  const now = () => d.now?.() ?? new Date();
  const rand = () => (d.random ?? Math.random)();

  /** Mỗi người đúng một mã; sinh lại khi trùng, chịu được hai request cùng lúc */
  async function ensureCode(userId: string): Promise<ReferralCodeRecord> {
    if (!userId) throw new DomainError('UNAUTHENTICATED');
    const existing = await d.repos.codes.findByUser(userId);
    if (existing) return existing;
    for (let i = 0; i < CODE_ATTEMPTS; i++) {
      const created = await d.repos.codes.insert(userId, generateReferralCode(rand));
      if (created) return created;
      // Không tạo được: hoặc mã trùng người khác, hoặc request song song vừa tạo mã cho chính mình
      const mine = await d.repos.codes.findByUser(userId);
      if (mine) return mine;
    }
    throw new DomainError('REFERRAL_CODE_EXHAUSTED');
  }

  /** Mã giảm 20% riêng cho bạn mới; không tạo trùng nếu đã có */
  async function ensureInvitedCoupon(repos: GrowthRepos, invitedUserId: string): Promise<AssignedCouponRecord | null> {
    const existing = await repos.coupons.findForUser(invitedUserId, INVITED_COUPON_NOTE);
    if (existing) return existing;
    for (let i = 0; i < CODE_ATTEMPTS; i++) {
      const created = await repos.coupons.create(invitedCouponInput({ code: generateInvitedCouponCode(rand), invitedUserId, now: now() }));
      if (created) return created;
      const again = await repos.coupons.findForUser(invitedUserId, INVITED_COUPON_NOTE);
      if (again) return again;
    }
    return null; // không chặn việc ghi nhận giới thiệu vì thiếu mã
  }

  /** Hủy một lượt giới thiệu (và thưởng nếu chưa nhận) */
  async function voidReferral(referralId: string, reason: string): Promise<{ voided: boolean; reason: string }> {
    const ref = await d.repos.referrals.findById(String(referralId ?? ''));
    if (!ref) return { voided: false, reason: 'NO_REFERRAL' };
    const reward = await d.repos.rewards.findByReferral(ref.id);
    const plan = planVoid(ref.status, reward?.status ?? null);
    if (!plan.voidReferral) return { voided: false, reason: plan.reason };
    const note = (reason || 'REFUNDED').slice(0, 200);
    return d.uow(async (r) => {
      const voided = await r.referrals.markVoid(ref.id, note, VOIDABLE_REFERRAL_STATUSES);
      if (voided && plan.voidReward && reward) await r.rewards.markVoid(reward.id, VOIDABLE_REWARD_STATUSES);
      return { voided, reason: voided ? 'OK' : 'RACE' };
    });
  }

  return {
    /** Mã giới thiệu của tôi (tạo nếu chưa có) */
    myCode: ensureCode,

    /**
     * UC: người mới đăng ký kèm mã → ghi nhận PENDING + tặng mã giảm 20% cho đơn đầu.
     * Mã sai/không tồn tại → bỏ qua (đăng ký vẫn thành công). Trùng → trả `ALREADY_RECORDED`, không lỗi 500.
     * Tự giới thiệu chính mình → DomainError.
     */
    async recordSignup(invitedUserId: string, rawCode: string): Promise<RecordedReferral> {
      if (!invitedUserId) throw new DomainError('UNAUTHENTICATED');
      const code = normalizeReferralCode(String(rawCode ?? ''));
      if (!isValidReferralCode(code)) return { recorded: false, reason: 'NO_CODE' };
      const owner = await d.repos.codes.findByCode(code);
      if (!owner) return { recorded: false, reason: 'NO_CODE' };

      const already = await d.repos.referrals.findByInvited(invitedUserId);
      const check = checkReferral({ referrerUserId: owner.userId, invitedUserId, alreadyReferred: !!already });
      if (!check.ok) {
        if (check.error === 'REFERRAL_ALREADY_RECORDED') return { recorded: false, reason: 'ALREADY_RECORDED' };
        throw new DomainError(check.error);
      }

      return d.uow(async (r) => {
        const ref = await r.referrals.insertPending({ referrerUserId: owner.userId, invitedUserId, code: owner.code });
        if (!ref) return { recorded: false, reason: 'ALREADY_RECORDED' } as const; // hai request cùng lúc
        const coupon = await ensureInvitedCoupon(r, invitedUserId);
        return { recorded: true, referralId: ref.id, referrerUserId: owner.userId, couponCode: coupon?.code ?? null } as const;
      });
    },

    /** Mã giảm giá riêng đang có của bạn mới (hiển thị ở giỏ hàng / trang tài khoản) */
    async invitedCoupon(userId: string): Promise<AssignedCouponRecord | null> {
      return d.repos.coupons.findForUser(userId, INVITED_COUPON_NOTE);
    },

    /**
     * UC: đơn vừa sang PAID. Nếu đó là đơn ĐẦU của một người được giới thiệu
     * → lượt giới thiệu thành QUALIFIED và mở thưởng cho người giới thiệu (1 skill ≤ 49.000đ).
     * Idempotent: `referrals.qualify` cập nhật có điều kiện, `rewards.issue` dựa trên unique `referral_id`.
     */
    async onOrderPaid(orderId: string): Promise<{ referralId: string; rewardId: string } | null> {
      const order = await d.orders.find(orderId);
      if (!order || order.status !== 'PAID') return null;
      const ref = await d.repos.referrals.findByInvited(order.userId);
      if (!ref) return null;
      const first = await d.orders.firstPaidOrderId(order.userId);
      if (!qualifies({ status: ref.status, orderStatus: order.status, isFirstPaidOrder: first === order.id })) return null;

      const at = now();
      return d.uow(async (r) => {
        const qualified = await r.referrals.qualify(ref.id, { firstOrderId: order.id, at });
        if (!qualified) return null; // lượt khác vừa xử lý xong
        const reward = await r.rewards.issue({
          referralId: ref.id, userId: ref.referrerUserId, kind: 'SKILL_CHOICE', status: 'ISSUED',
          maxValueVnd: REFERRAL_REWARD_MAX_VALUE_VND,
        });
        if (!reward) return null; // đã thưởng cho lượt này trước đó
        return { referralId: ref.id, rewardId: reward.id };
      });
    },

    /** Danh sách skill người giới thiệu được chọn (giá ≤ trần thưởng) */
    async rewardableSkills(rewardId: string, userId: string, locale: string) {
      const reward = await d.repos.rewards.findById(rewardId);
      if (!reward || reward.userId !== userId) throw new DomainError('REWARD_NOT_FOUND');
      return d.skills.withinBudget(reward.maxValueVnd ?? REFERRAL_REWARD_MAX_VALUE_VND, locale, 100);
    },

    /**
     * UC: người giới thiệu chọn skill để nhận thưởng.
     * Giá skill > trần → DomainError. Cấp quyền + ghi CLAIMED trong cùng transaction,
     * nên nếu người khác (hay tab khác) vừa nhận trước thì quyền vừa cấp cũng bị rollback.
     */
    async claimSkillReward(userId: string, rewardId: string, skillId: string): Promise<{ entitlementId: string; skillId: string }> {
      if (!userId) throw new DomainError('UNAUTHENTICATED');
      const reward = await d.repos.rewards.findById(String(rewardId ?? ''));
      if (!reward || reward.userId !== userId) throw new DomainError('REWARD_NOT_FOUND');
      const price = await d.skills.priceOf(String(skillId ?? ''));
      if (price == null) throw new DomainError('REWARD_SKILL_NOT_FOUND');
      const owned = await d.repos.entitlements.hasSkill(userId, skillId);
      const check = checkSkillClaim(reward, { priceVnd: price, owned });
      if (!check.ok) throw new DomainError(check.error);

      const at = now();
      return d.uow(async (r) => {
        const entitlementId = await r.entitlements.grantSkill({ userId, skillId, note: `REFERRAL:${reward.referralId}` });
        if (!(await r.rewards.claimSkill(reward.id, { skillId, entitlementId, at }, VOIDABLE_REWARD_STATUSES))) {
          throw new DomainError('REWARD_NOT_CLAIMABLE'); // rollback: quyền vừa cấp không được giữ
        }
        await r.referrals.markRewarded(reward.referralId, at);
        return { entitlementId, skillId };
      });
    },

    /**
     * UC: đơn đầu bị hoàn tiền → hủy lượt giới thiệu (`VOID` + lý do) và hủy thưởng nếu chưa nhận.
     * Thưởng đã CLAIMED thì giữ nguyên, không thu lại quyền đã cấp.
     */
    async voidForOrder(orderId: string, reason: string): Promise<{ voided: boolean; reason: string }> {
      const ref = await d.repos.referrals.findByFirstOrder(String(orderId ?? ''));
      if (!ref) return { voided: false, reason: 'NO_REFERRAL' };
      return voidReferral(ref.id, reason);
    },

    voidReferral,

    /** Dữ liệu cho trang "Mời bạn": mã, đường dẫn mời, thống kê, lượt giới thiệu, thưởng */
    async overview(userId: string, limit = 50): Promise<{
      code: string; invitePath: string; maxRewardVnd: number;
      counts: ReturnType<typeof summarizeReferrals>;
      referrals: ReferralRecord[]; rewards: ReferralRewardRecord[];
    }> {
      const code = await ensureCode(userId);
      const [referrals, rewards] = await Promise.all([
        d.repos.referrals.listByReferrer(userId, limit),
        d.repos.rewards.listForUser(userId, limit),
      ]);
      return {
        code: code.code,
        invitePath: referralInvitePath(code.code),
        maxRewardVnd: REFERRAL_REWARD_MAX_VALUE_VND,
        counts: summarizeReferrals(referrals),
        referrals,
        rewards,
      };
    },
  };
}

export type ReferralService = ReturnType<typeof makeReferralService>;
