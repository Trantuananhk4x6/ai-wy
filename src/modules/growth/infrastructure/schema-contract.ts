import { REFERRAL_REWARD_KINDS, REFERRAL_REWARD_STATUSES, REFERRAL_STATUSES } from '@/shared/db/schema';
import type { ReferralRewardKind, ReferralRewardStatus, ReferralStatus } from '../domain/referral';

/**
 * Chốt ở mức biên dịch: các union thuần trong `domain/referral.ts` phải trùng
 * hằng enum của schema. `domain`/`application` không được import `@/shared/db`
 * (quy tắc 1 và 2 của `npm run lint:arch`), nên việc đối chiếu làm ở tầng
 * infrastructure – nơi duy nhất được biết đến Drizzle. Lệch một giá trị → `npx tsc` báo lỗi.
 */
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

export const SCHEMA_CONTRACT_OK: [
  Exact<ReferralStatus, (typeof REFERRAL_STATUSES)[number]>,
  Exact<ReferralRewardKind, (typeof REFERRAL_REWARD_KINDS)[number]>,
  Exact<ReferralRewardStatus, (typeof REFERRAL_REWARD_STATUSES)[number]>,
] = [true, true, true];
