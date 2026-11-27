// Đổi XP lấy mã giảm giá (FR-GAM-06): 1.000 XP = mã giảm 20% một skill pack.
import { availableXp } from './xp';

export const XP_PER_REDEMPTION = 1000;
export const REDEEM_PERCENT_OFF = 20;
export const REDEEM_VALID_DAYS = 60;

/** Đủ XP để đổi? (XP còn dùng được = xp − xpSpent) */
export const canRedeem = (p: { xp: number; xpSpent: number }): boolean => availableXp(p) >= XP_PER_REDEMPTION;

/** Số mã có thể đổi với số XP đang có */
export const redeemableCount = (p: { xp: number; xpSpent: number }): number => Math.floor(availableXp(p) / XP_PER_REDEMPTION);

// Bỏ các ký tự dễ đọc lẫn (0/O, 1/I)
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Mã giảm giá riêng của người đổi: 'XP' + 10 ký tự ngẫu nhiên (luôn IN HOA như bảng coupons) */
export function newRedemptionCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length) % ALPHABET.length];
  return 'XP' + s;
}

export interface RedemptionCouponPlan {
  code: string;
  percentOff: number;
  minSubtotalVnd: number;
  maxUses: number;
  onePerUser: boolean;
  assignedUserId: string;
  validFrom: Date;
  validTo: Date;
  note: string;
  xpSpent: number;
}

/** Mô tả mã giảm giá sinh ra khi đổi XP – thuần, để test không cần cơ sở dữ liệu */
export function redemptionCouponPlan(userId: string, now: Date, code: string): RedemptionCouponPlan {
  return {
    code,
    percentOff: REDEEM_PERCENT_OFF,
    minSubtotalVnd: 0,
    maxUses: 1,
    onePerUser: true,
    assignedUserId: userId,
    validFrom: now,
    validTo: new Date(now.getTime() + REDEEM_VALID_DAYS * 86_400_000),
    note: `Đổi ${XP_PER_REDEMPTION} XP (FR-GAM-06)`,
    xpSpent: XP_PER_REDEMPTION,
  };
}
