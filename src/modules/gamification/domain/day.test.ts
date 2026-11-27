import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, isValidDay, vnDay, vnEndOfDay, vnStartOfDay, weekRange } from './day';

test('ngày Việt Nam lệch UTC+7: 17:00 UTC đã là ngày hôm sau', () => {
  assert.equal(vnDay(new Date('2026-11-27T10:00:00Z')), '2026-11-27');
  assert.equal(vnDay(new Date('2026-11-27T16:59:59Z')), '2026-11-27');
  assert.equal(vnDay(new Date('2026-11-27T17:00:00Z')), '2026-11-28');
  assert.equal(vnDay(new Date('2026-11-27T00:00:00Z')), '2026-11-27');
  assert.equal(vnDay(new Date('2026-11-26T17:30:00Z')), '2026-11-27');
});

test('mốc đầu/cuối ngày Việt Nam', () => {
  assert.equal(vnStartOfDay('2026-11-27').toISOString(), '2026-11-26T17:00:00.000Z');
  assert.equal(vnEndOfDay('2026-11-27').toISOString(), '2026-11-27T16:59:59.999Z');
  assert.equal(vnDay(vnEndOfDay('2026-11-27')), '2026-11-27');
  assert.equal(vnDay(vnStartOfDay('2026-11-27')), '2026-11-27');
});

test('cộng ngày qua tháng, qua năm, năm nhuận', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
});

test('khoảng cách ngày', () => {
  assert.equal(diffDays('2026-11-27', '2026-11-28'), 1);
  assert.equal(diffDays('2026-11-27', '2026-11-27'), 0);
  assert.equal(diffDays('2026-11-28', '2026-11-27'), -1);
  assert.equal(diffDays('2026-12-31', '2027-01-01'), 1);
  assert.equal(diffDays('2026-01-01', '2026-12-31'), 364);
});

test('dạng ngày hợp lệ', () => {
  assert.ok(isValidDay('2026-11-27'));
  assert.ok(!isValidDay('2026-02-30'));
  assert.ok(!isValidDay('27-11-2026'));
  assert.ok(!isValidDay('2026-11-7'));
  assert.ok(!isValidDay(''));
});

test('tuần thứ Hai → Chủ nhật', () => {
  // 2026-11-27 là thứ Sáu
  assert.deepEqual(weekRange('2026-11-27'), { from: '2026-11-23', to: '2026-11-29' });
  assert.deepEqual(weekRange('2026-11-23'), { from: '2026-11-23', to: '2026-11-29' });
  assert.deepEqual(weekRange('2026-11-29'), { from: '2026-11-23', to: '2026-11-29' });
  assert.deepEqual(weekRange('2026-11-30'), { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(weekRange('2027-01-01'), { from: '2026-12-28', to: '2027-01-03' });
});
