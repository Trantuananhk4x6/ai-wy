import type { InvitedCouponInput } from '../domain/assigned-coupon';
import type { ReferralRewardKind, ReferralRewardStatus, ReferralStatus } from '../domain/referral';

export interface ReferralCodeRecord { id: string; userId: string; code: string; createdAt: Date }
export interface ReferralRecord {
  id: string; referrerUserId: string; invitedUserId: string; code: string; status: ReferralStatus;
  firstOrderId: string | null; qualifiedAt: Date | null; rewardedAt: Date | null; voidReason: string | null; createdAt: Date;
}
export interface ReferralRewardRecord {
  id: string; referralId: string; userId: string; kind: ReferralRewardKind; status: ReferralRewardStatus;
  maxValueVnd: number | null; couponId: string | null; skillId: string | null; entitlementId: string | null;
  creditVnd: number | null; claimedAt: Date | null; createdAt: Date;
}
export interface AssignedCouponRecord { id: string; code: string; assignedUserId: string | null; validTo: Date | null }

export interface ReferralCodeRepository {
  findByUser(userId: string): Promise<ReferralCodeRecord | null>;
  findByCode(code: string): Promise<ReferralCodeRecord | null>;
  /** Tạo mã; null nếu mã (hoặc mã của người này) đã tồn tại → gọi lại với mã khác */
  insert(userId: string, code: string): Promise<ReferralCodeRecord | null>;
}

export interface ReferralRepository {
  findById(id: string): Promise<ReferralRecord | null>;
  findByInvited(invitedUserId: string): Promise<ReferralRecord | null>;
  findByFirstOrder(orderId: string): Promise<ReferralRecord | null>;
  listByReferrer(referrerUserId: string, limit: number): Promise<ReferralRecord[]>;
  /** Ghi nhận PENDING; null nếu bạn mới đã có người giới thiệu (unique `invited_user_id`) */
  insertPending(i: { referrerUserId: string; invitedUserId: string; code: string }): Promise<ReferralRecord | null>;
  /** Cập nhật có điều kiện PENDING → QUALIFIED; null nếu lượt này không còn PENDING (chống chạy đua) */
  qualify(referralId: string, i: { firstOrderId: string; at: Date }): Promise<ReferralRecord | null>;
  /** QUALIFIED → REWARDED khi người giới thiệu đã nhận thưởng; false nếu không đổi được */
  markRewarded(referralId: string, at: Date): Promise<boolean>;
  /** → VOID kèm lý do, chỉ từ các trạng thái cho phép; false nếu không đổi được */
  markVoid(referralId: string, reason: string, from: ReferralStatus[]): Promise<boolean>;
}

export interface ReferralRewardRepository {
  findById(id: string): Promise<ReferralRewardRecord | null>;
  findByReferral(referralId: string): Promise<ReferralRewardRecord | null>;
  listForUser(userId: string, limit: number): Promise<ReferralRewardRecord[]>;
  /** Tạo thưởng; null nếu lượt giới thiệu đã có thưởng (unique `referral_id`) → chỉ thưởng 1 lần */
  issue(i: { referralId: string; userId: string; kind: ReferralRewardKind; status: ReferralRewardStatus; maxValueVnd: number | null }): Promise<ReferralRewardRecord | null>;
  /** Cập nhật có điều kiện → CLAIMED; false nếu lượt khác đã nhận trước (chống chạy đua) */
  claimSkill(rewardId: string, i: { skillId: string; entitlementId: string; at: Date }, from: ReferralRewardStatus[]): Promise<boolean>;
  markVoid(rewardId: string, from: ReferralRewardStatus[]): Promise<boolean>;
}

export interface AssignedCouponRepository {
  /** Tạo mã riêng; null nếu `code` trùng → gọi lại với mã khác */
  create(i: InvitedCouponInput): Promise<AssignedCouponRecord | null>;
  /** Mã đã tặng người này theo nhãn `note` (để không tặng trùng) */
  findForUser(userId: string, note: string): Promise<AssignedCouponRecord | null>;
}

export interface SkillRewardReader {
  /** Giá áp dụng của skill (đã tính khuyến mãi, VND nguyên); null nếu skill không bán lẻ/không hoạt động */
  priceOf(skillId: string): Promise<number | null>;
  /** Danh sách skill còn trong trần giá thưởng, cho người giới thiệu chọn */
  withinBudget(maxValueVnd: number, locale: string, limit: number): Promise<{ skillId: string; title: string; slug: string; priceVnd: number }[]>;
}

export interface ReferralEntitlementWriter {
  /** Người này đã có quyền xem skill chưa (còn hiệu lực) */
  hasSkill(userId: string, skillId: string): Promise<boolean>;
  /** Cấp quyền skill nguồn 'REFERRAL' (trọn đời); trả id để lưu vào `referral_rewards.entitlement_id` */
  grantSkill(i: { userId: string; skillId: string; note: string }): Promise<string>;
}

export interface OrderReader {
  find(orderId: string): Promise<{ id: string; userId: string; status: string; paidAt: Date | null } | null>;
  /** Id đơn PAID sớm nhất của người này; null nếu chưa có đơn nào đã thanh toán */
  firstPaidOrderId(userId: string): Promise<string | null>;
}

/** Bộ repository ghi của module – dùng trong Unit of Work để nhiều bảng cùng commit */
export interface GrowthRepos {
  codes: ReferralCodeRepository;
  referrals: ReferralRepository;
  rewards: ReferralRewardRepository;
  coupons: AssignedCouponRepository;
  entitlements: ReferralEntitlementWriter;
}
/** Chạy nhiều thao tác ghi trong một transaction (xem `payments/index.ts`) */
export type GrowthUow = <T>(fn: (repos: GrowthRepos) => Promise<T>) => Promise<T>;
