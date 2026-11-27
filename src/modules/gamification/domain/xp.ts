// XP và cấp độ (FR-GAM-02) – quy tắc thuần, không IO.
// Kiểu khai báo lại tại domain để không phụ thuộc schema; infrastructure kiểm tra khớp với XP_KINDS/GAM_LEVELS.
export type XpKind = 'LESSON_DONE' | 'COURSE_DONE' | 'PRACTICE_SUBMIT' | 'SKILL_USED' | 'CHALLENGE_DAY';
export type GamLevel = 'NEWCOMER' | 'PROFICIENT' | 'EXPERT';

/** Hoàn thành bài +10, hoàn thành khóa +100, nộp bài thực hành +20 (SRS FR-GAM-02) */
export const XP_FOR: Record<XpKind, number> = {
  LESSON_DONE: 10,
  COURSE_DONE: 100,
  PRACTICE_SUBMIT: 20,
  SKILL_USED: 5,
  CHALLENGE_DAY: 15,
};

/** Ngưỡng XP: Người mới → Thành thạo → Chuyên gia (xếp giảm dần để tra cứu) */
export const LEVEL_THRESHOLDS: readonly { level: GamLevel; minXp: number }[] = [
  { level: 'EXPERT', minXp: 3000 },
  { level: 'PROFICIENT', minXp: 500 },
  { level: 'NEWCOMER', minXp: 0 },
];

/** Cấp độ ứng với một mốc XP (XP âm hay 0 → NEWCOMER) */
export function levelForXp(xp: number): GamLevel {
  for (const t of LEVEL_THRESHOLDS) if (xp >= t.minXp) return t.level;
  return 'NEWCOMER';
}

/** Còn bao nhiêu XP nữa thì lên cấp; `next` null khi đã ở cấp cao nhất */
export function nextLevel(xp: number): { next: GamLevel | null; remaining: number } {
  const up = [...LEVEL_THRESHOLDS].reverse().find((t) => t.minXp > xp);
  return up ? { next: up.level, remaining: up.minXp - xp } : { next: null, remaining: 0 };
}

/** XP còn dùng được = đã tích − đã đổi (không bao giờ âm) */
export const availableXp = (p: { xp: number; xpSpent: number }): number => Math.max(0, p.xp - p.xpSpent);
