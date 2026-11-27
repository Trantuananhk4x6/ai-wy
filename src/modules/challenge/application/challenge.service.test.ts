import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { dueAtFor } from '../domain/cohort';
import { makeChallengeService } from './challenge.service';
import type {
  ChallengeRecord, ChallengeRepos, CohortRecord, EnrollmentRecord, SubmissionRecord,
} from './ports';

const START = '2026-12-01';
const TEXT = 'Mình đã dùng skill này để viết mô tả sản phẩm, kết quả như sau.';

/** Bộ giả lập trong bộ nhớ – test nghiệp vụ thử thách không cần database */
function fakes(over: { challenge?: Partial<ChallengeRecord>; cohort?: Partial<CohortRecord>; now?: Date } = {}) {
  let now = over.now ?? new Date('2026-12-01T03:00:00Z'); // 10:00 giờ Việt Nam ngày 1
  const challenge: ChallengeRecord = { id: 'ch1', slug: '21-ngay-dung-ai', depositVnd: 299_000, days: 21, deferralsAllowed: 1, isActive: true, ...over.challenge };
  const cohort: CohortRecord = { id: 'co1', challengeId: 'ch1', startDate: START, endDate: '2026-12-21', rulesVersion: 'v1', isActive: true, ...over.cohort };
  const enrollments: EnrollmentRecord[] = [];
  const submissions: SubmissionRecord[] = [];
  const names: Record<string, { name: string; email: string }> = {
    u1: { name: 'Trần Văn A', email: 'a@example.com' },
    u2: { name: 'Nguyễn Thị B', email: 'b@example.com' },
  };
  const xp: string[] = [];
  let seq = 0;

  const repos: ChallengeRepos = {
    reads: {
      async cohortContext(id) { return id === cohort.id ? { cohort, challenge } : null; },
      async cohortBySlug(slug) { return slug === challenge.slug ? { cohort, challenge } : null; },
      async day(cohortId, dayIndex) {
        if (cohortId !== cohort.id || dayIndex < 1 || dayIndex > challenge.days) return null;
        return { id: 'd' + dayIndex, cohortId, dayIndex, lessonId: null, opensAt: dueAtFor(START, dayIndex - 1), dueAt: dueAtFor(START, dayIndex) };
      },
      async days() { return []; },
      async enrollment(cohortId, userId) { return enrollments.find((e) => e.cohortId === cohortId && e.userId === userId) ?? null; },
      async submissions(enrollmentId) { return submissions.filter((s) => s.enrollmentId === enrollmentId); },
      async validDaysPerPerson(cohortId) {
        return enrollments.filter((e) => e.cohortId === cohortId).map((e) => submissions.filter((s) => s.enrollmentId === e.id && s.status === 'ACCEPTED').length);
      },
      async refundCandidates(cohortId) {
        return enrollments.filter((e) => e.cohortId === cohortId).map((e) => ({
          enrollmentId: e.id,
          userId: e.userId,
          name: names[e.userId].name,
          email: names[e.userId].email,
          depositVnd: e.depositVnd,
          validDays: submissions.filter((s) => s.enrollmentId === e.id && s.status === 'ACCEPTED').length,
          refundListedAt: e.refundListedAt,
        }));
      },
    },
    enrollments: {
      // mô phỏng unique index (cohort_id, user_id) + onConflictDoNothing
      async insertOnce(e) {
        if (enrollments.some((x) => x.cohortId === e.cohortId && x.userId === e.userId)) return null;
        const row: EnrollmentRecord = { id: 'e' + ++seq, ...e, status: 'ENROLLED', completedDays: 0, deferralsUsed: 0, refundListedAt: null };
        enrollments.push(row);
        return row;
      },
      async bumpCompletedDays(id, delta) {
        const e = enrollments.find((x) => x.id === id)!;
        e.completedDays += delta;
      },
      // mô phỏng UPDATE … WHERE deferrals_used < allowed
      async useDeferral(id, allowed) {
        const e = enrollments.find((x) => x.id === id)!;
        if (e.deferralsUsed >= allowed) return false;
        e.deferralsUsed += 1;
        return true;
      },
      async setStatus(id, status) { enrollments.find((x) => x.id === id)!.status = status; },
      async markRefundListed(ids, at) { for (const e of enrollments) if (ids.includes(e.id)) e.refundListedAt = at; },
    },
    submissions: {
      async findDay(enrollmentId, dayIndex) { return submissions.find((s) => s.enrollmentId === enrollmentId && s.dayIndex === dayIndex) ?? null; },
      // mô phỏng unique index (enrollment_id, day_index)
      async insertOnce(s) {
        if (submissions.some((x) => x.enrollmentId === s.enrollmentId && x.dayIndex === s.dayIndex)) return null;
        const row: SubmissionRecord = { id: 's' + ++seq, deferred: false, deferReason: null, ...s };
        submissions.push(row);
        return row;
      },
      async fill(id, p) { Object.assign(submissions.find((s) => s.id === id)!, p); },
      async markDeferred(enrollmentId, dayIndex, reason, at) {
        const found = submissions.find((s) => s.enrollmentId === enrollmentId && s.dayIndex === dayIndex);
        if (found) Object.assign(found, { deferred: true, deferReason: reason });
        else submissions.push({ id: 's' + ++seq, enrollmentId, dayIndex, kind: 'TEXT', content: '', status: 'PENDING', deferred: true, deferReason: reason, submittedAt: at });
      },
    },
  };

  const service = makeChallengeService({
    reads: repos.reads,
    uow: (fn) => fn(repos),
    clock: { now: () => now },
    gamification: { async recordActivity(i) { xp.push(i.refId); return null; } },
  });

  const joined = async (userId = 'u1') => service.enroll({ userId, cohortId: 'co1', agreedRules: true, rulesVersion: 'v1' });
  return { service, challenge, cohort, enrollments, submissions, xp, joined, setNow: (x: Date) => { now = x; } };
}

