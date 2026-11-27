// Composition root của module challenge (Thử thách 21 ngày – SRS mục 3.12).
// P2: `challenges.is_active` mặc định false, service từ chối mọi lối vào tới khi pháp lý xác nhận.
// Chưa có trang công khai; chỉ đường quản trị / tác vụ định kỳ gọi tới đây.
import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { gamificationService } from '@/modules/gamification';
import { makeChallengeService } from './application/challenge.service';
import type { ChallengeUow } from './application/ports';
import { challengeRepos, makeChallengeReadRepository } from './infrastructure/challenge.repository';

/** Unit of Work: bài nộp + số ngày hoàn thành (hoặc lượt xin lùi + đánh dấu ngày) cùng commit */
const challengeUow: ChallengeUow = (fn) => transaction((tx) => fn(challengeRepos(() => Promise.resolve(tx))));

export const challengeService = makeChallengeService({
  reads: makeChallengeReadRepository(getDb),
  uow: challengeUow,
  clock: { now: () => new Date() },
  gamification: gamificationService,
});

/**
 * Tác vụ định kỳ: ngày 22 xuất danh sách người đủ điều kiện hoàn cọc cho kế toán.
 * HỆ THỐNG KHÔNG TỰ CHUYỂN TIỀN – chỉ xuất danh sách và đặt `refund_listed_at`.
 */
export const challengeJobs = {
  exportRefundEligible: (cohortId: string) => challengeService.exportRefundEligible(cohortId),
};

export { refundEligibility, completionRate } from './domain/refund';
export { autoGrade, countsAsValid } from './domain/submission';
export { cohortProgress, dayIndexOn, dueAtFor, refundExportDay } from './domain/cohort';
export type { EnrollmentStatus, SubmissionKind, SubmissionStatus } from './domain/types';
export type { CohortProgress } from './domain/cohort';
export type { RefundEligibility } from './domain/refund';
export type { EnrollInput, SubmitDayInput, DeferInput } from './application/challenge.service';
