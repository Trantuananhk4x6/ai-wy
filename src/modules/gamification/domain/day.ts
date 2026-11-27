// Ngày theo giờ Việt Nam (UTC+7, không có giờ mùa hè) – thuần, không gọi new Date() cho "hôm nay".
// Mọi hàm nhận ngày dạng 'YYYY-MM-DD' hoặc một Date cụ thể do tầng trên truyền vào.
export const DAY_MS = 86_400_000;
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export type DayString = string; // 'YYYY-MM-DD'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function utcMs(day: DayString): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Ngày lịch Việt Nam của một mốc thời gian */
export const vnDay = (at: Date): DayString => fmt(at.getTime() + VN_OFFSET_MS);

/** 00:00:00.000 giờ Việt Nam của một ngày */
export const vnStartOfDay = (day: DayString): Date => new Date(utcMs(day) - VN_OFFSET_MS);

/** 23:59:59.999 giờ Việt Nam của một ngày – mốc hạn nộp bài */
export const vnEndOfDay = (day: DayString): Date => new Date(utcMs(day) - VN_OFFSET_MS + DAY_MS - 1);

/** Dạng ngày hợp lệ và tồn tại trên lịch ('2026-02-30' là sai) */
export const isValidDay = (s: string): boolean => DAY_RE.test(s) && fmt(utcMs(s)) === s;

/** Cộng/trừ ngày lịch (qua tháng, qua năm, năm nhuận đều đúng) */
export const addDays = (day: DayString, n: number): DayString => fmt(utcMs(day) + n * DAY_MS);

/** Số ngày từ `from` đến `to` (âm nếu `to` ở quá khứ) */
export const diffDays = (from: DayString, to: DayString): number => Math.round((utcMs(to) - utcMs(from)) / DAY_MS);

/** Tuần chứa `day` theo giờ Việt Nam: thứ Hai → Chủ nhật (bảng xếp hạng tuần – FR-GAM-05) */
export function weekRange(day: DayString): { from: DayString; to: DayString } {
  const back = (new Date(utcMs(day)).getUTCDay() + 6) % 7; // 0 = Chủ nhật → lùi 6 ngày
  const from = addDays(day, -back);
  return { from, to: addDays(from, 6) };
}