test('thử thách chưa bật (P2, chờ pháp lý) → mọi lối vào bị từ chối', async () => {
  const f = fakes({ challenge: { isActive: false } });
  for (const call of [
    () => f.service.enroll({ userId: 'u1', cohortId: 'co1', agreedRules: true, rulesVersion: 'v1' }),
    () => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT }),
    () => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'Lý do chính đáng dài hơn mười ký tự' }),
    () => f.service.cohortProgress('co1'),
    () => f.service.exportRefundEligible('co1'),
    () => f.service.myProgress('u1', 'co1'),
  ]) await assert.rejects(call, (e) => isDomainError(e, 'THU_THACH_CHUA_MO'));
  assert.equal(f.enrollments.length, 0);
});

test('đợt chưa bật → từ chối riêng', async () => {
  const f = fakes({ cohort: { isActive: false } });
  await assert.rejects(() => f.service.enroll({ userId: 'u1', cohortId: 'co1', agreedRules: true, rulesVersion: 'v1' }), (e) => isDomainError(e, 'DOT_CHUA_MO'));
});

test('phải tích đồng ý quy chế trước khi trả cọc; bản đồng ý được lưu', async () => {
  const f = fakes();
  await assert.rejects(() => f.service.enroll({ userId: 'u1', cohortId: 'co1', agreedRules: false, rulesVersion: 'v1' }), (e) => isDomainError(e, 'CHUA_DONG_Y_QUY_CHE'));
  await assert.rejects(() => f.service.enroll({ userId: 'u1', cohortId: 'co1', agreedRules: true, rulesVersion: 'v0' }), (e) => isDomainError(e, 'QUY_CHE_DA_DOI'));
  assert.equal(f.enrollments.length, 0);

  const r = await f.joined();
  assert.equal(r.depositVnd, 299_000);
  assert.equal(f.enrollments[0].agreedRulesVersion, 'v1');
  assert.ok(f.enrollments[0].agreedRulesAt instanceof Date);
});

