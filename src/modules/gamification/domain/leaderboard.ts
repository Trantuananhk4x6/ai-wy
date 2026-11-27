// Bảng xếp hạng tuần (FR-GAM-05) – CHỈ tên hiển thị, không bao giờ có email.
export interface LeaderboardEntry { name: string; xp: number; isYou: boolean }
export interface RankedEntry extends LeaderboardEntry { rank: number }

/** Xếp hạng theo XP giảm dần; bằng điểm thì cùng hạng (1, 2, 2, 4) */
export function rankLeaderboard(rows: readonly LeaderboardEntry[]): RankedEntry[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  const out: RankedEntry[] = [];
  let rank = 0;
  let prevXp: number | null = null;
  sorted.forEach((r, i) => {
    if (prevXp === null || r.xp !== prevXp) rank = i + 1;
    prevXp = r.xp;
    out.push({ ...r, rank });
  });
  return out;
}
