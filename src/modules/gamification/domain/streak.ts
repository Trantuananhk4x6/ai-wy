// Chuỗi ngày học (FR-GAM-01) – thuần: `today` do tầng trên truyền vào, domain không gọi new Date().
import { diffDays, type DayString } from './day';

export interface StreakState {
  lastActiveDay: DayString | null;
  streakDays: number;
  longestStreak: number;
}

/**
 * Cùng ngày → chuỗi không đổi. Đúng ngày kế tiếp → +1. Cách ≥ 2 ngày (hoặc chưa học bao giờ) → về 1.
 * `changed` = false khi không có gì phải ghi vào cơ sở dữ liệu.
 */
export function nextStreak(s: StreakState, today: DayString): StreakState & { changed: boolean } {
  if (s.lastActiveDay === today) return { ...s, changed: false };
  const gap = s.lastActiveDay ? diffDays(s.lastActiveDay, today) : null;
  if (gap !== null && gap < 0) return { ...s, changed: false }; // mốc quá khứ (dữ liệu lệch) – giữ nguyên
  const streakDays = gap === 1 ? s.streakDays + 1 : 1;
  return { lastActiveDay: today, streakDays, longestStreak: Math.max(s.longestStreak, streakDays), changed: true };
}

/** Chuỗi sẽ mất nếu hôm nay không học (dùng cho nhắc nhẹ 20:00 – FR-GAM-01) */
export const streakAtRisk = (s: StreakState, today: DayString): boolean =>
  s.streakDays > 0 && !!s.lastActiveDay && diffDays(s.lastActiveDay, today) === 1;
