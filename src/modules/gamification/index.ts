// Composition root của module gamification: nối service với repository thật. Tầng trình bày chỉ import từ đây.
import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { makeGamificationService } from './application/gamification.service';
import type { GamificationUow } from './application/ports';
import { resendMailer } from '@/shared/infrastructure/mailer';
import { localizedPath } from '@/shared/lib/seo';
import {
  gamificationRepos, makeBadgeRepository, makeCompletedCourseReader, makeGamificationNotificationLog,
  makeLeaderboardReader, makeProfileRepository, makeSnapshotReader, makeStreakReminderReader,
} from './infrastructure/gamification.repository';

/**
 * Unit of Work: xp_events + gamification_profiles (hoặc trừ XP + coupons + xp_redemptions)
 * cùng commit hoặc cùng rollback – xem mẫu ở payments/index.ts.
 */
const gamificationUow: GamificationUow = (fn) => transaction((tx) => fn(gamificationRepos(() => Promise.resolve(tx))));

export const gamificationService = makeGamificationService({
  uow: gamificationUow,
  profiles: makeProfileRepository(getDb),
  badges: makeBadgeRepository(getDb),
  snapshots: makeSnapshotReader(getDb),
  leaderboard: makeLeaderboardReader(getDb),
  courses: makeCompletedCourseReader(getDb),
  clock: { now: () => new Date() },
  // Nhắc chuỗi ngày (FR-GAM-01): gửi mail nằm ngoài mọi transaction
  streaks: makeStreakReminderReader(getDb),
  mailer: resendMailer,
  log: makeGamificationNotificationLog(getDb),
  urls: { learn: (locale) => localizedPath(locale === 'en' ? 'en' : 'vi', '/achievements') },
});

/** Tác vụ định kỳ: nhắc lúc 20:00 giờ Việt Nam cho người sắp mất chuỗi */
export const gamificationJobs = {
  remindStreaks: () => gamificationService.remindStreaks(),
};

export { BADGES, BADGE_CODES, findBadge } from './domain/badges';
export { XP_FOR, LEVEL_THRESHOLDS } from './domain/xp';
export { REDEEM_PERCENT_OFF, XP_PER_REDEMPTION } from './domain/redemption';
export type { ProgressSnapshot, BadgeDef } from './domain/badges';
export type { PublicProfileView } from './domain/public-profile';
export type { GamLevel, XpKind } from './domain/xp';
export type { RecordActivityInput, RecordActivityResult } from './application/gamification.service';
