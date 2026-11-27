/**
 * Quy tắc mã giảm giá RIÊNG của một người (cột `coupons.assigned_user_id`) – thuần, không IO.
 *
 * Mã có `assignedUserId` chỉ chính người đó dùng được; `null` = mã dùng chung như trước.
 * Module `commerce` cần gọi `checkAssignedCoupon` trong `evaluateCoupon`/`quote`
 * (xem báo cáo `_out/bao-cao-growth.md`) để mã thưởng không bị người khác dùng.
 */
export type AssignedCouponError = 'COUPON_NOT_YOURS';

/** Ưu đãi đơn đầu cho bạn mới được giới thiệu */
export const INVITED_DISCOUNT_PERCENT = 20;
/** Số ngày hiệu lực của mã tặng bạn mới */
export const INVITED_COUPON_VALID_DAYS = 90;

export interface AssignedCoupon { assignedUserId: string | null }

/** Người này có được phép dùng mã không (mã dùng chung → luôn được) */
export function canUseAssignedCoupon(c: AssignedCoupon, userId: string | null | undefined): boolean {
  return c.assignedUserId == null || c.assignedUserId === userId;
}

/** Dạng kết quả giống `evaluateCoupon` của commerce để ghép vào chuỗi kiểm tra */
export function checkAssignedCoupon(c: AssignedCoupon, userId: string | null | undefined):
  { ok: true } | { ok: false; error: AssignedCouponError } {
  return canUseAssignedCoupon(c, userId) ? { ok: true } : { ok: false, error: 'COUPON_NOT_YOURS' };
}

export interface InvitedCouponInput {
  code: string;
  percentOff: number;
  minSubtotalVnd: number;
  maxUses: number;
  onePerUser: boolean;
  assignedUserId: string;
  validFrom: Date;
  validTo: Date;
  note: string;
}

/** Nhãn ghi vào `coupons.note` để tìm lại mã đã tặng (không tạo trùng) */
export const INVITED_COUPON_NOTE = 'REFERRAL_WELCOME';

/** Dữ liệu mã giảm 20% riêng cho bạn mới – thuần, repository chỉ việc ghi xuống DB */
export function invitedCouponInput(i: { code: string; invitedUserId: string; now: Date; validDays?: number }): InvitedCouponInput {
  const days = i.validDays ?? INVITED_COUPON_VALID_DAYS;
  return {
    code: i.code,
    percentOff: INVITED_DISCOUNT_PERCENT,
    minSubtotalVnd: 0,
    maxUses: 1,
    onePerUser: true,
    assignedUserId: i.invitedUserId,
    validFrom: i.now,
    validTo: new Date(i.now.getTime() + days * 86_400_000),
    note: INVITED_COUPON_NOTE,
  };
}
