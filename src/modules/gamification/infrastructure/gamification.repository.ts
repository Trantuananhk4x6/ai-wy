import { and, desc, eq, gte, lte, ne, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { emptySnapshot } from '../domain/badges';
import type { GamLevel, XpKind } from '../domain/xp';
import type {
  BadgeRepository, CompletedCourseReader, GamificationNotificationLog, GamificationRepos,
  LeaderboardReader, ProfileRecord, ProfileRepository, RedemptionWriter, SnapshotReader,
  StreakReminderReader, XpEventRepository,
} from '../application/ports';

// Kiểu ở domain phải khớp hằng XP_KINDS / GAM_LEVELS trong schema – lệch là lỗi biên dịch.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const kindsMatch: Same<XpKind, (typeof S.XP_KINDS)[number]> = true;
const levelsMatch: Same<GamLevel, (typeof S.GAM_LEVELS)[number]> = true;
void kindsMatch; void levelsMatch;

const P = S.gamificationProfiles;

const PROFILE_COLS = {
  userId: P.userId, xp: P.xp, xpSpent: P.xpSpent, level: P.level,
  streakDays: P.streakDays, longestStreak: P.longestStreak, lastActiveDay: P.lastActiveDay,
  publicProfile: P.publicProfile, publicSlug: P.publicSlug,
};

export function makeProfileRepository(db: DbProvider): ProfileRepository {
  const read = async (userId: string): Promise<ProfileRecord | null> => {
    const [r] = await (await db()).select(PROFILE_COLS).from(P).where(eq(P.userId, userId)).limit(1);
    return r ?? null;
  };
  return {
    find: read,
    async ensure(userId) {
      const [created] = await (await db()).insert(P).values({ userId }).onConflictDoNothing().returning(PROFILE_COLS);
      return created ?? (await read(userId))!;
    },
    async applyActivity(userId, p) {
      await (await db()).update(P).set({
        xp: sql`${P.xp} + ${p.addXp}`,
        level: p.level,
        updatedAt: new Date(),
        ...(p.streak ? { streakDays: p.streak.streakDays, longestStreak: p.streak.longestStreak, lastActiveDay: p.streak.lastActiveDay } : {}),
      }).where(eq(P.userId, userId));
    },
    // Cập nhật có điều kiện: nhiều lần bấm cùng lúc chỉ một lần trừ được XP (FR-GAM-06)
    async spendXp(userId, amount) {
      const rows = await (await db()).update(P)
        .set({ xpSpent: sql`${P.xpSpent} + ${amount}`, updatedAt: new Date() })
        .where(and(eq(P.userId, userId), sql`${P.xp} - ${P.xpSpent} >= ${amount}`))
        .returning({ userId: P.userId });
      return rows.length > 0;
    },
    async setPublicProfile(userId, v) {
      await (await db()).update(P).set({ publicProfile: v.enabled, publicSlug: v.slug, updatedAt: new Date() }).where(eq(P.userId, userId));
    },
    // Chỉ lấy tên hiển thị – KHÔNG chọn cột email
    async findByPublicSlug(slug) {
      if (!slug) return null;
      const [r] = await (await db()).select({ ...PROFILE_COLS, name: S.users.name }).from(P)
        .innerJoin(S.users, eq(S.users.id, P.userId))
        .where(eq(P.publicSlug, slug)).limit(1);
      return r ?? null;
    },
    async slugTakenByOther(slug, userId) {
      const [r] = await (await db()).select({ userId: P.userId }).from(P)
        .where(and(eq(P.publicSlug, slug), ne(P.userId, userId))).limit(1);
      return !!r;
    },
  };
}

export function makeXpEventRepository(db: DbProvider): XpEventRepository {
  return {
    // Khóa duy nhất (user_id, kind, ref_id): chèn được dòng mới mới là lần đầu ghi nhận
    async insertOnce(e) {
      const rows = await (await db()).insert(S.xpEvents).values(e)
        .onConflictDoNothing({ target: [S.xpEvents.userId, S.xpEvents.kind, S.xpEvents.refId] })
        .returning({ id: S.xpEvents.id });
      return rows.length > 0;
    },
  };
}

export function makeBadgeRepository(db: DbProvider): BadgeRepository {
  return {
    async codesFor(userId) {
      const rows = await (await db()).select({ code: S.userBadges.badgeCode }).from(S.userBadges)
        .where(eq(S.userBadges.userId, userId)).orderBy(S.userBadges.awardedAt);
      return rows.map((r) => r.code);
    },
    async award(userId, codes) {
      if (!codes.length) return;
      await (await db()).insert(S.userBadges).values(codes.map((badgeCode) => ({ userId, badgeCode })))
        .onConflictDoNothing({ target: [S.userBadges.userId, S.userBadges.badgeCode] });
    },
  };
}

export function makeSnapshotReader(db: DbProvider): SnapshotReader {
  return {
    async snapshot(userId) {
      const d = await db();
      const [byKind, warn, prof] = await Promise.all([
        d.select({ kind: S.xpEvents.kind, n: sql<number>`count(*)` }).from(S.xpEvents)
          .where(eq(S.xpEvents.userId, userId)).groupBy(S.xpEvents.kind),
        // "Biết khi nào không dùng AI": số skill đã dùng mà có phần cảnh báo (FR-GAM-03)
        d.select({ n: sql<number>`count(distinct ${S.xpEvents.refId})` }).from(S.xpEvents)
          .innerJoin(S.skillTranslations, eq(S.skillTranslations.skillId, S.xpEvents.refId))
          .where(and(eq(S.xpEvents.userId, userId), eq(S.xpEvents.kind, 'SKILL_USED'), sql`trim(${S.skillTranslations.whenNotToUseAI}) <> ''`)),
        d.select({ xp: P.xp, streakDays: P.streakDays, longestStreak: P.longestStreak }).from(P).where(eq(P.userId, userId)).limit(1),
      ]);
      const n = (k: XpKind) => Number(byKind.find((r) => r.kind === k)?.n ?? 0);
      return {
        ...emptySnapshot,
        xp: prof[0]?.xp ?? 0,
        streakDays: prof[0]?.streakDays ?? 0,
        longestStreak: prof[0]?.longestStreak ?? 0,
        lessonsDone: n('LESSON_DONE'),
        coursesDone: n('COURSE_DONE'),
        practiceSubmits: n('PRACTICE_SUBMIT'),
        skillsUsed: n('SKILL_USED'),
        challengeDaysDone: n('CHALLENGE_DAY'),
        warningSectionsDone: Number(warn[0]?.n ?? 0),
      };
    },
  };
}

export function makeLeaderboardReader(db: DbProvider): LeaderboardReader {
  return {
    // MỘT truy vấn gom nhóm (mỗi truy vấn tới Turso là một lượt gọi mạng); không chọn cột email
    async weekly(from, to, limit) {
      const total = sql<number>`sum(${S.xpEvents.amount})`;
      const rows = await (await db()).select({ userId: S.xpEvents.userId, name: S.users.name, xp: total }).from(S.xpEvents)
        .innerJoin(S.users, eq(S.users.id, S.xpEvents.userId))
        .where(and(gte(S.xpEvents.day, from), lte(S.xpEvents.day, to)))
        .groupBy(S.xpEvents.userId, S.users.name)
        .orderBy(desc(total))
        .limit(limit);
      return rows.map((r) => ({ userId: r.userId, name: r.name, xp: Number(r.xp) }));
    },
  };
}

export function makeCompletedCourseReader(db: DbProvider): CompletedCourseReader {
  return {
    async completedCourses(userId, locale) {
      return (await db()).select({ title: S.courseTranslations.title, slug: S.courseTranslations.slug }).from(S.xpEvents)
        .innerJoin(S.courseTranslations, and(eq(S.courseTranslations.courseId, S.xpEvents.refId), eq(S.courseTranslations.locale, locale)))
        .where(and(eq(S.xpEvents.userId, userId), eq(S.xpEvents.kind, 'COURSE_DONE')))
        .orderBy(desc(S.xpEvents.createdAt));
    },
  };
}

export function makeRedemptionWriter(db: DbProvider): RedemptionWriter {
  return {
    async createCoupon(c) {
      const [row] = await (await db()).insert(S.coupons).values({
        code: c.code.toUpperCase(),
        percentOff: c.percentOff,
        minSubtotalVnd: c.minSubtotalVnd,
        maxUses: c.maxUses,
        onePerUser: c.onePerUser,
        assignedUserId: c.assignedUserId,
        validFrom: c.validFrom,
        validTo: c.validTo,
        isActive: true,
        note: c.note,
      }).returning({ id: S.coupons.id });
      return row.id;
    },
    async recordRedemption(r) {
      await (await db()).insert(S.xpRedemptions).values({ userId: r.userId, xpSpent: r.xpSpent, couponId: r.couponId });
    },
  };
}

/** Repository gắn với một kết nối/transaction – dùng cho Unit of Work */
/**
 * Người đang có chuỗi mà hôm nay chưa học (FR-GAM-01).
 * Một truy vấn, join sang `users` để lấy email và ngôn ngữ ưa thích.
 */
export function makeStreakReminderReader(db: DbProvider): StreakReminderReader {
  return {
    async atRisk(lastActiveDay, limit) {
      const rows = await (await db())
        .select({
          userId: S.gamificationProfiles.userId,
          streakDays: S.gamificationProfiles.streakDays,
          email: S.users.email,
          name: S.users.name,
          locale: S.users.preferredLocale,
        })
        .from(S.gamificationProfiles)
        .innerJoin(S.users, eq(S.users.id, S.gamificationProfiles.userId))
        .where(and(
          eq(S.gamificationProfiles.lastActiveDay, lastActiveDay),
          gte(S.gamificationProfiles.streakDays, 1),
        ))
        // Chuỗi dài nhắc trước: mất chuỗi 30 ngày đau hơn mất chuỗi 2 ngày
        .orderBy(desc(S.gamificationProfiles.streakDays))
        .limit(Math.min(Math.max(limit, 1), 2000));
      return rows;
    },
  };
}

/** Khóa chống gửi trùng, dùng chung bảng `sent_notifications` với email đơn hàng */
export function makeGamificationNotificationLog(db: DbProvider): GamificationNotificationLog {
  return {
    async tryMark(key) {
      const rows = await (await db()).insert(S.sentNotifications).values({ key })
        .onConflictDoNothing().returning({ key: S.sentNotifications.key });
      return rows.length > 0;
    },
  };
}

export const gamificationRepos = (db: DbProvider): GamificationRepos => ({
  profiles: makeProfileRepository(db),
  xp: makeXpEventRepository(db),
  redemptions: makeRedemptionWriter(db),
});
