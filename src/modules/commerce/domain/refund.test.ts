import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bankAccountLast4, canTransition, evaluateRefundEligibility, isOpenRefund, isRefundReason,
  normalizeBankAccount, resolveApprovedVnd, shouldClearBankAccount, watchedRatio,
} from './refund';

const now = new Date('2026-11-27T10:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
const usage = (over: Partial<{ paidAt: Date | null; lessonsDone: number; lessonsTotal: number; hasDownloaded: boolean }> = {}) =>
  ({ paidAt: daysAgo(1), lessonsDone: 0, lessonsTotal: 10, hasDownloaded: false, ...over });

test('trong 7 ngày, chưa xem, chưa tải → ELIGIBLE', () => {
  const e = evaluateRefundEligibility(usage(), now);
  assert.equal(e.autoVerdict, 'ELIGIBLE');
  assert.equal(e.withinWindow, true);
  assert.equal(e.daysSincePaid, 1);
  assert.deepEqual(e.failedRules, []);
});

test('đúng mốc 7 ngày vẫn trong hạn, sang ngày thứ 8 thì INELIGIBLE', () => {
  assert.equal(evaluateRefundEligibility(usage({ paidAt: daysAgo(7) }), now).autoVerdict, 'ELIGIBLE');
  const late = evaluateRefundEligibility(usage({ paidAt: daysAgo(8) }), now);
  assert.equal(late.autoVerdict, 'INELIGIBLE');
  assert.equal(late.withinWindow, false);
  assert.deepEqual(late.failedRules, ['WINDOW_EXPIRED']);
});

test('xem quá 30% nội dung → NEEDS_REVIEW (không tự chối)', () => {
  assert.equal(evaluateRefundEligibility(usage({ lessonsDone: 3 }), now).autoVerdict, 'ELIGIBLE'); // đúng 30%
  const e = evaluateRefundEligibility(usage({ lessonsDone: 4 }), now);
  assert.equal(e.autoVerdict, 'NEEDS_REVIEW');
  assert.equal(e.watchedRatio, 0.4);
  assert.deepEqual(e.failedRules, ['CONTENT_CONSUMED']);
});

test('đã tải file (drive_grants GRANTED) → NEEDS_REVIEW', () => {
  const e = evaluateRefundEligibility(usage({ hasDownloaded: true }), now);
  assert.equal(e.autoVerdict, 'NEEDS_REVIEW');
  assert.deepEqual(e.failedRules, ['FILE_DOWNLOADED']);
});

test('quá hạn thắng mọi quy tắc khác, các quy tắc hỏng được liệt kê đủ', () => {
  const e = evaluateRefundEligibility({ paidAt: daysAgo(30), lessonsDone: 10, lessonsTotal: 10, hasDownloaded: true }, now);
  assert.equal(e.autoVerdict, 'INELIGIBLE');
  assert.deepEqual(e.failedRules, ['WINDOW_EXPIRED', 'CONTENT_CONSUMED', 'FILE_DOWNLOADED']);
});

test('đơn chưa trả tiền / không có bài học', () => {
  const e = evaluateRefundEligibility(usage({ paidAt: null }), now);
  assert.equal(e.autoVerdict, 'INELIGIBLE');
  assert.equal(e.daysSincePaid, -1);
  assert.equal(watchedRatio(0, 0), 0);
  assert.equal(evaluateRefundEligibility(usage({ lessonsTotal: 0 }), now).autoVerdict, 'ELIGIBLE');
});

test('luồng trạng thái UC-16: gửi → tiếp nhận → duyệt → đã hoàn', () => {
  assert.equal(canTransition('REQUESTED', 'REVIEWING'), true);
  assert.equal(canTransition('REVIEWING', 'APPROVED'), true);
  assert.equal(canTransition('APPROVED', 'REFUNDED'), true);
  assert.equal(canTransition('REQUESTED', 'REFUNDED'), false); // không được nhảy tắt
  assert.equal(canTransition('REQUESTED', 'APPROVED'), false);
  assert.equal(canTransition('REFUNDED', 'APPROVED'), false);
  assert.equal(canTransition('REJECTED', 'REVIEWING'), false);
  assert.equal(isOpenRefund('REVIEWING'), true);
  assert.equal(isOpenRefund('REFUNDED'), false);
  assert.equal(shouldClearBankAccount('REFUNDED'), true);
  assert.equal(shouldClearBankAccount('REJECTED'), true);
  assert.equal(shouldClearBankAccount('APPROVED'), false);
});

test('hoàn một phần: 0 < approved ≤ requested, số nguyên VND', () => {
  assert.deepEqual(resolveApprovedVnd(500_000, null), { ok: true, amount: 500_000 });
  assert.deepEqual(resolveApprovedVnd(500_000, 200_000), { ok: true, amount: 200_000 });
  assert.deepEqual(resolveApprovedVnd(500_000, 600_000), { ok: false, error: 'REFUND_AMOUNT_INVALID' });
  assert.deepEqual(resolveApprovedVnd(500_000, 0), { ok: false, error: 'REFUND_AMOUNT_INVALID' });
  assert.deepEqual(resolveApprovedVnd(500_000, 1000.5), { ok: false, error: 'REFUND_AMOUNT_INVALID' });
});

test('số tài khoản: bỏ khoảng trắng/dấu, dài 6–20 chữ số', () => {
  assert.equal(normalizeBankAccount(' 0359 123 456 '), '0359123456');
  assert.equal(normalizeBankAccount('12345'), null);
  assert.equal(normalizeBankAccount('abc'), null);
  assert.equal(normalizeBankAccount('1'.repeat(21)), null);
  assert.equal(bankAccountLast4('0359123456'), '3456');
});

test('lý do hoàn tiền phải nằm trong danh sách', () => {
  assert.equal(isRefundReason('BOUGHT_BY_MISTAKE'), true);
  assert.equal(isRefundReason('KHONG_THICH'), false);
});
