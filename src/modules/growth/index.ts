// Composition root module growth (Giới thiệu bạn bè – FR-GRW-01): nối use case với repository thật.
import 'server-only';
import { getDb, transaction, type DbProvider } from '@/shared/db/client';
import { makeReferralService } from './application/referral.service';
import type { GrowthRepos, GrowthUow } from './application/ports';
import {
  makeAssignedCouponRepository, makeOrderReader, makeReferralCodeRepository, makeReferralEntitlementWriter,
  makeReferralRepository, makeReferralRewardRepository, makeSkillRewardReader,
} from './infrastructure/referral.repository';
import './infrastructure/schema-contract';

/** Repository của growth gắn với một kết nối/transaction */
export const growthRepos = (db: DbProvider): GrowthRepos => ({
  codes: makeReferralCodeRepository(db),
  referrals: makeReferralRepository(db),
  rewards: makeReferralRewardRepository(db),
  coupons: makeAssignedCouponRepository(db),
  entitlements: makeReferralEntitlementWriter(db),
});

/**
 * Unit of Work: ghi `referrals` + `referral_rewards` + `coupons` + `entitlements` trong một transaction
 * (mẫu ở `payments/index.ts`). Chỉ chứa thao tác DB – gửi email/thông báo làm sau khi commit.
 */
export const growthUow: GrowthUow = (fn) => transaction((tx) => fn(growthRepos(() => Promise.resolve(tx))));

export const referralService = makeReferralService({
  repos: growthRepos(getDb),
  uow: growthUow,
  orders: makeOrderReader(getDb),
  skills: makeSkillRewardReader(getDb),
});

export type { ReferralRecord, ReferralRewardRecord } from './application/ports';
export type { ReferralRewardKind, ReferralRewardStatus, ReferralStatus } from './domain/referral';
export { REFERRAL_REWARD_MAX_VALUE_VND } from './domain/referral';
export { INVITED_DISCOUNT_PERCENT, canUseAssignedCoupon, checkAssignedCoupon } from './domain/assigned-coupon';
export { normalizeReferralCode, referralInvitePath } from './domain/referral-code';
