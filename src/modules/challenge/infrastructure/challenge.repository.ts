import { and, asc, eq, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { EnrollmentStatus, SubmissionKind, SubmissionStatus } from '../domain/types';
import type {
  ChallengeReadRepository, ChallengeRepos, EnrollmentRecord,
  EnrollmentWriteRepository, SubmissionWriteRepository,
} from '../application/ports';

// Kiểu ở domain phải khớp hằng CHALLENGE_* trong schema – lệch là lỗi biên dịch.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const statusMatch: Same<EnrollmentStatus, (typeof S.CHALLENGE_ENROLLMENT_STATUSES)[number]> = true;
const kindMatch: Same<SubmissionKind, (typeof S.CHALLENGE_SUBMISSION_KINDS)[number]> = true;
const subStatusMatch: Same<SubmissionStatus, (typeof S.CHALLENGE_SUBMISSION_STATUSES)[number]> = true;
void statusMatch; void kindMatch; void subStatusMatch;

const E = S.challengeEnrollments;
const B = S.challengeSubmissions;
const C = S.challengeCohorts;
const H = S.challenges;
const D = S.challengeDays;

const CHALLENGE_COLS = { id: H.id, slug: H.slug, depositVnd: H.depositVnd, days: H.days, deferralsAllowed: H.deferralsAllowed, isActive: H.isActive };
const COHORT_COLS = { id: C.id, challengeId: C.challengeId, startDate: C.startDate, endDate: C.endDate, rulesVersion: C.rulesVersion, isActive: C.isActive };
const DAY_COLS = { id: D.id, cohortId: D.cohortId, dayIndex: D.dayIndex, lessonId: D.lessonId, opensAt: D.opensAt, dueAt: D.dueAt };
const ENROLLMENT_COLS = {
  id: E.id, cohortId: E.cohortId, userId: E.userId, orderId: E.orderId, depositVnd: E.depositVnd,
  agreedRulesAt: E.agreedRulesAt, agreedRulesVersion: E.agreedRulesVersion, status: E.status,
  completedDays: E.completedDays, deferralsUsed: E.deferralsUsed, refundListedAt: E.refundListedAt,
};
const SUBMISSION_COLS = {
  id: B.id, enrollmentId: B.enrollmentId, dayIndex: B.dayIndex, kind: B.kind, content: B.content,
  status: B.status, deferred: B.deferred, deferReason: B.deferReason, submittedAt: B.submittedAt,
};

export function makeChallengeReadRepository(db: DbProvider): ChallengeReadRepository {
  return {
    async cohortContext(cohortId) {
      const [r] = await (await db()).select({ cohort: COHORT_COLS, challenge: CHALLENGE_COLS }).from(C)
        .innerJoin(H, eq(H.id, C.challengeId)).where(eq(C.id, cohortId)).limit(1);
      return r ?? null;
    },
    async cohortBySlug(slug, startDate) {
      const [r] = await (await db()).select({ cohort: COHORT_COLS, challenge: CHALLENGE_COLS }).from(C)
        .innerJoin(H, eq(H.id, C.challengeId))
        .where(and(eq(H.slug, slug), startDate ? eq(C.startDate, startDate) : undefined))
        .orderBy(asc(C.startDate)).limit(1);
      return r ?? null;
    },
    async day(cohortId, dayIndex) {
      const [r] = await (await db()).select(DAY_COLS).from(D).where(and(eq(D.cohortId, cohortId), eq(D.dayIndex, dayIndex))).limit(1);
      return r ?? null;
    },
    async days(cohortId) {
      return (await db()).select(DAY_COLS).from(D).where(eq(D.cohortId, cohortId)).orderBy(asc(D.dayIndex));
    },
    async enrollment(cohortId, userId) {
      const [r] = await (await db()).select(ENROLLMENT_COLS).from(E).where(and(eq(E.cohortId, cohortId), eq(E.userId, userId))).limit(1);
      return r ?? null;
    },
    async submissions(enrollmentId) {
      return (await db()).select(SUBMISSION_COLS).from(B).where(eq(B.enrollmentId, enrollmentId)).orderBy(asc(B.dayIndex));
    },
    // MỘT truy vấn gom nhóm, KHÔNG lấy id/tên/email → dùng được cho tiến độ công khai
    async validDaysPerPerson(cohortId) {
      const rows = await (await db()).select({ n: sql<number>`count(${B.id})` }).from(E)
        .leftJoin(B, and(eq(B.enrollmentId, E.id), eq(B.status, 'ACCEPTED')))
        .where(and(eq(E.cohortId, cohortId), ne(E.status, 'WITHDRAWN')))
        .groupBy(E.id);
      return rows.map((r) => Number(r.n ?? 0));
    },
    // MỘT truy vấn: dành cho kế toán (đường quản trị / tác vụ định kỳ), không phải dữ liệu công khai
    async refundCandidates(cohortId) {
      const rows = await (await db()).select({
        enrollmentId: E.id, userId: E.userId, name: S.users.name, email: S.users.email,
        depositVnd: E.depositVnd, refundListedAt: E.refundListedAt, n: sql<number>`count(${B.id})`,
      }).from(E)
        .innerJoin(S.users, eq(S.users.id, E.userId))
        .leftJoin(B, and(eq(B.enrollmentId, E.id), eq(B.status, 'ACCEPTED')))
        .where(and(eq(E.cohortId, cohortId), ne(E.status, 'WITHDRAWN')))
        .groupBy(E.id, S.users.name, S.users.email);
      return rows.map(({ n, ...r }) => ({ ...r, validDays: Number(n ?? 0) }));
    },
  };
}

export function makeEnrollmentRepository(db: DbProvider): EnrollmentWriteRepository {
  return {
    // Khóa duy nhất (cohort_id, user_id): null = đã tham gia đợt này
    async insertOnce(e) {
      const [row] = await (await db()).insert(E).values(e)
        .onConflictDoNothing({ target: [E.cohortId, E.userId] })
        .returning(ENROLLMENT_COLS);
      return (row as EnrollmentRecord | undefined) ?? null;
    },
    async bumpCompletedDays(enrollmentId, delta) {
      await (await db()).update(E).set({ completedDays: sql`${E.completedDays} + ${delta}` }).where(eq(E.id, enrollmentId));
    },
    // Cập nhật có điều kiện: không vượt hạn mức xin lùi dù bấm nhiều lần cùng lúc
    async useDeferral(enrollmentId, allowed) {
      const rows = await (await db()).update(E).set({ deferralsUsed: sql`${E.deferralsUsed} + 1` })
        .where(and(eq(E.id, enrollmentId), lt(E.deferralsUsed, allowed)))
        .returning({ id: E.id });
      return rows.length > 0;
    },
    async setStatus(enrollmentId, status) {
      await (await db()).update(E).set({ status }).where(eq(E.id, enrollmentId));
    },
    // Chỉ đánh dấu lần đầu (refund_listed_at còn trống) → chạy lại không ghi đè
    async markRefundListed(enrollmentIds, at) {
      if (!enrollmentIds.length) return;
      await (await db()).update(E).set({ refundListedAt: at }).where(and(inArray(E.id, enrollmentIds), isNull(E.refundListedAt)));
    },
  };
}

export function makeSubmissionRepository(db: DbProvider): SubmissionWriteRepository {
  return {
    async findDay(enrollmentId, dayIndex) {
      const [r] = await (await db()).select(SUBMISSION_COLS).from(B).where(and(eq(B.enrollmentId, enrollmentId), eq(B.dayIndex, dayIndex))).limit(1);
      return r ?? null;
    },
    // Khóa duy nhất (enrollment_id, day_index): null = đã có bài của ngày đó
    async insertOnce(s) {
      const [row] = await (await db()).insert(B).values(s)
        .onConflictDoNothing({ target: [B.enrollmentId, B.dayIndex] })
        .returning(SUBMISSION_COLS);
      return row ?? null;
    },
    async fill(id, p) {
      await (await db()).update(B).set({ kind: p.kind, content: p.content, status: p.status, submittedAt: p.submittedAt }).where(eq(B.id, id));
    },
    // Dòng đánh dấu xin lùi: chưa có nội dung thật (content rỗng), trạng thái PENDING
    async markDeferred(enrollmentId, dayIndex, reason, at) {
      await (await db()).insert(B)
        .values({ enrollmentId, dayIndex, kind: 'TEXT', content: '', status: 'PENDING', deferred: true, deferReason: reason, submittedAt: at })
        .onConflictDoUpdate({ target: [B.enrollmentId, B.dayIndex], set: { deferred: true, deferReason: reason } });
    },
  };
}

/** Repository gắn với một kết nối/transaction – dùng cho Unit of Work */
export const challengeRepos = (db: DbProvider): ChallengeRepos => ({
  reads: makeChallengeReadRepository(db),
  enrollments: makeEnrollmentRepository(db),
  submissions: makeSubmissionRepository(db),
});
