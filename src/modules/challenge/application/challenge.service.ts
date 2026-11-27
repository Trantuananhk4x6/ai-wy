import { vnDay } from '@/modules/gamification/domain/day';
import { DomainError } from '@/shared/lib/errors';
import { cohortProgress, dayIndexOn, isRefundExportDue } from '../domain/cohort';
import { checkRulesAgreement, deferralsLeft, isValidDeferReason } from '../domain/enrollment';
import { refundAmountVnd, refundEligibility } from '../domain/refund';
import { autoGrade, countsAsValid, isDeferralPlaceholder } from '../domain/submission';
import type { SubmissionKind } from '../domain/types';
import type {
  ChallengeReadRepository, ChallengeUow, Clock, CohortContext, GamificationPort,
} from './ports';

export interface EnrollInput {
  userId: string;
  cohortId: string;
  /** Phải tích đồng ý quy chế TRƯỚC khi trả cọc (SRS mục 3.12) */
  agreedRules: boolean;
  /** Phiên bản quy chế người học vừa đọc */
  rulesVersion: string;
  orderId?: string | null;
}

export interface SubmitDayInput {
  userId: string;
  cohortId: string;
  dayIndex: number;
  kind: SubmissionKind;
  content: string;
}

export interface DeferInput {
  userId: string;
  cohortId: string;
  dayIndex: number;
  reason: string;
}

