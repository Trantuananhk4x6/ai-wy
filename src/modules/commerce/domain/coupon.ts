// Quy tắc mã giảm giá thuần (FR-COM-08)
export interface CouponRule {
  code: string; percentOff: number | null; amountOff: number | null; minSubtotalVnd: number;
  maxUses: number | null; used: number; onePerUser: boolean; validFrom: Date | null; validTo: Date | null; isActive: boolean;
  /** Mã riêng của một người (thưởng giới thiệu, đổi XP). null = mã dùng chung. */
  assignedUserId: string | null;
}

export type CouponError = 'COUPON_NOT_FOUND' | 'COUPON_INACTIVE' | 'COUPON_NOT_STARTED' | 'COUPON_EXPIRED' | 'COUPON_USED_UP' | 'COUPON_ALREADY_USED' | 'COUPON_MIN_SUBTOTAL' | 'COUPON_NOT_YOURS';

export const normalizeCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');

/**
 * Tính số tiền giảm; không bao giờ giảm quá tạm tính (tổng không âm).
 *
 * `userId` là tham số BẮT BUỘC (cho null khi khách chưa đăng nhập) để không nơi
 * nào áp mã mà bỏ qua việc kiểm `assignedUserId` – mã riêng của người khác phải
 * bị từ chối, nếu không ai biết mã cũng dùng được mã thưởng của người ta.
 */
export function evaluateCoupon(c: CouponRule | null, subtotal: number, usedByUser: boolean, userId: string | null, now = new Date()):
  { ok: true; discount: number } | { ok: false; error: CouponError } {
  if (!c) return { ok: false, error: 'COUPON_NOT_FOUND' };
  if (!c.isActive) return { ok: false, error: 'COUPON_INACTIVE' };
  if (c.assignedUserId != null && c.assignedUserId !== userId) return { ok: false, error: 'COUPON_NOT_YOURS' };
  if (c.validFrom && c.validFrom > now) return { ok: false, error: 'COUPON_NOT_STARTED' };
  if (c.validTo && c.validTo < now) return { ok: false, error: 'COUPON_EXPIRED' };
  if (c.maxUses != null && c.used >= c.maxUses) return { ok: false, error: 'COUPON_USED_UP' };
  if (c.onePerUser && usedByUser) return { ok: false, error: 'COUPON_ALREADY_USED' };
  if (subtotal < c.minSubtotalVnd) return { ok: false, error: 'COUPON_MIN_SUBTOTAL' };
  const raw = c.percentOff ? Math.round((subtotal * c.percentOff) / 100 / 1000) * 1000 : (c.amountOff ?? 0);
  return { ok: true, discount: Math.max(0, Math.min(subtotal, raw)) };
}

/** Kiểm tra dữ liệu khi admin tạo mã */
export function validateCouponInput(i: { code: string; percentOff: number | null; amountOff: number | null }): string | null {
  if (!/^[A-Z0-9_-]{3,30}$/.test(i.code)) return 'Mã chỉ gồm chữ IN HOA, số, - hoặc _, dài 3–30 ký tự';
  if ((i.percentOff == null) === (i.amountOff == null)) return 'Chọn đúng một kiểu giảm: % hoặc số tiền';
  if (i.percentOff != null && (i.percentOff < 1 || i.percentOff > 100)) return '% giảm phải từ 1 đến 100';
  if (i.amountOff != null && i.amountOff < 1000) return 'Số tiền giảm tối thiểu 1.000đ';
  return null;
}
