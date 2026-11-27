import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cohortProgress, dayIndexOn, dueAtFor, isRefundExportDue, lastDay, refundExportDay } from './cohort';

const start = '2026-12-01';

test('ngày thứ mấy của đợt', () => {
  assert.equal(dayIndexOn(start, '2026-12-01'), 1);
  assert.equal(dayIndexOn(start, '2026-12-21'), 21);
  assert.equal(dayIndexOn(start, '2026-12-22'), 22);
  assert.equal(dayIndexOn(start, '2026-11-30'), 0); // chưa bắt đầu
});

test('hạn nộp là 23:59 giờ Việt Nam của ngày đó', () => {
  assert.equal(dueAtFor(start, 1).toISOString(), '2026-12-01T16:59:59.999Z');
  assert.equal(dueAtFor(start, 21).toISOString(), '2026-12-21T16:59:59.999Z');
});

test('đợt 21 ngày: ngày cuối là 21/12, xuất danh sách hoàn cọc ngày 22/12', () => {
  assert.equal(lastDay(start, 21), '2026-12-21');
  assert.equal(refundExportDay(start, 21), '2026-12-22');
  assert.ok(!isRefundExportDue(start, 21, '2026-12-21'));
  assert.ok(isRefundExportDue(start, 21, '2026-12-22'));
  assert.ok(isRefundExportDue(start, 21, '2027-01-05'));
});

test('đợt vắt sang năm mới vẫn tính đúng', () => {
  assert.equal(refundExportDay('2026-12-20', 21), '2027-01-10');
  assert.equal(dayIndexOn('2026-12-20', '2027-01-01'), 13);
});

test('tiến độ công khai của đợt: chỉ số liệu, không có danh tính', () => {
  const p = cohortProgress([21, 21, 10, 0], 21);
  assert.equal(p.participants, 4);
  assert.equal(p.finishers, 2);
  assert.equal(p.avgValidDays, 13);
  assert.equal(p.completionRate, 0.619);
  assert.deepEqual(Object.keys(p).sort(), ['avgValidDays', 'completionRate', 'finishers', 'participants', 'totalDays']);
});

test('đợt chưa có ai tham gia', () => {
  assert.deepEqual(cohortProgress([], 21), { participants: 0, totalDays: 21, finishers: 0, avgValidDays: 0, completionRate: 0 });
});
