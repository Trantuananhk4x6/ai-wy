// Huy hiệu (FR-GAM-03) – định nghĩa là HẰNG SỐ THUẦN, không có bảng định nghĩa trong cơ sở dữ liệu.
// Bảng `user_badges` chỉ lưu ai đã nhận (khóa chính (user_id, badge_code) nên trao lại không lỗi).

/** Ảnh chụp tiến độ của một người học – đủ để chạy mọi điều kiện huy hiệu */
export interface ProgressSnapshot {
  xp: number;
  streakDays: number;
  longestStreak: number;
  lessonsDone: number;
  coursesDone: number;
  practiceSubmits: number;
  /** Số skill đã dùng (đã bấm lấy prompt) */
  skillsUsed: number;
  /** Số phần "Khi nào không nên dùng AI" đã hoàn thành */
  warningSectionsDone: number;
  challengeDaysDone: number;
}

export const emptySnapshot: ProgressSnapshot = {
  xp: 0, streakDays: 0, longestStreak: 0, lessonsDone: 0, coursesDone: 0,
  practiceSubmits: 0, skillsUsed: 0, warningSectionsDone: 0, challengeDaysDone: 0,
};

export interface BadgeDef {
  code: string;
  /** Khóa i18n (messages/vi.json + en.json) – domain không chứa chữ hiển thị */
  titleKey: string;
  descKey: string;
  earned(s: ProgressSnapshot): boolean;
}

export const BADGES: readonly BadgeDef[] = [
  { code: 'FIRST_PROMPT', titleKey: 'gamification.badge_FIRST_PROMPT', descKey: 'gamification.badgeDesc_FIRST_PROMPT', earned: (s) => s.skillsUsed >= 1 },
  { code: 'STREAK_7', titleKey: 'gamification.badge_STREAK_7', descKey: 'gamification.badgeDesc_STREAK_7', earned: (s) => s.longestStreak >= 7 },
  { code: 'AI_AWARE', titleKey: 'gamification.badge_AI_AWARE', descKey: 'gamification.badgeDesc_AI_AWARE', earned: (s) => s.warningSectionsDone >= 10 },
  { code: 'FIRST_COURSE', titleKey: 'gamification.badge_FIRST_COURSE', descKey: 'gamification.badgeDesc_FIRST_COURSE', earned: (s) => s.coursesDone >= 1 },
  { code: 'PRACTICE_10', titleKey: 'gamification.badge_PRACTICE_10', descKey: 'gamification.badgeDesc_PRACTICE_10', earned: (s) => s.practiceSubmits >= 10 },
  { code: 'XP_1000', titleKey: 'gamification.badge_XP_1000', descKey: 'gamification.badgeDesc_XP_1000', earned: (s) => s.xp >= 1000 },
  { code: 'STREAK_21', titleKey: 'gamification.badge_STREAK_21', descKey: 'gamification.badgeDesc_STREAK_21', earned: (s) => s.longestStreak >= 21 },
];

export const BADGE_CODES: readonly string[] = BADGES.map((b) => b.code);
export const findBadge = (code: string): BadgeDef | null => BADGES.find((b) => b.code === code) ?? null;

/** Mọi huy hiệu mà ảnh chụp tiến độ này đã đạt */
export const earnedBadgeCodes = (s: ProgressSnapshot): string[] => BADGES.filter((b) => b.earned(s)).map((b) => b.code);

/** Huy hiệu vừa đạt mà chưa có trong danh sách đã nhận – để chỉ chèn những dòng mới */
export function newlyEarnedBadges(s: ProgressSnapshot, owned: Iterable<string>): string[] {
  const have = new Set(owned);
  return earnedBadgeCodes(s).filter((c) => !have.has(c));
}
