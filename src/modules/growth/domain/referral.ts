// Quy tắc giới thiệu bạn bè thuần (FR-GRW-01) – không IO, không framework.
// Các union dưới đây phải trùng hằng enum trong `@/shared/db/schema`
// (`REFERRAL_STATUSES`, `REFERRAL_REWARD_KINDS`, `REFERRAL_REWARD_STATUSES`);
// `infrastructure/schema-contract.ts` chốt việc đó ở mức biên dịch.
export type ReferralStatus = 'PENDING' | 'QUALIFIED' | 'REWARDED' | 'VOID';
export type ReferralRewardKind = 'COUPON' | 'SKILL_CHOICE' | 'CREDIT';
export type ReferralRewardStatus = 'PENDING' | 'ISSUED' | 'CLAIMED' | 'VOID';

/** Trần giá skill người giới thiệu được chọn làm thưởng (VND, số nguyên) */
export const REFERRAL_REWARD_MAX_VALUE_VND = 49_000;

/** Lượt giới thiệu chỉ được tính thưởng khi còn PENDING (chống trả thưởng 2 lần) */
export const QUALIFIABLE_REFERRAL_STATUSES: ReferralStatus[] = ['PENDING'];
/** Trạng thái còn hủy được khi đơn đầu bị hoàn tiền */
export const VOIDABLE_REFERRAL_STATUSES: ReferralStatus[] = ['PENDING', 'QUALIFIED', 'REWARDED'];
/** Thưởng chưa dùng thì hủy được */
export const VOIDABLE_REWARD_STATUSES: ReferralRewardStatus[] = ['PENDING', 'ISSUED'];

export type ReferralError =
  | 'REFERRAL_SELF'
  | 'REFERRAL_CODE_INVALID'
  | 'REFERRAL_ALREADY_RECORDED';

/** Ghi nhận được lượt giới thiệu không: không tự giới thiệu mình, mỗi bạn mới đúng một người giới thiệu */
export function checkReferral(i: { referrerUserId: string; invitedUserId: string; alreadyReferred: boolean }):
  { ok: true } | { ok: false; error: ReferralError } {
  if (!i.referrerUserId || !i.invitedUserId) return { ok: false, error: 'REFERRAL_CODE_INVALID' };
  if (i.referrerUserId === i.invitedUserId) return { ok: false, error: 'REFERRAL_SELF' };
  if (i.alreadyReferred) return { ok: false, error: 'REFERRAL_ALREADY_RECORDED' };
  return { ok: true };
}

/** Đơn vừa thanh toán có làm lượt giới thiệu đủ điều kiện thưởng không */
export function qualifies(i: { status: ReferralStatus; orderStatus: string; isFirstPaidOrder: boolean }): boolean {
  return i.orderStatus === 'PAID' && i.isFirstPaidOrder && QUALIFIABLE_REFERRAL_STATUSES.includes(i.status);
}

export type RewardClaimError =
  | 'REWARD_NOT_CLAIMABLE'
  | 'REWARD_WRONG_KIND'
  | 'REWARD_SKILL_TOO_EXPENSIVE'
  | 'REWARD_SKILL_OWNED';

/** Người giới thiệu chọn skill: chỉ thưởng dạng SKILL_CHOICE còn hiệu lực, giá ≤ trần, chưa sở hữu */
export function checkSkillClaim(
  reward: { kind: ReferralRewardKind; status: ReferralRewardStatus; maxValueVnd: number | null },
  skill: { priceVnd: number; owned: boolean },
): { ok: true; maxValueVnd: number } | { ok: false; error: RewardClaimError } {
  if (reward.kind !== 'SKILL_CHOICE') return { ok: false, error: 'REWARD_WRONG_KIND' };
  if (!VOIDABLE_REWARD_STATUSES.includes(reward.status)) return { ok: false, error: 'REWARD_NOT_CLAIMABLE' };
  const max = reward.maxValueVnd ?? REFERRAL_REWARD_MAX_VALUE_VND;
  if (skill.owned) return { ok: false, error: 'REWARD_SKILL_OWNED' };
  if (!Number.isInteger(skill.priceVnd) || skill.priceVnd < 0) return { ok: false, error: 'REWARD_SKILL_TOO_EXPENSIVE' };
  if (skill.priceVnd > max) return { ok: false, error: 'REWARD_SKILL_TOO_EXPENSIVE' };
  return { ok: true, maxValueVnd: max };
}

export type VoidPlan = {
  voidReferral: boolean;
  voidReward: boolean;
  reason: 'OK' | 'ALREADY_VOID' | 'REWARD_CLAIMED';
};

/**
 * Đơn đầu bị hoàn tiền → hủy lượt giới thiệu.
 * Thưởng chưa CLAIMED thì hủy luôn; đã CLAIMED thì giữ nguyên (không thu lại quyền đã cấp).
 */
export function planVoid(status: ReferralStatus, rewardStatus: ReferralRewardStatus | null): VoidPlan {
  if (status === 'VOID') return { voidReferral: false, voidReward: false, reason: 'ALREADY_VOID' };
  if (rewardStatus === 'CLAIMED') return { voidReferral: false, voidReward: false, reason: 'REWARD_CLAIMED' };
  return { voidReferral: true, voidReward: rewardStatus != null, reason: 'OK' };
}

/** Thống kê cho trang "Mời bạn" – thuần, để test không cần DB */
export function summarizeReferrals(list: { status: ReferralStatus }[]) {
  const count = (s: ReferralStatus) => list.filter((r) => r.status === s).length;
  return {
    total: list.length,
    pending: count('PENDING'),
    qualified: count('QUALIFIED'),
    rewarded: count('REWARDED'),
    voided: count('VOID'),
  };
}