test('không vào được 2 lần cùng một đợt', async () => {
  const f = fakes();
  await f.joined();
  await assert.rejects(() => f.joined(), (e) => isDomainError(e, 'DA_THAM_GIA'));
  assert.equal(f.enrollments.length, 1);
});

test('nộp bài trong hạn → ACCEPTED, cộng ngày hoàn thành và cộng XP', async () => {
  const f = fakes();
  await f.joined();
  const r = await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  assert.equal(r.status, 'ACCEPTED');
  assert.equal(f.enrollments[0].completedDays, 1);
  assert.deepEqual(f.xp, ['e1:1']);
});

test('nộp sau 23:59 giờ Việt Nam → LATE, không tính vào ngày hoàn thành', async () => {
  const f = fakes();
  await f.joined();
  f.setNow(new Date('2026-12-01T17:30:00Z')); // 00:30 ngày 2 giờ Việt Nam
  const r = await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  assert.equal(r.status, 'LATE');
  assert.equal(f.enrollments[0].completedDays, 0);
  assert.deepEqual(f.xp, []);
});

test('nộp sai định dạng bị từ chối, không tạo dòng nào', async () => {
  const f = fakes();
  await f.joined();
  await assert.rejects(() => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'LINK', content: 'không phải link' }), (e) => isDomainError(e, 'SAI_DINH_DANG'));
  await assert.rejects(() => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: '   ' }), (e) => isDomainError(e, 'THIEU_NOI_DUNG'));
  assert.equal(f.submissions.length, 0);
});

test('mỗi ngày chỉ nộp một lần; ngày chưa mở và ngày ngoài đợt đều bị chặn', async () => {
  const f = fakes();
  await f.joined();
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  await assert.rejects(() => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT }), (e) => isDomainError(e, 'DA_NOP_NGAY_NAY'));
  await assert.rejects(() => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 2, kind: 'TEXT', content: TEXT }), (e) => isDomainError(e, 'NGAY_CHUA_MO'));
  await assert.rejects(() => f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 99, kind: 'TEXT', content: TEXT }), (e) => isDomainError(e, 'KHONG_CO_NGAY_NAY'));
  assert.equal(f.submissions.length, 1);
});

test('chưa tham gia thì không nộp được', async () => {
  const f = fakes();
  await assert.rejects(() => f.service.submitDay({ userId: 'u9', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT }), (e) => isDomainError(e, 'CHUA_THAM_GIA'));
});

test('xin lùi: bắt buộc lý do, tối đa 1 lần, ngày đã lùi nộp muộn vẫn ACCEPTED', async () => {
  const f = fakes();
  await f.joined();
  await assert.rejects(() => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'bận' }), (e) => isDomainError(e, 'THIEU_LY_DO'));

  const r = await f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'Con mình phải đi cấp cứu nên không kịp nộp' });
  assert.equal(r.deferralsLeft, 0);
  assert.equal(f.enrollments[0].deferralsUsed, 1);
  assert.equal(f.submissions[0].deferred, true);

  await assert.rejects(() => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'Lý do khác cũng rất chính đáng' }), (e) => isDomainError(e, 'DA_XIN_LUI_NGAY_NAY'));

  f.setNow(new Date('2026-12-02T05:00:00Z')); // 12:00 ngày 2 – quá hạn ngày 1 nhưng trong 1 ngày gia hạn
  const sub = await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  assert.equal(sub.status, 'ACCEPTED');
  assert.equal(f.submissions.length, 1);
  assert.equal(f.enrollments[0].completedDays, 1);

  await assert.rejects(() => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 2, reason: 'Lý do khác cũng rất chính đáng' }), (e) => isDomainError(e, 'HET_LUOT_XIN_LUI'));
  assert.equal(f.enrollments[0].deferralsUsed, 1);
});

