import { DomainError } from '@/shared/lib/errors';
import { newlyEarnedBadges } from '../domain/badges';
import { addDays, vnDay, weekRange } from '../domain/day';
import { isAtRiskOfLosingStreak, streakReminderEmail, streakReminderKey } from '../domain/streak-reminder';
import { rankLeaderboard } from '../domain/leaderboard';
import { isValidPublicSlug, normalizePublicSlug, publicProfileView, type PublicProfileView } from '../domain/public-profile';
import { canRedeem, newRedemptionCode, redeemableCount, redemptionCouponPlan } from '../domain/redemption';
import { nextStreak } from '../domain/streak';
import { XP_FOR, availableXp, levelForXp, nextLevel, type GamLevel, type XpKind } from '../domain/xp';
import type {
  BadgeRepository, Clock, CompletedCourseReader, GamificationMailer, GamificationNotificationLog,
  GamificationUow, GamificationUrls, LeaderboardReader, ProfileRepository, SnapshotReader,
  StreakReminderReader,
} from './ports';

export interface RecordActivityInput {
  userId: string;
  kind: XpKind;
  /** Khóa chống trùng: id bài học / id khóa / id bài nộp. (userId, kind, refId) chỉ cộng XP một lần */
  refId: string;
  at?: Date;
}

export interface RecordActivityResult {
  awardedXp: number;
  /** true = đã cộng XP cho việc này từ trước (học lại), không cộng thêm */
  duplicate: boolean;
  xp: number;
  level: GamLevel;
  streakDays: number;
  longestStreak: number;
  newBadges: string[];
}

