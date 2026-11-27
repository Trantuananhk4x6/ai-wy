/**
 * Quy tắc ghế doanh nghiệp – thuần, không IO (FR-B2B-02, UC-18).
 *
 * KHÔNG có cột đếm ghế. Số ghế đã dùng luôn được đếm từ `entitlements`
 * của tổ chức có `revoked_at IS NULL`. Thu hồi ghế = đặt `revoked_at`,
 * ghế trống lập tức cấp lại được cho người khác.
 */
export interface SeatUsage {
  /** Số ghế đã mua (`organizations.seats_total`) */
  seatsTotal: number;
  /** Số `entitlements` của tổ chức còn hiệu lực (revoked_at IS NULL) */
  seatsUsed: number;
}

export const remainingSeats = (u: SeatUsage): number => Math.max(0, u.seatsTotal - u.seatsUsed);

/** Còn chỗ để một người nữa nhận lời mời hay không */
export const hasFreeSeat = (u: SeatUsage): boolean => u.seatsUsed < u.seatsTotal;

/** Vượt ghế (dữ liệu lệch) – dùng để cảnh báo trên bảng quản trị */
export const isOverSubscribed = (u: SeatUsage): boolean => u.seatsUsed > u.seatsTotal;

/** `seats_total` là số nguyên không âm, có trần để tránh nhập sai (ví dụ dán cả số tiền) */
export const MAX_SEATS = 10_000;
export function normalizeSeatsTotal(n: unknown): number | null {
  let v: number;
  if (typeof n === 'number') v = n;
  else {
    const raw = String(n ?? '').trim();
    if (!/^\d{1,6}$/.test(raw)) return null; // rỗng / có chữ / số âm / số lẻ → không hợp lệ
    v = Number(raw);
  }
  if (!Number.isInteger(v) || v < 0 || v > MAX_SEATS) return null;
  return v;
}

/** Gói ghế: món trong đơn B2B đã thanh toán (null accessDays = trọn đời) */
export interface SeatPlan {
  productId: string;
  resourceType: 'SKILL' | 'COURSE' | 'RESOURCE' | 'PACKAGE' | 'MEMBERSHIP';
  resourceId: string;
  accessDays: number | null;
}

/** Hạn của ghế tính từ lúc nhân viên nhận lời mời; null = trọn đời */
export function seatExpiry(plan: Pick<SeatPlan, 'accessDays'>, now: Date): Date | null {
  return plan.accessDays ? new Date(now.getTime() + plan.accessDays * 86_400_000) : null;
}

/**
 * Gói ghế của tổ chức = MỘT món duy nhất, để "số entitlements còn hiệu lực" luôn bằng "số ghế đã dùng".
 * Ưu tiên gói Pro (MEMBERSHIP) → combo (PACKAGE) → món đầu tiên của đơn đã thanh toán gần nhất.
 */
export function pickSeatPlan(candidates: SeatPlan[]): SeatPlan | null {
  if (!candidates.length) return null;
  return candidates.find((c) => c.resourceType === 'MEMBERSHIP')
    ?? candidates.find((c) => c.resourceType === 'PACKAGE')
    ?? candidates[0];
}