test('xin lùi nhiều lần được khi quy chế cho phép', async () => {
  const f = fakes({ challenge: { deferralsAllowed: 2 } });
  await f.joined();
  await f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'Lý do chính đáng thứ nhất đây' });
  const r = await f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 2, reason: 'Lý do chính đáng thứ hai đây' });
  assert.equal(r.deferralsLeft, 0);
  await assert.rejects(() => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 3, reason: 'Lý do chính đáng thứ ba đây' }), (e) => isDomainError(e, 'HET_LUOT_XIN_LUI'));
});

test('không xin lùi được ngày đã nộp', async () => {
  const f = fakes();
  await f.joined();
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  await assert.rejects(() => f.service.requestDeferral({ userId: 'u1', cohortId: 'co1', dayIndex: 1, reason: 'Lý do chính đáng dài hơn mười ký tự' }), (e) => isDomainError(e, 'DA_NOP_NGAY_NAY'));
  assert.equal(f.enrollments[0].deferralsUsed, 0);
});

test('tiến độ công khai của đợt không lộ danh tính', async () => {
  const f = fakes({ challenge: { days: 2 } });
  await f.joined('u1');
  await f.joined('u2');
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  f.setNow(new Date('2026-12-02T03:00:00Z'));
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 2, kind: 'TEXT', content: TEXT });

  const p = await f.service.cohortProgress('co1');
  assert.equal(p.participants, 2);
  assert.equal(p.finishers, 1);
  assert.equal(p.completionRate, 0.5);
  const text = JSON.stringify(p);
  assert.ok(!text.includes('@'));
  assert.ok(!text.includes('u1') && !text.includes('Trần'));
});

test('chưa đến ngày 22 thì không xuất danh sách hoàn cọc', async () => {
  const f = fakes();
  await f.joined();
  f.setNow(new Date('2026-12-21T10:00:00Z'));
  await assert.rejects(() => f.service.exportRefundEligible('co1'), (e) => isDomainError(e, 'CHUA_DEN_NGAY_XUAT_DANH_SACH'));
});

test('ngày 22: xuất danh sách đủ điều kiện, đặt refund_listed_at, KHÔNG chuyển tiền', async () => {
  const f = fakes({ challenge: { days: 2 } });
  await f.joined('u1');
  await f.joined('u2');
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  await f.service.submitDay({ userId: 'u2', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  f.setNow(new Date('2026-12-02T03:00:00Z'));
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 2, kind: 'TEXT', content: TEXT });

  f.setNow(new Date('2026-12-03T03:00:00Z')); // ngày sau ngày cuối
  const out = await f.service.exportRefundEligible('co1');
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].userId, 'u1');
  assert.equal(out.rows[0].refundVnd, 299_000);
  assert.equal(out.rows[0].alreadyListed, false);
  assert.equal(out.newlyListed, 1);
  assert.equal(out.totalRefundVnd, 299_000);
  assert.ok(f.enrollments.find((e) => e.userId === 'u1')!.refundListedAt instanceof Date);
  assert.equal(f.enrollments.find((e) => e.userId === 'u2')!.refundListedAt, null);

  // chạy lại không đánh dấu thêm, vẫn trả cùng danh sách (idempotent)
  const again = await f.service.exportRefundEligible('co1');
  assert.equal(again.newlyListed, 0);
  assert.equal(again.rows[0].alreadyListed, true);
});

test('tiến độ của tôi: số ngày hợp lệ, lượt xin lùi còn lại, điều kiện hoàn cọc', async () => {
  const f = fakes({ challenge: { days: 2 } });
  await f.joined();
  await f.service.submitDay({ userId: 'u1', cohortId: 'co1', dayIndex: 1, kind: 'TEXT', content: TEXT });
  const p = (await f.service.myProgress('u1', 'co1'))!;
  assert.equal(p.todayIndex, 1);
  assert.equal(p.deferralsLeft, 1);
  assert.deepEqual(p.eligibility, { eligible: false, validDays: 1, totalDays: 2, missingDays: 1 });
  assert.equal(p.submissions.length, 1);
  assert.equal(await f.service.myProgress('u9', 'co1'), null);
});