export function makeGamificationService(d: {
  uow: GamificationUow;
  profiles: ProfileRepository;
  badges: BadgeRepository;
  snapshots: SnapshotReader;
  leaderboard: LeaderboardReader;
  courses: CompletedCourseReader;
  clock: Clock;
  rand?: () => number;
  // Nhắc chuỗi ngày – tùy chọn, chưa nối thì tác vụ nhắc chỉ báo 0
  streaks?: StreakReminderReader;
  mailer?: GamificationMailer;
  log?: GamificationNotificationLog;
  urls?: GamificationUrls;
}) {
  const ZERO = { xp: 0, xpSpent: 0, level: 'NEWCOMER' as GamLevel, streakDays: 0, longestStreak: 0, lastActiveDay: null, publicProfile: false, publicSlug: null };

  /** Ảnh chụp tiến độ → trao các huy hiệu mới (idempotent, chạy sau khi transaction XP đã commit) */
  async function syncBadges(userId: string): Promise<string[]> {
    const [snap, owned] = await Promise.all([d.snapshots.snapshot(userId), d.badges.codesFor(userId)]);
    const fresh = newlyEarnedBadges(snap, owned);
    if (fresh.length) await d.badges.award(userId, fresh);
    return fresh;
  }

  return {
    /**
     * Điểm vào duy nhất để các module khác kích hoạt trò chơi hóa (learning.markDone, challenge, playground…).
     * Chống cộng trùng bằng khóa duy nhất (userId, kind, refId): chỉ khi chèn được dòng xp_events mới
     * thì mới cộng vào gamification_profiles.xp – cả hai việc trong CÙNG một transaction.
     */
    async recordActivity(input: RecordActivityInput): Promise<RecordActivityResult> {
      const at = input.at ?? d.clock.now();
      const day = vnDay(at);
      const amount = XP_FOR[input.kind];
      if (!input.refId) throw new DomainError('THIEU_REF_ID');

      const applied = await d.uow(async (r) => {
        const first = await r.xp.insertOnce({ userId: input.userId, kind: input.kind, amount, refId: input.refId, day });
        if (!first) return null; // đã cộng XP cho việc này → không cộng lần hai
        const p = await r.profiles.ensure(input.userId);
        const st = nextStreak(p, day);
        const xp = p.xp + amount;
        const level = levelForXp(xp);
        await r.profiles.applyActivity(input.userId, {
          addXp: amount,
          level,
          streak: st.changed ? { streakDays: st.streakDays, longestStreak: st.longestStreak, lastActiveDay: day } : null,
        });
        return { xp, level, streakDays: st.streakDays, longestStreak: st.longestStreak };
      });

      if (!applied) {
        const p = (await d.profiles.find(input.userId)) ?? { userId: input.userId, ...ZERO };
        return { awardedXp: 0, duplicate: true, xp: p.xp, level: p.level, streakDays: p.streakDays, longestStreak: p.longestStreak, newBadges: [] };
      }
      return { awardedXp: amount, duplicate: false, ...applied, newBadges: await syncBadges(input.userId) };
    },

    /** Trao lại huy hiệu theo tiến độ hiện tại (dùng khi thêm huy hiệu mới hoặc chạy tác vụ định kỳ) */
    syncBadges,

    /** Hồ sơ trò chơi hóa của chính mình (trang /account) – không ghi gì khi chỉ đọc */
    async myProfile(userId: string) {
      const [p, badges] = await Promise.all([d.profiles.find(userId), d.badges.codesFor(userId)]);
      const prof = p ?? { userId, ...ZERO };
      return {
        xp: prof.xp,
        xpSpent: prof.xpSpent,
        availableXp: availableXp(prof),
        level: prof.level,
        ...nextLevel(prof.xp),
        streakDays: prof.streakDays,
        longestStreak: prof.longestStreak,
        lastActiveDay: prof.lastActiveDay,
        badges,
        publicProfile: prof.publicProfile,
        publicSlug: prof.publicSlug,
        canRedeem: canRedeem(prof),
        redeemableCount: redeemableCount(prof),
      };
    },

    /** FR-GAM-04: người dùng tự bật/tắt hồ sơ công khai và chọn slug */
    async setPublicProfile(userId: string, input: { enabled: boolean; slug?: string | null }) {
      const current = await d.profiles.ensure(userId);
      let slug = current.publicSlug;
      if (input.slug !== undefined && input.slug !== null) {
        slug = normalizePublicSlug(input.slug);
        if (!isValidPublicSlug(slug)) throw new DomainError('SLUG_KHONG_HOP_LE');
        if (await d.profiles.slugTakenByOther(slug, userId)) throw new DomainError('SLUG_DA_DUOC_DUNG');
      }
      if (input.enabled && !slug) throw new DomainError('THIEU_SLUG');
      await d.profiles.setPublicProfile(userId, { enabled: input.enabled, slug });
      return { enabled: input.enabled, slug };
    },

    /** FR-GAM-04: hồ sơ công khai /u/<slug>. Hồ sơ đang tắt → không trả bất kỳ dữ liệu nào. */
    async publicProfile(slug: string, locale: string): Promise<PublicProfileView | null> {
      const p = await d.profiles.findByPublicSlug(normalizePublicSlug(slug));
      if (!p || !p.publicProfile) return null; // không đọc thêm gì, không lộ gì
      const [badges, courses] = await Promise.all([d.badges.codesFor(p.userId), d.courses.completedCourses(p.userId, locale)]);
      return publicProfileView({
        name: p.name,
        publicProfile: p.publicProfile,
        publicSlug: p.publicSlug,
        level: p.level,
        xp: p.xp,
        streakDays: p.streakDays,
        longestStreak: p.longestStreak,
        badges,
        courses,
      });
    },

    /** FR-GAM-05: bảng xếp hạng tuần hiện tại – CHỈ tên hiển thị, không bao giờ có email */
    async weeklyLeaderboard(opts: { limit?: number; viewerId?: string | null; at?: Date } = {}) {
      const { from, to } = weekRange(vnDay(opts.at ?? d.clock.now()));
      const rows = await d.leaderboard.weekly(from, to, Math.min(Math.max(opts.limit ?? 20, 1), 100));
      return { from, to, rows: rankLeaderboard(rows.map((r) => ({ name: r.name, xp: r.xp, isYou: !!opts.viewerId && r.userId === opts.viewerId }))) };
    },

    /**
     * FR-GAM-06: đổi 1.000 XP lấy mã giảm 20% một skill pack.
     * Trừ XP bằng cập nhật có điều kiện (xp − xp_spent >= 1.000) nên bấm nhiều lần cùng lúc
     * cũng không đổi được 2 mã; tạo coupon + ghi xp_redemptions trong cùng transaction.
     */
    /**
     * FR-GAM-01: nhắc nhẹ lúc 20:00 cho người đang có chuỗi mà hôm nay chưa học.
     *
     * Ba lớp chống nhắc sai:
     * - Reader chỉ lấy người có `last_active_day` = hôm qua.
     * - `isAtRiskOfLosingStreak` kiểm lại bằng quy tắc thuần (reader đổi vẫn an toàn).
     * - `sent_notifications` khóa theo (người, ngày) nên cron chạy hai lần không gửi trùng.
     *
     * Gửi mail lỗi chỉ bỏ qua người đó, không chặn những người còn lại.
     */
    async remindStreaks(now = d.clock.now()) {
      if (!d.streaks || !d.mailer || !d.log || !d.urls) return { candidates: 0, sent: 0, skipped: 0 };

      const today = vnDay(now);
      const yesterday = addDays(today, -1);
      const rows = await d.streaks.atRisk(yesterday, 500);

      let sent = 0;
      let skipped = 0;
      for (const r of rows) {
        if (!isAtRiskOfLosingStreak({ streakDays: r.streakDays, lastActiveDay: yesterday }, today)) { skipped++; continue; }
        if (!(await d.log.tryMark(streakReminderKey(r.userId, today)))) { skipped++; continue; }
        const mail = streakReminderEmail({
          name: r.name, locale: r.locale, streakDays: r.streakDays, learnUrl: d.urls.learn(r.locale),
        });
        const ok = await d.mailer.send({ to: r.email, ...mail }).catch(() => false);
        if (ok) sent++; else skipped++;
      }
      return { candidates: rows.length, sent, skipped };
    },

    async redeemXpForCoupon(userId: string) {
      const plan = redemptionCouponPlan(userId, d.clock.now(), newRedemptionCode(d.rand));
      return d.uow(async (r) => {
        const paid = await r.profiles.spendXp(userId, plan.xpSpent);
        if (!paid) throw new DomainError('XP_KHONG_DU');
        const couponId = await r.redemptions.createCoupon(plan);
        await r.redemptions.recordRedemption({ userId, xpSpent: plan.xpSpent, couponId });
        return { code: plan.code, percentOff: plan.percentOff, validTo: plan.validTo, xpSpent: plan.xpSpent };
      });
    },
  };
}

export type GamificationService = ReturnType<typeof makeGamificationService>;
