// Điều kiện hoàn cọc (SRS mục 3.12) – hàm THUẦN.
// Hệ thống KHÔNG tự chuyển tiền: ngày 22 chỉ xuất danh sách người đủ điều kiện cho kế toán.

export interface RefundInput {
  /** Số ngày đã nộp hợp lệ (bài ACCEPTED; LATE không tính) */
  validDays: number;
  /** challenges.days – mặc định 21 */
  totalDays: number;
}

export interface RefundEligibility {
  eligible: boolean;
  validDays: number;
  totalDays: number;
  missingDays: number;
}

/** Đủ điều kiện hoàn cọc khi nộp hợp lệ đủ cả `totalDays` ngày của thử thách */
export function refundEligibility(i: RefundInput): RefundEligibility {
  const totalDays = Math.max(0, i.totalDays);
  const validDays = Math.min(Math.max(0, i.validDays), totalDays);
  const missingDays = Math.max(0, totalDays - validDays);
  return { eligible: totalDays > 0 && missingDays === 0, validDays, totalDays, missingDays };
}

/** Tỷ lệ hoàn thành 0…1 (làm tròn 4 chữ số) */
export function completionRate(validDays: number, totalDays: number): number {
  if (totalDays <= 0) return 0;
  return Math.round((Math.min(Math.max(validDays, 0), totalDays) / totalDays) * 10_000) / 10_000;
}

/** Tiền cọc là số nguyên VND; hệ thống chỉ ghi số tiền phải hoàn, không chi tiền */
export const refundAmountVnd = (depositVnd: number, e: RefundEligibility): number => (e.eligible ? Math.max(0, Math.trunc(depositVnd)) : 0);
