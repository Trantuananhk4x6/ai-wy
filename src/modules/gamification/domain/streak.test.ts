import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStreak, streakAtRisk } from './streak';

const s = (lastActiveDay: string | null, streakDays = 0, longestStreak = 0) => ({ lastActiveDay, streakDays, longestStreak });

test('lần đầu học → chuỗi 1', () => {
  assert.deepEqual(nextStreak(s(null), '2026-11-27'), { lastActiveDay: '2026-11-27', streakDays: 1, longestStreak: 1, changed: true });
});

test('hoạt động lần nữa cùng ngày → chuỗi không đổi, không phải ghi DB', () => {
  const r = nextStreak(s('2026-11-27', 5, 9), '2026-11-27');
  assert.deepEqual(r, { lastActiveDay: '2026-11-27', streakDays: 5, longestStreak: 9, changed: false });
});

test('đúng ngày kế tiếp → +1 và cập nhật chuỗi dài nhất', () => {
  assert.deepEqual(nextStreak(s('2026-11-26', 5, 5), '2026-11-27'), { lastActiveDay: '2026-11-27', streakDays: 6, longestStreak: 6, changed: true });
  // chuỗi dài nhất cũ lớn hơn thì giữ nguyên
  assert.deepEqual(nextStreak(s('2026-11-26', 2, 30), '2026-11-27'), { lastActiveDay: '2026-11-27', streakDays: 3, longestStreak: 30, changed: true });
});

test('cách 2 ngày trở lên → chuỗi về 1, chuỗi dài nhất giữ lại', () => {
  assert.deepEqual(nextStreak(s('2026-11-25', 9, 9), '2026-11-27'), { lastActiveDay: '2026-11-27', streakDays: 1, longestStreak: 9, changed: true });
  assert.deepEqual(nextStreak(s('2026-01-01', 40, 40), '2026-11-27'), { lastActiveDay: '2026-11-27', streakDays: 1, longestStreak: 40, changed: true });
});

test('qua tháng và qua năm vẫn tính liền ngày', () => {
  assert.equal(nextStreak(s('2026-01-31', 3, 3), '2026-02-01').streakDays, 4);
  assert.equal(nextStreak(s('2026-02-28', 3, 3), '2026-03-01').streakDays, 4);
  assert.equal(nextStreak(s('2026-12-31', 6, 6), '2027-01-01').streakDays, 7);
  assert.equal(nextStreak(s('2026-12-30', 6, 6), '2027-01-01').streakDays, 1);
  assert.equal(nextStreak(s('2028-02-28', 1, 1), '2028-02-29').streakDays, 2);
});

test('mốc quá khứ (dữ liệu lệch) không làm hỏng chuỗi', () => {
  const r = nextStreak(s('2026-11-27', 5, 9), '2026-11-20');
  assert.deepEqual(r, { lastActiveDay: '2026-11-27', streakDays: 5, longestStreak: 9, changed: false });
});

test('chuỗi sắp mất khi hôm qua có học mà hôm nay chưa', () => {
  assert.ok(streakAtRisk(s('2026-11-26', 5, 5), '2026-11-27'));
  assert.ok(!streakAtRisk(s('2026-11-27', 5, 5), '2026-11-27'));
  assert.ok(!streakAtRisk(s('2026-11-25', 5, 5), '2026-11-27'));
  assert.ok(!streakAtRisk(s(null), '2026-11-27'));
});
