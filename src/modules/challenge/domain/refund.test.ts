import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completionRate, refundAmountVnd, refundEligibility } from './refund';

test('nộp hợp lệ đủ 21 ngày → đủ điều kiện hoàn cọc', () => {
  assert.deepEqual(refundEligibility({ validDays: 21, totalDays: 21 }), { eligible: true, validDays: 21, totalDays: 21, missingDays: 0 });
});

test('thiếu 1 ngày → chưa đủ điều kiện', () => {
  assert.deepEqual(refundEligibility({ validDays: 20, totalDays: 21 }), { eligible: false, validDays: 20, totalDays: 21, missingDays: 1 });
  assert.deepEqual(refundEligibility({ validDays: 0, totalDays: 21 }), { eligible: false, validDays: 0, totalDays: 21, missingDays: 21 });
});

test('dữ liệu bất thường không tạo điều kiện giả', () => {
  assert.deepEqual(refundEligibility({ validDays: 30, totalDays: 21 }), { eligible: true, validDays: 21, totalDays: 21, missingDays: 0 });
  assert.deepEqual(refundEligibility({ validDays: -3, totalDays: 21 }), { eligible: false, validDays: 0, totalDays: 21, missingDays: 21 });
  assert.equal(refundEligibility({ validDays: 0, totalDays: 0 }).eligible, false);
});

test('tỷ lệ hoàn thành', () => {
  assert.equal(completionRate(21, 21), 1);
  assert.equal(completionRate(0, 21), 0);
  assert.equal(completionRate(7, 21), 0.3333);
  assert.equal(completionRate(5, 0), 0);
});

test('tiền hoàn là số nguyên VND, chỉ khi đủ điều kiện', () => {
  const ok = refundEligibility({ validDays: 21, totalDays: 21 });
  const no = refundEligibility({ validDays: 20, totalDays: 21 });
  assert.equal(refundAmountVnd(299_000, ok), 299_000);
  assert.equal(refundAmountVnd(299_000, no), 0);
  assert.equal(refundAmountVnd(299_000.9, ok), 299_000);
});