export function makeChallengeService(d: {
  reads: ChallengeReadRepository;
  uow: ChallengeUow;
  clock: Clock;
  /** Không bắt buộc: thiếu thì thử thách vẫn chạy, chỉ không cộng XP */
  gamification?: GamificationPort;
}) {
  /**
   * P2 – SRS ghi rõ thử thách "chỉ bật sau khi pháp lý xác nhận".
   * `challenges.is_active` mặc định false nên mọi lối vào đều bị từ chối tới khi được bật.
   */
  async function openContext(cohortId: string): Promise<CohortContext> {
    const ctx = await d.reads.cohortContext(cohortId);
    if (!ctx) throw new DomainError('KHONG_TIM_THAY_DOT');
    if (!ctx.challenge.isActive) throw new DomainError('THU_THACH_CHUA_MO');
    if (!ctx.cohort.isActive) throw new DomainError('DOT_CHUA_MO');
    return ctx;
  }

  async function myEnrollmentOrFail(cohortId: string, userId: string) {
    const e = await d.reads.enrollment(cohortId, userId);
    if (!e) throw new DomainError('CHUA_THAM_GIA');
    if (e.status === 'WITHDRAWN') throw new DomainError('DA_RUT_KHOI_THU_THACH');
    return e;
  }

  return {
    /** Thông tin đợt (đã kiểm tra thử thách được bật) – dùng cho trang quản trị */
    cohort: openContext,

    /**
     * Tham gia một đợt. Chưa tích đồng ý quy chế → DomainError (nên cũng chưa được trả cọc).
     * Khóa duy nhất (cohort_id, user_id) đảm bảo không vào 2 lần dù bấm nhiều lần.
     */
    async enroll(input: EnrollInput) {
      const ctx = await openContext(input.cohortId);
      const agree = checkRulesAgreement({
        agreedRules: input.agreedRules,
        rulesVersion: input.rulesVersion,
        cohortRulesVersion: ctx.cohort.rulesVersion,
      });
      if (!agree.ok) throw new DomainError(agree.code);

      const now = d.clock.now();
      const created = await d.uow((r) => r.enrollments.insertOnce({
        cohortId: input.cohortId,
        userId: input.userId,
        orderId: input.orderId ?? null,
        depositVnd: ctx.challenge.depositVnd,
        agreedRulesAt: now,
        agreedRulesVersion: agree.rulesVersion,
      }));
      if (!created) throw new DomainError('DA_THAM_GIA');
      return { enrollmentId: created.id, depositVnd: created.depositVnd, days: ctx.challenge.days, rulesVersion: created.agreedRulesVersion };
    },

    /**
     * Nộp bài của một ngày. Hạn 23:59 giờ Việt Nam (challenge_days.due_at); nộp sau hạn → LATE.
     * Khóa duy nhất (enrollment_id, day_index) chặn nộp 2 lần cho cùng một ngày.
     */
    async submitDay(input: SubmitDayInput) {
      await openContext(input.cohortId);
      const [enr, day] = await Promise.all([
        myEnrollmentOrFail(input.cohortId, input.userId),
        d.reads.day(input.cohortId, input.dayIndex),
      ]);
      if (!day) throw new DomainError('KHONG_CO_NGAY_NAY');
      const now = d.clock.now();
      if (now < day.opensAt) throw new DomainError('NGAY_CHUA_MO');

      const result = await d.uow(async (r) => {
        const existing = await r.submissions.findDay(enr.id, input.dayIndex);
        if (existing && !isDeferralPlaceholder(existing)) throw new DomainError('DA_NOP_NGAY_NAY');
        const graded = autoGrade({ kind: input.kind, content: input.content, submittedAt: now, dueAt: day.dueAt, deferred: existing?.deferred ?? false });
        if (!graded.ok) throw new DomainError(graded.code);

        if (existing) {
          await r.submissions.fill(existing.id, { kind: input.kind, content: input.content.trim(), status: graded.status, submittedAt: now });
        } else {
          const row = await r.submissions.insertOnce({
            enrollmentId: enr.id, dayIndex: input.dayIndex, kind: input.kind,
            content: input.content.trim(), status: graded.status, submittedAt: now,
          });
          if (!row) throw new DomainError('DA_NOP_NGAY_NAY'); // hai lần bấm cùng lúc
        }
        if (countsAsValid(graded.status)) await r.enrollments.bumpCompletedDays(enr.id, 1);
        return { dayIndex: input.dayIndex, status: graded.status, counted: countsAsValid(graded.status) };
      });

      // Gọi ra ngoài (XP) sau khi transaction đã commit; lỗi ở đây không làm mất bài nộp
      if (result.counted && d.gamification) {
        await d.gamification.recordActivity({ userId: input.userId, kind: 'CHALLENGE_DAY', refId: `${enr.id}:${input.dayIndex}`, at: now })
          .catch(() => undefined);
      }
      return result;
    },

    /**
     * Xin lùi một ngày: tối đa `challenges.deferrals_allowed` lần (mặc định 1), bắt buộc có lý do.
     * Đếm bằng cập nhật có điều kiện trên `deferrals_used` nên không vượt hạn mức khi bấm nhiều lần.
     */
    async requestDeferral(input: DeferInput) {
      const ctx = await openContext(input.cohortId);
      if (!isValidDeferReason(input.reason)) throw new DomainError('THIEU_LY_DO');
      const [enr, day] = await Promise.all([
        myEnrollmentOrFail(input.cohortId, input.userId),
        d.reads.day(input.cohortId, input.dayIndex),
      ]);
      if (!day) throw new DomainError('KHONG_CO_NGAY_NAY');
      const now = d.clock.now();

      return d.uow(async (r) => {
        const existing = await r.submissions.findDay(enr.id, input.dayIndex);
        if (existing && !isDeferralPlaceholder(existing)) throw new DomainError('DA_NOP_NGAY_NAY');
        if (existing?.deferred) throw new DomainError('DA_XIN_LUI_NGAY_NAY');
        const ok = await r.enrollments.useDeferral(enr.id, ctx.challenge.deferralsAllowed);
        if (!ok) throw new DomainError('HET_LUOT_XIN_LUI');
        await r.submissions.markDeferred(enr.id, input.dayIndex, input.reason.trim(), now);
        return { dayIndex: input.dayIndex, deferralsLeft: deferralsLeft({ deferralsUsed: enr.deferralsUsed + 1 }, ctx.challenge) };
      });
    },

    /** Tiến độ của chính mình trong đợt */
    async myProgress(userId: string, cohortId: string) {
      const ctx = await openContext(cohortId);
      const enr = await d.reads.enrollment(cohortId, userId);
      if (!enr) return null;
      const subs = await d.reads.submissions(enr.id);
      const validDays = subs.filter((s) => countsAsValid(s.status)).length;
      const eligibility = refundEligibility({ validDays, totalDays: ctx.challenge.days });
      return {
        enrollmentId: enr.id,
        status: enr.status,
        todayIndex: dayIndexOn(ctx.cohort.startDate, vnDay(d.clock.now())),
        days: ctx.challenge.days,
        depositVnd: enr.depositVnd,
        deferralsLeft: deferralsLeft(enr, ctx.challenge),
        refundListedAt: enr.refundListedAt,
        eligibility,
        submissions: subs.map((s) => ({ dayIndex: s.dayIndex, status: s.status, kind: s.kind, deferred: s.deferred, submittedAt: s.submittedAt })),
      };
    },

    /** Tiến độ CÔNG KHAI của đợt: chỉ tỷ lệ hoàn thành, không lộ danh tính cá nhân */
    async cohortProgress(cohortId: string) {
      const ctx = await openContext(cohortId);
      const perPerson = await d.reads.validDaysPerPerson(cohortId);
      return { cohortId, startDate: ctx.cohort.startDate, endDate: ctx.cohort.endDate, ...cohortProgress(perPerson, ctx.challenge.days) };
    },

    /**
     * Ngày 22: xuất danh sách người đủ điều kiện hoàn cọc cho kế toán và đặt `refund_listed_at`.
     * HỆ THỐNG KHÔNG TỰ CHUYỂN TIỀN (SePay không chi tiền ra) – đây chỉ là danh sách.
     * Dữ liệu này dành cho đường quản trị / tác vụ định kỳ, không phải dữ liệu công khai.
     */
    async exportRefundEligible(cohortId: string, at?: Date) {
      const ctx = await openContext(cohortId);
      const now = at ?? d.clock.now();
      if (!isRefundExportDue(ctx.cohort.startDate, ctx.challenge.days, vnDay(now))) throw new DomainError('CHUA_DEN_NGAY_XUAT_DANH_SACH');

      const rows = await d.reads.refundCandidates(cohortId);
      const eligible = rows
        .map((r) => ({ row: r, e: refundEligibility({ validDays: r.validDays, totalDays: ctx.challenge.days }) }))
        .filter((x) => x.e.eligible);

      const toMark = eligible.filter((x) => !x.row.refundListedAt).map((x) => x.row.enrollmentId);
      if (toMark.length) await d.uow((r) => r.enrollments.markRefundListed(toMark, now));

      return {
        cohortId,
        exportedAt: now,
        totalDays: ctx.challenge.days,
        newlyListed: toMark.length,
        totalRefundVnd: eligible.reduce((s, x) => s + refundAmountVnd(x.row.depositVnd, x.e), 0),
        rows: eligible.map((x) => ({
          enrollmentId: x.row.enrollmentId,
          userId: x.row.userId,
          name: x.row.name,
          email: x.row.email,
          validDays: x.e.validDays,
          refundVnd: refundAmountVnd(x.row.depositVnd, x.e),
          alreadyListed: !!x.row.refundListedAt,
        })),
      };
    },
  };
}

export type ChallengeService = ReturnType<typeof makeChallengeService>;
