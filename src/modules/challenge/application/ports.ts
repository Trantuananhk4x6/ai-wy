import type { DayString } from '@/modules/gamification/domain/day';
import type { EnrollmentStatus, SubmissionKind, SubmissionStatus } from '../domain/types';

export interface ChallengeRecord {
  id: string;
  slug: string;
  /** Tiền cọc – số nguyên VND */
  depositVnd: number;
  days: number;
  deferralsAllowed: number;
  /** P2: chỉ bật sau khi pháp lý xác nhận (mặc định false) */
  isActive: boolean;
}

export interface CohortRecord {
  id: string;
  challengeId: string;
  startDate: DayString;
  endDate: DayString;
  rulesVersion: string;
  isActive: boolean;
}

export interface CohortContext { cohort: CohortRecord; challenge: ChallengeRecord }

export interface ChallengeDayRecord { id: string; cohortId: string; dayIndex: number; lessonId: string | null; opensAt: Date; dueAt: Date }

export interface EnrollmentRecord {
  id: string;
  cohortId: string;
  userId: string;
  orderId: string | null;
  depositVnd: number;
  agreedRulesAt: Date;
  agreedRulesVersion: string;
  status: EnrollmentStatus;
  completedDays: number;
  deferralsUsed: number;
  refundListedAt: Date | null;
}

export interface SubmissionRecord {
  id: string;
  enrollmentId: string;
  dayIndex: number;
  kind: SubmissionKind;
  content: string;
  status: SubmissionStatus;
  deferred: boolean;
  deferReason: string | null;
  submittedAt: Date;
}

/** Dòng cho kế toán – chỉ dùng ở đường quản trị/tác vụ định kỳ, KHÔNG phải dữ liệu công khai */
export interface RefundCandidateRow {
  enrollmentId: string;
  userId: string;
  name: string;
  email: string;
  depositVnd: number;
  validDays: number;
  refundListedAt: Date | null;
}

export interface NewEnrollment {
  cohortId: string;
  userId: string;
  orderId: string | null;
  depositVnd: number;
  agreedRulesAt: Date;
  agreedRulesVersion: string;
}

export interface NewSubmission {
  enrollmentId: string;
  dayIndex: number;
  kind: SubmissionKind;
  content: string;
  status: SubmissionStatus;
  submittedAt: Date;
}

export interface ChallengeReadRepository {
  cohortContext(cohortId: string): Promise<CohortContext | null>;
  cohortBySlug(slug: string, startDate?: DayString): Promise<CohortContext | null>;
  day(cohortId: string, dayIndex: number): Promise<ChallengeDayRecord | null>;
  days(cohortId: string): Promise<ChallengeDayRecord[]>;
  enrollment(cohortId: string, userId: string): Promise<EnrollmentRecord | null>;
  submissions(enrollmentId: string): Promise<SubmissionRecord[]>;
  /** Số ngày nộp hợp lệ của từng người trong đợt – KHÔNG kèm danh tính (tiến độ công khai) */
  validDaysPerPerson(cohortId: string): Promise<number[]>;
  /** Một truy vấn gom nhóm: ứng viên hoàn cọc + số ngày hợp lệ */
  refundCandidates(cohortId: string): Promise<RefundCandidateRow[]>;
}

export interface EnrollmentWriteRepository {
  /** Chèn theo khóa duy nhất (cohort_id, user_id); null = đã tham gia đợt này */
  insertOnce(e: NewEnrollment): Promise<EnrollmentRecord | null>;
  bumpCompletedDays(enrollmentId: string, delta: number): Promise<void>;
  /** Cập nhật có điều kiện deferrals_used < allowed; false = hết lượt xin lùi */
  useDeferral(enrollmentId: string, allowed: number): Promise<boolean>;
  setStatus(enrollmentId: string, status: EnrollmentStatus): Promise<void>;
  /** Ngày 22: đánh dấu đã xuất danh sách cho kế toán (hệ thống KHÔNG chuyển tiền) */
  markRefundListed(enrollmentIds: string[], at: Date): Promise<void>;
}

export interface SubmissionWriteRepository {
  findDay(enrollmentId: string, dayIndex: number): Promise<SubmissionRecord | null>;
  /** Chèn theo khóa duy nhất (enrollment_id, day_index); null = đã có bài ngày đó */
  insertOnce(s: NewSubmission): Promise<SubmissionRecord | null>;
  /** Ghi nội dung thật lên dòng đã tạo lúc xin lùi */
  fill(id: string, p: { kind: SubmissionKind; content: string; status: SubmissionStatus; submittedAt: Date }): Promise<void>;
  /** Đánh dấu một ngày là đã xin lùi (chưa có nội dung) */
  markDeferred(enrollmentId: string, dayIndex: number, reason: string, at: Date): Promise<void>;
}

export interface ChallengeRepos {
  reads: ChallengeReadRepository;
  enrollments: EnrollmentWriteRepository;
  submissions: SubmissionWriteRepository;
}

/** Unit of Work: bài nộp + số ngày hoàn thành (hoặc lượt xin lùi + đánh dấu ngày) cùng commit */
export type ChallengeUow = <T>(fn: (r: ChallengeRepos) => Promise<T>) => Promise<T>;

export interface Clock { now(): Date }

/** Trò chơi hóa: cộng XP cho ngày thử thách đã nộp hợp lệ (gọi SAU khi transaction commit) */
export interface GamificationPort {
  recordActivity(i: { userId: string; kind: 'CHALLENGE_DAY'; refId: string; at?: Date }): Promise<unknown>;
}
