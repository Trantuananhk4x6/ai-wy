import type { DayString } from '../domain/day';
import type { ProgressSnapshot } from '../domain/badges';
import type { PublicCourse } from '../domain/public-profile';
import type { GamLevel, XpKind } from '../domain/xp';

export interface ProfileRecord {
  userId: string;
  xp: number;
  xpSpent: number;
  level: GamLevel;
  streakDays: number;
  longestStreak: number;
  lastActiveDay: DayString | null;
  publicProfile: boolean;
  publicSlug: string | null;
}

export interface XpEventInput { userId: string; kind: XpKind; amount: number; refId: string; day: DayString }

export interface XpEventRepository {
  /**
   * Chèn sự kiện XP theo khóa duy nhất (userId, kind, refId).
   * false = đã có từ trước → học lại một bài KHÔNG cộng XP lần hai.
   */
  insertOnce(e: XpEventInput): Promise<boolean>;
}

/** Trạng thái chuỗi ngày cần ghi; null = hoạt động trong cùng ngày, không phải ghi */
export type StreakPatch = { streakDays: number; longestStreak: number; lastActiveDay: DayString } | null;

export interface ProfileRepository {
  find(userId: string): Promise<ProfileRecord | null>;
  /** Đọc hồ sơ, tự tạo nếu chưa có (idempotent) */
  ensure(userId: string): Promise<ProfileRecord>;
  /** Cộng XP + ghi cấp độ và chuỗi ngày – gọi trong CÙNG transaction với insertOnce */
  applyActivity(userId: string, p: { addXp: number; level: GamLevel; streak: StreakPatch }): Promise<void>;
  /** Trừ XP bằng cập nhật có điều kiện (xp − xp_spent >= amount); false = không đủ XP */
  spendXp(userId: string, amount: number): Promise<boolean>;
  setPublicProfile(userId: string, v: { enabled: boolean; slug: string | null }): Promise<void>;
  /** Hồ sơ theo slug công khai; KHÔNG BAO GIỜ trả email */
  findByPublicSlug(slug: string): Promise<(ProfileRecord & { name: string }) | null>;
  slugTakenByOther(slug: string, userId: string): Promise<boolean>;
}

export interface BadgeRepository {
  codesFor(userId: string): Promise<string[]>;
  /** Trao huy hiệu; bỏ qua cái đã có (khóa chính (user_id, badge_code)) nên trao lại không lỗi */
  award(userId: string, codes: string[]): Promise<void>;
}

export interface SnapshotReader { snapshot(userId: string): Promise<ProgressSnapshot> }

export interface LeaderboardReader {
  /** MỘT truy vấn: tổng xp_events.amount theo người trong khoảng ngày (tránh N+1) */
  weekly(from: DayString, to: DayString, limit: number): Promise<{ userId: string; name: string; xp: number }[]>;
}

export interface CompletedCourseReader { completedCourses(userId: string, locale: string): Promise<PublicCourse[]> }

export interface CouponPlanInput {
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

export interface RedemptionWriter {
  /** Tạo mã giảm giá riêng của người đổi; trả về id mã */
  createCoupon(c: CouponPlanInput): Promise<string>;
  recordRedemption(r: { userId: string; xpSpent: number; couponId: string }): Promise<void>;
}

export interface GamificationRepos {
  profiles: ProfileRepository;
  xp: XpEventRepository;
  redemptions: RedemptionWriter;
}

/** Unit of Work: sự kiện XP + hồ sơ (hoặc trừ XP + tạo mã) cùng commit hoặc cùng rollback */
export type GamificationUow = <T>(fn: (r: GamificationRepos) => Promise<T>) => Promise<T>;

export interface Clock { now(): Date }

// ---------- Nhắc chuỗi ngày lúc 20:00 (FR-GAM-01) ----------

/**
 * Người đang có chuỗi mà hôm nay chưa học.
 *
 * Trả email vì tác vụ này phải gửi thư; đây là cổng DUY NHẤT trong module được
 * đọc email, và nó không bao giờ đi ra tầng trình bày (bảng xếp hạng và hồ sơ
 * công khai dùng cổng khác, chỉ có tên).
 */
export interface StreakReminderReader {
  atRisk(lastActiveDay: DayString, limit: number): Promise<{
    userId: string;
    email: string;
    name: string;
    locale: string;
    streakDays: number;
  }[]>;
}

export interface GamificationMailer {
  send(m: { to: string; subject: string; html: string; text: string }): Promise<boolean>;
}

/** Ghi khóa đã gửi; false = đã gửi trước đó (chống nhắc trùng khi cron chạy hai lần) */
export interface GamificationNotificationLog {
  tryMark(key: string): Promise<boolean>;
}

export interface GamificationUrls {
  /** Trang người dùng mở ra để học tiếp */
  learn(locale: string): string;
}
