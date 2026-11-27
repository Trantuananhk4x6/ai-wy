// Lịch của một đợt thử thách – thuần, "hôm nay" do tầng trên truyền vào.
// Dùng lại các hàm ngày theo giờ Việt Nam của module gamification (domain → domain).
import { addDays, diffDays, vnEndOfDay, type DayString } from '@/modules/gamification/domain/day';
import { completionRate } from './refund';

/** Ngày thứ mấy của đợt: 1…days. 0 = chưa bắt đầu, > days = đã kết thúc */
export function dayIndexOn(startDate: DayString, today: DayString): number {
  const n = diffDays(startDate, today) + 1;
  return n < 1 ? 0 : n;
}

/** Hạn nộp của một ngày trong đợt: 23:59:59.999 giờ Việt Nam */
export const dueAtFor = (startDate: DayString, dayIndex: number): Date => vnEndOfDay(addDays(startDate, dayIndex - 1));

/** Ngày cuối của đợt (đợt 21 ngày bắt đầu 01 → ngày cuối là 21) */
export const lastDay = (startDate: DayString, days: number): DayString => addDays(startDate, days - 1);

/** Ngày xuất danh sách hoàn cọc cho kế toán = ngày sau ngày cuối (đợt 21 ngày → ngày 22) */
export const refundExportDay = (startDate: DayString, days: number): DayString => addDays(startDate, days);

/** Đã đến (hoặc qua) ngày xuất danh sách chưa */
export const isRefundExportDue = (startDate: DayString, days: number, today: DayString): boolean =>
  diffDays(refundExportDay(startDate, days), today) >= 0;

export interface CohortProgress {
  participants: number;
  totalDays: number;
  /** Số người nộp hợp lệ đủ cả đợt */
  finishers: number;
  /** Trung bình số ngày hợp lệ mỗi người (1 chữ số thập phân) */
  avgValidDays: number;
  /** Tỷ lệ hoàn thành của đợt 0…1 – công bố công khai, không lộ danh tính */
  completionRate: number;
}

/**
 * Tiến độ công khai của đợt: chỉ nhận danh sách SỐ ngày hợp lệ (không kèm id, tên hay email).
 */
export function cohortProgress(validDaysPerPerson: readonly number[], totalDays: number): CohortProgress {
  const participants = validDaysPerPerson.length;
  const sum = validDaysPerPerson.reduce((a, b) => a + Math.min(Math.max(b, 0), totalDays), 0);
  return {
    participants,
    totalDays,
    finishers: validDaysPerPerson.filter((n) => totalDays > 0 && n >= totalDays).length,
    avgValidDays: participants ? Math.round((sum / participants) * 10) / 10 : 0,
    completionRate: participants ? completionRate(sum / participants, totalDays) : 0,
  };
}
